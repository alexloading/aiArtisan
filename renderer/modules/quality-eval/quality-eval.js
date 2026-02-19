// AI 质量评估模块逻辑
const QualityEvalModule = {
    scoredMaterials: [],
    selectedMaterialId: null,
    filterLevel: '',

    async init() {
        this.bindEvents();
        await this.loadScoredMaterials();
        this.renderList();
    },

    bindEvents() {
        const filterLevel = document.getElementById('eval-filter-level');
        if (filterLevel) {
            filterLevel.onchange = (e) => {
                this.filterLevel = e.target.value;
                this.renderList();
            };
        }

        const refreshBtn = document.getElementById('refresh-eval-list-btn');
        if (refreshBtn) {
            refreshBtn.onclick = () => this.refresh();
        }

        // 导航切换监听
        const navItem = document.querySelector('.nav-item[data-view="quality-eval"]');
        if (navItem) {
            navItem.addEventListener('click', () => this.refresh());
        }
    },

    async loadScoredMaterials() {
        const materials = await window.electronAPI.getMaterials({});
        // 过滤出有评分的素材
        this.scoredMaterials = materials.filter(m => m.score !== undefined);
    },

    async refresh() {
        await this.loadScoredMaterials();
        this.renderList();
        if (this.selectedMaterialId) {
            this.renderDetail(this.selectedMaterialId);
        }
    },

    renderList() {
        const listContainer = document.getElementById('quality-eval-list');
        if (!listContainer) return;

        let filtered = this.scoredMaterials;
        if (this.filterLevel) {
            filtered = filtered.filter(m => m.level === this.filterLevel);
        }

        if (filtered.length === 0) {
            listContainer.innerHTML = '<p style="color:var(--text-secondary); text-align:center; padding:20px;">暂无评分记录</p>';
            return;
        }

        listContainer.innerHTML = filtered.map(m => {
            const activeClass = this.selectedMaterialId === m.id ? 'active' : '';
            const levelClass = `badge-${m.level?.toLowerCase() || 'b'}`;
            return `
                <div class="eval-item ${activeClass}" onclick="QualityEvalModule.selectItem('${m.id}')">
                    <div class="eval-item-header">
                        <span class="eval-item-name" title="${m.name}">${m.name}</span>
                        <span class="eval-badge ${levelClass}">${m.level || 'B'}</span>
                    </div>
                    <div style="font-size: 0.75rem; color: var(--text-secondary);">
                        得分: ${m.score} | ${new Date().toLocaleDateString()}
                    </div>
                </div>
            `;
        }).join('');
    },

    selectItem(id) {
        this.selectedMaterialId = id;
        this.renderList();
        this.renderDetail(id);
    },

    async renderDetail(id) {
        const detailContainer = document.getElementById('quality-detail-view');
        if (!detailContainer) return;

        const materials = await window.electronAPI.getMaterials({});
        const m = materials.find(mat => mat.id === id);

        if (!m) return;

        const refined = m.versions?.find(v => v.type === 'refined');
        const original = m.path;

        // 模拟评分维度
        const dimensions = [
            { label: '色彩还原度', value: (Math.random() * 2 + 7).toFixed(1) },
            { label: '边缘平滑度', value: (Math.random() * 2 + 7).toFixed(1) },
            { label: '光影自然度', value: (Math.random() * 2 + 7).toFixed(1) },
            { label: '细节保留度', value: (Math.random() * 2 + 7).toFixed(1) }
        ];

        detailContainer.innerHTML = `
            <div style="display: flex; justify-content: space-between; align-items: flex-start; margin-bottom: 24px;">
                <div>
                    <h3 style="margin:0">${m.name}</h3>
                    <p style="color:var(--text-secondary); font-size: 0.9rem; margin-top: 4px;">素材 ID: ${m.id}</p>
                </div>
                <button class="primary-btn" onclick="QualityEvalModule.reEval('${m.id}')">重新评估</button>
            </div>

            <div class="score-display">
                <div class="score-circle">
                    <span class="score-value">${m.score}</span>
                    <span class="score-label">综合得分</span>
                </div>
                <div style="flex:1">
                    <div style="font-size: 1.2rem; font-weight: bold; margin-bottom: 8px;">评估结论：${m.level}级素材</div>
                    <p style="color:var(--text-secondary); font-size: 0.9rem;">
                        该素材在精修后表现${m.level === 'S' ? '极其优异' : (m.level === 'A' ? '良好' : '符合基本要求')}，可直接用于投放或设计稿。
                    </p>
                </div>
            </div>

            <div class="eval-breakdown">
                ${dimensions.map(d => `
                    <div class="breakdown-item">
                        <div class="breakdown-title">${d.label}</div>
                        <div class="breakdown-value">${d.value}</div>
                    </div>
                `).join('')}
            </div>

            <div class="eval-preview-grid">
                <div class="eval-preview-box">
                    <img src="${original}" alt="原图">
                    <div class="eval-preview-label">原始图对比</div>
                </div>
                <div class="eval-preview-box">
                    <img src="${refined ? refined.path : ''}" alt="精修图">
                    <div class="eval-preview-label">精修评估目标</div>
                </div>
            </div>

            <div style="margin-top: 32px; padding: 20px; background: rgba(255, 255, 255, 0.02); border-radius: 12px; border: 1px solid var(--border-color);">
                <h4 style="margin:0 0 12px 0">人工复核意见</h4>
                <textarea placeholder="输入复核意见..." style="width: 100%; background: transparent; border: 1px solid var(--border-color); border-radius: 8px; color: #fff; padding: 12px; min-height: 80px;"></textarea>
                <div style="display: flex; justify-content: flex-end; margin-top: 12px;">
                    <button class="secondary-btn" onclick="alert('复核结果已保存')">提交复核</button>
                </div>
            </div>
        `;
    },

    async reEval(id) {
        // 模拟重新评估
        alert('已触发重新评估请求');
    }
};

window.QualityEvalModule = QualityEvalModule;
