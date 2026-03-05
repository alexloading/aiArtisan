// 系统配置模块逻辑
const ConfigModule = {
    categories: [], // 内存中的分类数据副本

    async init() {
        await this.loadCategoryConfig();
        this.bindEvents();
    },

    bindEvents() {
        const saveBtn = document.getElementById('save-config-btn');
        if (saveBtn) {
            saveBtn.onclick = () => this.handleSaveConfig();
        }

        const addParentBtn = document.getElementById('add-parent-category-btn');
        if (addParentBtn) {
            addParentBtn.onclick = () => this.addParentCategory();
        }

        // 切换到配置页时自动刷新配置内容
        const configNav = document.querySelector('.nav-item[data-view="sys-config"]');
        if (configNav) {
            configNav.addEventListener('click', () => this.loadCategoryConfig());
        }
    },

    async loadCategoryConfig() {
        this.categories = await window.electronAPI.getCategories();
        this.renderVisualEditor();

        // 加载全局配置
        const config = await window.electronAPI.getConfig();
        document.getElementById('config-dify-url').value = config.difyBaseUrl || '';
        const cutoutInput = document.getElementById('config-cutout-workflow-id');
        if (cutoutInput) {
            // 兼容旧字段 difyApiKey
            cutoutInput.value = config.cutoutWorkflowId || config.difyApiKey || '';
        }
    },

    renderVisualEditor() {
        const container = document.getElementById('visual-category-editor');
        if (!container) return;
        
        container.innerHTML = '';
        
        this.categories.forEach((parent, pIndex) => {
            const group = document.createElement('div');
            group.className = 'category-group';
            
            // 一级分类行
            const parentRow = document.createElement('div');
            parentRow.className = 'parent-row';
            
            const parentInput = document.createElement('input');
            parentInput.type = 'text';
            parentInput.value = parent.name;
            parentInput.placeholder = '一级分类名称';
            parentInput.oninput = (e) => { parent.name = e.target.value; };
            
            const deleteParentBtn = document.createElement('button');
            deleteParentBtn.className = 'action-icon-btn delete';
            deleteParentBtn.innerHTML = '🗑️';
            deleteParentBtn.title = '删除一级分类';
            deleteParentBtn.onclick = () => this.deleteParentCategory(pIndex);
            
            parentRow.appendChild(parentInput);
            parentRow.appendChild(deleteParentBtn);
            group.appendChild(parentRow);
            
            // 子分类列表
            const subList = document.createElement('div');
            subList.className = 'sub-categories-list';
            
            if (parent.sub && parent.sub.length > 0) {
                parent.sub.forEach((sub, sIndex) => {
                    const subRow = document.createElement('div');
                    subRow.className = 'sub-row';
                    
                    const nameInput = document.createElement('input');
                    nameInput.className = 'sub-name-input';
                    nameInput.type = 'text';
                    nameInput.value = sub.name;
                    nameInput.placeholder = '子分类名称';
                    nameInput.oninput = (e) => { sub.name = e.target.value; };

                    const workflowInput = document.createElement('input');
                    workflowInput.className = 'sub-workflow-input';
                    workflowInput.type = 'text';
                    workflowInput.value = sub.workflowId || '';
                    workflowInput.placeholder = 'Dify API Key';
                    workflowInput.oninput = (e) => { sub.workflowId = e.target.value; };
                    
                    const promptInput = document.createElement('input');
                    promptInput.className = 'sub-prompt-input';
                    promptInput.type = 'text';
                    promptInput.value = sub.prompt || '';
                    promptInput.placeholder = '提示词建议';
                    promptInput.oninput = (e) => { sub.prompt = e.target.value; };
                    
                    const deleteSubBtn = document.createElement('button');
                    deleteSubBtn.className = 'action-icon-btn delete';
                    deleteSubBtn.innerHTML = '✕';
                    deleteSubBtn.title = '删除子分类';
                    deleteSubBtn.onclick = () => this.deleteSubCategory(pIndex, sIndex);
                    
                    subRow.appendChild(nameInput);
                    subRow.appendChild(workflowInput);
                    subRow.appendChild(promptInput);
                    subRow.appendChild(deleteSubBtn);
                    subList.appendChild(subRow);
                });
            }
            
            group.appendChild(subList);
            
            // 添加子分类按钮
            const addSubBtn = document.createElement('button');
            addSubBtn.className = 'secondary-btn add-sub-btn';
            addSubBtn.textContent = '➕ 添加子分类';
            addSubBtn.onclick = () => this.addSubCategory(pIndex);
            group.appendChild(addSubBtn);
            
            container.appendChild(group);
        });
    },

    addParentCategory() {
        const newId = 'cat_' + Date.now();
        this.categories.push({
            id: newId,
            name: '新分类',
            sub: []
        });
        this.renderVisualEditor();
    },

    deleteParentCategory(pIndex) {
        if (confirm('确定要删除该一级分类及其所有子分类吗？')) {
            this.categories.splice(pIndex, 1);
            this.renderVisualEditor();
        }
    },

    addSubCategory(pIndex) {
        const newId = 'sub_' + Date.now();
        if (!this.categories[pIndex].sub) this.categories[pIndex].sub = [];
        this.categories[pIndex].sub.push({
            id: newId,
            name: '新子分类',
            prompt: ''
        });
        this.renderVisualEditor();
    },

    deleteSubCategory(pIndex, sIndex) {
        this.categories[pIndex].sub.splice(sIndex, 1);
        this.renderVisualEditor();
    },

    async handleSaveConfig() {
        const saveBtn = document.getElementById('save-config-btn');
        const baseUrl = document.getElementById('config-dify-url').value.trim();
        const cutoutWorkflowId = (document.getElementById('config-cutout-workflow-id')?.value || '').trim();
        
        try {
            // 简单数据清洗：移除空名字的分类
            const cleanedCategories = this.categories.filter(p => p.name.trim() !== '');
            cleanedCategories.forEach(p => {
                if (p.sub) {
                    p.sub = p.sub.filter(s => s.name.trim() !== '');
                }
            });

            saveBtn.disabled = true;
            saveBtn.textContent = '⌛ 保存中...';

            // 保存分类和基础配置
            const res1 = await window.electronAPI.updateCategories(cleanedCategories);
            const res2 = await window.electronAPI.updateConfig({
                difyBaseUrl: baseUrl,
                cutoutWorkflowId
            });
            
            if (res1 && res2) {
                // 实时生效：通知素材管理模块重新拉取配置
                if (window.MaterialModule) {
                    await window.MaterialModule.refreshData();
                }
                
                // 注意：这里不再进行页面跳转
                alert('配置保存成功，已即刻生效！');
            } else {
                alert('保存失败，请检查后端日志');
            }
        } catch (error) {
            alert('保存出错: ' + error.message);
        } finally {
            saveBtn.disabled = false;
            saveBtn.textContent = '💾 保存配置';
        }
    }
};

// 初始化
document.addEventListener('DOMContentLoaded', () => {
    ConfigModule.init();
});

window.ConfigModule = ConfigModule;
