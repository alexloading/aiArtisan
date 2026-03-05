// 素材管理模块逻辑
const MaterialModule = {
    currentMaterials: [],
    allMaterials: [], // 存储所有素材用于计数
    categories: [],
    selectedCategoryId: '', // 当前选中的分类ID
    selectedImportPaths: [], // 弹窗中选中的待导入路径
    selectedMaterialIds: new Set(), // 当前选中的素材ID集合

    async init() {
        await this.refreshData();
        if (!this.initialized) {
            this.bindEvents();
            this.initLinkage();
            this.initialized = true;
        }
    },

    linkageState: {
        scale: 1,
        translateX: 0,
        translateY: 0,
        isDragging: false,
        startX: 0,
        startY: 0
    },

    initLinkage() {
        // 使用事件委托或者在 modal 打开时绑定，这里选择在全局绑定并判断 target
        window.addEventListener('wheel', (e) => {
            const wrapper = e.target.closest('.compare-img-wrapper');
            if (wrapper) {
                e.preventDefault();
                const delta = e.deltaY > 0 ? 0.9 : 1.1;
                this.zoomLinkage(delta);
            }
        }, { passive: false });

        window.addEventListener('mousedown', (e) => {
            const wrapper = e.target.closest('.compare-img-wrapper');
            if (wrapper) {
                this.linkageState.isDragging = true;
                this.linkageState.startX = e.clientX - this.linkageState.translateX;
                this.linkageState.startY = e.clientY - this.linkageState.translateY;
                wrapper.style.cursor = 'grabbing';
            }
        });

        window.addEventListener('mousemove', (e) => {
            if (!this.linkageState.isDragging) return;
            this.linkageState.translateX = e.clientX - this.linkageState.startX;
            this.linkageState.translateY = e.clientY - this.linkageState.startY;
            this.updateLinkageTransform();
        });

        window.addEventListener('mouseup', () => {
            this.linkageState.isDragging = false;
            document.querySelectorAll('.compare-img-wrapper').forEach(w => w.style.cursor = 'grab');
        });
    },

    zoomLinkage(delta) {
        const newScale = this.linkageState.scale * delta;
        if (newScale > 0.1 && newScale < 15) {
            this.linkageState.scale = newScale;
            this.updateLinkageTransform();
        }
    },

    updateLinkageTransform() {
        const imgs = document.querySelectorAll('.compare-img-wrapper img');
        imgs.forEach(img => {
            img.style.transform = `translate(${this.linkageState.translateX}px, ${this.linkageState.translateY}px) scale(${this.linkageState.scale})`;
        });
    },

    resetLinkage() {
        this.linkageState.scale = 1;
        this.linkageState.translateX = 0;
        this.linkageState.translateY = 0;
        this.updateLinkageTransform();
    },

    getLocalPathFromImgSrc(src) {
        if (!src) return '';
        try {
            const u = new URL(src);
            // file:///Users/... + (?v=xxx) -> pathname 才是真实路径
            return decodeURIComponent(u.pathname);
        } catch (e) {
            // 兜底：兼容可能的 file:// 或普通路径
            const noScheme = String(src).replace(/^file:\/\//, '');
            return decodeURIComponent(noScheme.split('?')[0].split('#')[0]);
        }
    },

    cacheBustPath(p) {
        if (!p) return '';
        const v = Date.now();
        return p.includes('?') ? `${p}&v=${v}` : `${p}?v=${v}`;
    },

    async copyToClipboard(imgId) {
        const img = document.getElementById(imgId);
        if (!img || !img.src) return;

        const decodedPath = this.getLocalPathFromImgSrc(img.src);
        
        const success = await window.electronAPI.copyImageToClipboard(decodedPath);
        if (success) {
            alert('图片已复制到剪贴板');
        }
    },

    async downloadImage(imgId) {
        const img = document.getElementById(imgId);
        if (!img || !img.src) return;

        const decodedPath = this.getLocalPathFromImgSrc(img.src);
        
        const originalName = document.getElementById('preview-title').textContent;
        const typeSuffix = imgId.includes('scene') ? '_场景图' : (imgId.includes('refined') ? '_精修' : '_原图');
        const ext = decodedPath.split('.').pop();
        const saveName = `${originalName}${typeSuffix}.${ext}`;

        await window.electronAPI.saveImageAs(decodedPath, saveName);
    },

    async refreshData() {
        this.categories = await window.electronAPI.getCategories();
        this.renderCategoryTree();
        this.populateImportCategorySelect();
        await this.loadMaterials();
    },

    bindEvents() {
        // 弹窗控制
        const openBtn = document.getElementById('open-import-modal-btn');
        const modal = document.getElementById('import-modal');
        const closeBtn = document.getElementById('close-import-modal-btn');
        const cancelBtn = document.getElementById('cancel-import-btn');
        const confirmBtn = document.getElementById('confirm-import-btn');
        const fileTrigger = document.getElementById('import-file-trigger');

        openBtn.onclick = () => {
            this.resetImportForm();
            modal.style.display = 'flex';
        };

        const hideModal = () => { modal.style.display = 'none'; };
        closeBtn.onclick = hideModal;
        cancelBtn.onclick = hideModal;

        fileTrigger.onclick = () => this.handleFileSelection();
        confirmBtn.onclick = () => this.handleConfirmImport();

        // 搜索与过滤
        document.getElementById('asset-search').oninput = () => this.loadMaterials();
        document.getElementById('filter-status').onchange = () => this.loadMaterials();
        document.getElementById('filter-level').onchange = () => this.loadMaterials();
        
        // 根节点（全部素材）点击逻辑
        document.querySelector('.tree-node.root').onclick = (e) => {
            this.handleCategoryClick(e.currentTarget, '');
        };

        // AI 一体化处理按钮
        const aiBtn = document.getElementById('batch-ai-process-btn');
        if (aiBtn) {
            aiBtn.onclick = () => this.handleBatchAIProcess();
        }

        // 批量删除按钮
        const delBtn = document.getElementById('batch-delete-btn');
        if (delBtn) {
            delBtn.onclick = () => this.handleBatchDelete();
        }

        // 拖拽导入 (触发弹窗)
        document.addEventListener('drop', (e) => {
            if (document.getElementById('asset-manage').classList.contains('active')) {
                const paths = Array.from(e.dataTransfer.files).map(f => f.path);
                this.selectedImportPaths = paths;
                this.updateFileSelectorUI();
                modal.style.display = 'flex';
            }
        });
    },

    renderCategoryTree() {
        const treeBody = document.getElementById('category-tree-body');
        treeBody.innerHTML = '';

        // 更新全部素材的计数
        const rootNode = document.querySelector('.tree-node.root');
        const totalCount = this.allMaterials.length;
        rootNode.innerHTML = `全部素材 <span class="count-badge">${totalCount}</span>`;

        this.categories.forEach(parent => {
            const parentNode = document.createElement('div');
            parentNode.className = 'tree-node parent';
            parentNode.textContent = parent.name;
            treeBody.appendChild(parentNode);

            if (parent.sub && parent.sub.length > 0) {
                parent.sub.forEach(sub => {
                    const count = this.allMaterials.filter(m => {
                        if (sub.id === 'default') {
                            return m.subCategory === 'default' || !m.subCategory;
                        }
                        return m.subCategory === sub.id;
                    }).length;
                    const subNode = document.createElement('div');
                    subNode.className = 'tree-node sub';
                    if (sub.id === this.selectedCategoryId) subNode.classList.add('active');
                    subNode.innerHTML = `${sub.name} <span class="count-badge">${count}</span>`;
                    subNode.setAttribute('data-id', sub.id);
                    subNode.onclick = (e) => this.handleCategoryClick(e.currentTarget, sub.id);
                    treeBody.appendChild(subNode);
                });
            }
        });
    },

    populateImportCategorySelect() {
        const select = document.getElementById('import-category-select');
        select.innerHTML = '';
        
        this.categories.forEach(parent => {
            const group = document.createElement('optgroup');
            group.label = parent.name;
            
            parent.sub.forEach(sub => {
                const option = document.createElement('option');
                option.value = sub.id;
                option.textContent = sub.name;
                if (sub.id === 'default') option.selected = true;
                group.appendChild(option);
            });
            select.appendChild(group);
        });
    },

    async handleFileSelection() {
        const res = await window.electronAPI.openFileDialog({
            properties: ['openFile', 'openDirectory', 'multiSelections'],
            filters: [{ name: 'Images', extensions: ['jpg', 'png', 'raw', 'tiff'] }]
        });
        if (!res.canceled) {
            this.selectedImportPaths = res.filePaths;
            this.updateFileSelectorUI();
        }
    },

    updateFileSelectorUI() {
        const trigger = document.getElementById('import-file-trigger');
        const placeholder = document.getElementById('import-file-placeholder');
        const countDisplay = document.getElementById('selected-files-count');

        if (this.selectedImportPaths.length > 0) {
            trigger.classList.add('has-files');
            placeholder.style.display = 'none';
            countDisplay.textContent = `已选择 ${this.selectedImportPaths.length} 个项目`;
            countDisplay.style.display = 'block';
        } else {
            trigger.classList.remove('has-files');
            placeholder.style.display = 'block';
            countDisplay.style.display = 'none';
        }
    },

    resetImportForm() {
        this.selectedImportPaths = [];
        this.updateFileSelectorUI();
        document.getElementById('import-category-select').value = 'default';
    },

    handleBatchAIProcess() {
        if (this.selectedMaterialIds.size === 0) {
            return alert('请先勾选需要处理的素材');
        }
        
        // 存储选择到全局并通知 AI 模块
        window.pendingAIProcessIds = Array.from(this.selectedMaterialIds);
        // 清空当前选择
        this.selectedMaterialIds.clear();
        this.renderGrid();
        
        // 切换到智能处理视图
        document.querySelector('.nav-item[data-view="ai-process"]').click();
    },

    async handleBatchDelete() {
        if (this.selectedMaterialIds.size === 0) {
            return alert('请先勾选需要删除的素材');
        }

        if (confirm(`确定要删除选中的 ${this.selectedMaterialIds.size} 个素材吗？该操作不可撤销，且会清理相关的处理记录文件。`)) {
            const ids = Array.from(this.selectedMaterialIds);
            const success = await window.electronAPI.deleteMaterials(ids);
            if (success) {
                this.selectedMaterialIds.clear();
                await this.loadMaterials();
            }
        }
    },

    async deleteSingleMaterial(id, event) {
        event.stopPropagation();
        if (confirm('确定要删除该素材及相关处理记录吗？')) {
            const success = await window.electronAPI.deleteMaterials([id]);
            if (success) {
                this.selectedMaterialIds.delete(id);
                await this.loadMaterials();
            }
        }
    },

    toggleSelect(id, event) {
        event.stopPropagation();
        if (this.selectedMaterialIds.has(id)) {
            this.selectedMaterialIds.delete(id);
        } else {
            this.selectedMaterialIds.add(id);
        }
        this.renderGrid();
    },

    async handleConfirmImport() {
        const categoryId = document.getElementById('import-category-select').value;
        if (!categoryId) return alert('请选择分类');
        if (this.selectedImportPaths.length === 0) return alert('请选择要导入的文件或文件夹');

        document.getElementById('global-loader').style.display = 'block';
        const res = await window.electronAPI.importMaterials({
            filePaths: this.selectedImportPaths,
            categoryId: categoryId
        });
        document.getElementById('global-loader').style.display = 'none';

        if (res.imported.length > 0) {
            alert(`成功导入 ${res.imported.length} 张素材`);
            document.getElementById('import-modal').style.display = 'none';
            await this.loadMaterials();
        } else if (res.errors.length > 0 || res.skipped.length > 0) {
            alert('导入完成，部分素材可能由于重复或格式不支持被跳过');
            document.getElementById('import-modal').style.display = 'none';
            await this.loadMaterials();
        }
    },

    handleCategoryClick(element, categoryId) {
        document.querySelectorAll('.tree-node').forEach(node => node.classList.remove('active'));
        element.classList.add('active');
        this.selectedCategoryId = categoryId;
        this.loadMaterials();
    },

    async loadMaterials() {
        // 获取全量数据用于计数更新
        this.allMaterials = await window.electronAPI.getMaterials({});
        this.renderCategoryTree();

        const filters = {
            keyword: document.getElementById('asset-search').value,
            subCategory: this.selectedCategoryId,
            status: document.getElementById('filter-status').value,
            level: document.getElementById('filter-level').value
        };
        this.currentMaterials = await window.electronAPI.getMaterials(filters);
        this.renderGrid();
    },

    getCategoryName(subId) {
        for (const parent of this.categories) {
            const sub = parent.sub.find(s => s.id === subId);
            if (sub) return sub.name;
        }
        return '未分类';
    },

    renderMaterialCard(m) {
        const isSelected = this.selectedMaterialIds.has(m.id);
        const statusText = { unprocessed: '未处理', processing: '处理中', completed: '已完成', failed: '失败' }[m.status];
        const categoryName = this.getCategoryName(m.subCategory);
        
        return `
            <div class="material-card ${isSelected ? 'selected' : ''}" onclick="MaterialModule.openPreview('${m.id}')">
                <div class="material-thumb">
                    <div class="card-checkbox ${isSelected ? 'checked' : ''}" onclick="MaterialModule.toggleSelect('${m.id}', event)">
                        ${isSelected ? '✓' : ''}
                    </div>
                    <div class="card-delete-btn" onclick="MaterialModule.deleteSingleMaterial('${m.id}', event)" title="删除素材">
                        ✕
                    </div>
                    <img src="${m.path}" alt="${m.name}">
                    <div class="card-category-tag">${categoryName}</div>
                    ${m.score ? `<div style="position:absolute; top:8px; right:8px; background:rgba(0,0,0,0.6); padding:2px 6px; border-radius:4px; font-size:0.75rem;">${m.score}分</div>` : ''}
                </div>
                <div class="material-info">
                    <div class="material-name" title="${m.name}">${m.name}</div>
                    <div class="material-meta">
                        <span class="status-badge status-${m.status}">${statusText}</span>
                        <span>${m.format} | ${((m.size || 0) / 1024 / 1024).toFixed(2)}MB</span>
                    </div>
                </div>
            </div>
        `;
    },

    renderGrid() {
        const grid = document.getElementById('material-grid');
        if (this.currentMaterials.length === 0) {
            grid.innerHTML = '<p style="grid-column: 1/-1; text-align: center; color: var(--text-secondary); padding: 40px;">该分类下暂无素材</p>';
            return;
        }
        grid.innerHTML = this.currentMaterials.map(m => this.renderMaterialCard(m)).join('');
    },

    openPreview(id) {
        const m = this.currentMaterials.find(item => item.id === id);
        if (!m) return;
        
        const modal = document.getElementById('preview-modal');
        const single = document.getElementById('single-preview');
        const compare = document.getElementById('compare-preview');
        
        document.getElementById('preview-title').textContent = m.name;
        this.resetLinkage();
        
        if (m.status === 'completed' && m.versions?.length > 0) {
            single.style.display = 'none';
            compare.style.display = 'flex';
            
            const getVersion = (type) => {
                if (!m.versions) return null;
                const typeVersions = m.versions.filter(v => v.type === type);
                return typeVersions.length > 0 ? typeVersions[typeVersions.length - 1] : null;
            };

            const refined = getVersion('refined');
            const scene = getVersion('scene');

            document.getElementById('img-original').src = this.cacheBustPath(m.path);
            
            const refinedImg = document.getElementById('img-refined');
            const sceneImg = document.getElementById('img-scene');
            
            if (refined) {
                refinedImg.src = this.cacheBustPath(refined.path);
                refinedImg.parentElement.style.display = 'flex';
            } else {
                refinedImg.src = '';
                refinedImg.parentElement.style.display = 'none';
            }

            if (scene) {
                sceneImg.src = this.cacheBustPath(scene.path);
                sceneImg.parentElement.style.display = 'flex';
            } else {
                sceneImg.src = '';
                sceneImg.parentElement.style.display = 'none';
            }
        } else {
            single.style.display = 'block';
            compare.style.display = 'none';
            document.getElementById('large-img').src = this.cacheBustPath(m.path);
        }
        modal.style.display = 'flex';
    }
};

window.MaterialModule = MaterialModule;
