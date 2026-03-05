// AI 智能处理模块逻辑
console.log('--- [AIProcessModule] 脚本已加载 ---');

const AIProcessModule = {
    queue: [], // 当前处理队列 [{ id, name, status, aiStatus, progress }]
    history: [], // 历史处理记录
    selectedQueueId: null,
    isProcessing: false,
    filterMode: 'current', // 'current' or 'history'

    async init() {
        console.log('初始化 AI 智能处理模块');
        this.bindEvents();
        await this.loadQueueFromStore();
        this.checkPendingTasks();
        // 轮询刷新状态（如果正在处理中）
        setInterval(() => this.refreshQueueStatus(), 2000);
    },

    bindEvents() {
        const startBtn = document.getElementById('start-batch-process-btn');
        if (startBtn) {
            startBtn.onclick = () => this.startBatchProcess();
        }

        // Tab 切换逻辑
        document.querySelectorAll('.queue-tab').forEach(tab => {
            tab.onclick = () => {
                document.querySelectorAll('.queue-tab').forEach(t => t.classList.remove('active'));
                tab.classList.add('active');
                this.filterMode = tab.getAttribute('data-mode');
                this.renderQueue();
            };
        });

        // 导航切换监听
        const navItem = document.querySelector('.nav-item[data-view="ai-process"]');
        if (navItem) {
            navItem.addEventListener('click', () => this.checkPendingTasks());
        }
    },

    /**
     * 从存储加载历史记录
     */
    async loadQueueFromStore() {
        const materials = await window.electronAPI.getMaterials({});
        // 具有 aiStatus 或 logs 或 status 不为 unprocessed 的视为有过处理历史
        const historyMaterials = materials.filter(m => m.aiStatus || (m.logs && m.logs.length > 0) || m.status !== 'unprocessed');
        
        this.history = historyMaterials.map(m => ({
            id: m.id,
            name: m.name,
            status: m.status,
            aiStatus: m.aiStatus || 'done',
            progress: m.status === 'completed' ? 100 : 0
        }));
    },

    /**
     * 检查是否有从素材管理模块传过来的待处理任务
     */
    async checkPendingTasks() {
        console.log('检查待处理任务:', window.pendingAIProcessIds);
        if (window.pendingAIProcessIds && window.pendingAIProcessIds.length > 0) {
            const ids = [...window.pendingAIProcessIds];
            window.pendingAIProcessIds = []; // 清空

            const materials = await window.electronAPI.getMaterials({});
            const selectedMaterials = materials.filter(m => ids.includes(m.id));

            for (const m of selectedMaterials) {
                // 关键修复：既然是用户手动点击“AI一体化处理”，说明需要重新处理或开始处理
                // 强制将存储中的状态重置为等待中，否则轮询逻辑会读取到旧的“已完成”状态
                await window.electronAPI.updateMaterial(m.id, {
                    status: 'processing',
                    aiStatus: 'waiting',
                    logs: [] // 清空旧日志，准备开始新一轮处理
                });

                // 避免重复添加到内存队列
                if (!this.queue.some(q => q.id === m.id)) {
                    this.queue.push({
                        id: m.id,
                        name: m.name,
                        status: 'processing',
                        aiStatus: 'waiting',
                        progress: 0
                    });
                } else {
                    // 如果已在队列中，更新其状态
                    const qItem = this.queue.find(q => q.id === m.id);
                    qItem.aiStatus = 'waiting';
                    qItem.status = 'processing';
                }
            }

            // 切换到当前任务选项卡
            const currentTab = document.querySelector('.queue-tab[data-mode="current"]');
            if (currentTab) currentTab.click();
            
            this.renderQueue();
        }
    },

    async refreshQueueStatus() {
        const materials = await window.electronAPI.getMaterials({});
        let updated = false;

        // 更新当前队列状态
        this.queue.forEach(item => {
            const m = materials.find(mat => mat.id === item.id);
            if (m && (m.aiStatus !== item.aiStatus || m.status !== item.status)) {
                item.aiStatus = m.aiStatus;
                item.status = m.status;
                updated = true;
            }
        });

        // 异步更新历史记录列表 (如果有新完成的任务)
        const historyMaterials = materials.filter(m => m.aiStatus || (m.logs && m.logs.length > 0) || m.status !== 'unprocessed');
        if (historyMaterials.length !== this.history.length) {
            this.history = historyMaterials.map(m => ({
                id: m.id,
                name: m.name,
                status: m.status,
                aiStatus: m.aiStatus || 'done',
                progress: m.status === 'completed' ? 100 : 0
            }));
            updated = true;
        }

        if (updated) {
            this.renderQueue();
            if (this.selectedQueueId) {
                this.renderDetail(this.selectedQueueId);
            }
        }
    },

    renderQueue() {
        const list = document.getElementById('process-queue-list');
        if (!list) return;

        const displayItems = this.filterMode === 'current' ? this.queue : this.history;

        if (displayItems.length === 0) {
            list.innerHTML = `<p style="color:var(--text-secondary); text-align:center; padding:20px;">${this.filterMode === 'current' ? '队列为空' : '暂无历史记录'}</p>`;
            return;
        }

        list.innerHTML = displayItems.map(item => {
            const statusMap = {
                waiting: '等待中',
                compressing: '压缩预处理...',
                calling_refine: '精修中...',
                downloading_refine: '同步精修结果...',
                // 兼容旧状态（历史数据）：统一展示为“精修”语义
                calling_dify: '精修中...',
                downloading: '同步精修结果...',
                calling_cutout: '精修中...',
                downloading_cutout: '同步精修结果...',
                calling_scene: '生成场景图中...',
                downloading_scene: '同步场景图结果...',
                done: '处理完成',
                error: '处理失败'
            };
            
            const progressMap = {
                waiting: 0,
                compressing: 20,
                calling_refine: 55,
                downloading_refine: 75,
                // 兼容旧状态（历史数据）
                calling_dify: 55,
                downloading: 75,
                calling_cutout: 45,
                downloading_cutout: 60,
                calling_scene: 88,
                downloading_scene: 96,
                done: 100,
                error: 100
            };
            const progress = item.status === 'completed' ? 100 : (progressMap[item.aiStatus] ?? 0);
            const activeClass = this.selectedQueueId === item.id ? 'active' : '';

            return `
                <div class="queue-item ${activeClass} status-${item.aiStatus}" onclick="AIProcessModule.selectQueueItem('${item.id}')">
                    <div class="queue-item-header">
                        <span class="queue-item-name" title="${item.name}">${item.name}</span>
                        <span class="queue-item-status">${statusMap[item.aiStatus] || '完成'}</span>
                    </div>
                    <div class="progress-bar-bg">
                        <div class="progress-bar-fill" style="width: ${progress}%"></div>
                    </div>
                </div>
            `;
        }).join('');
    },

    selectQueueItem(id) {
        this.selectedQueueId = id;
        this.renderQueue();
        this.renderDetail(id);
    },

    async renderDetail(id) {
        const container = document.getElementById('process-detail-content');
        const materials = await window.electronAPI.getMaterials({});
        const m = materials.find(mat => mat.id === id);

        if (!m) return;

        const getVersion = (type) => {
            if (!m.versions) return null;
            // 获取该类型最新的版本
            const typeVersions = m.versions.filter(v => v.type === type);
            return typeVersions.length > 0 ? typeVersions[typeVersions.length - 1] : null;
        };
        const compressed = getVersion('compressed');
        const refined = getVersion('refined');
        const scene = getVersion('scene');

        const sizeMB = (m.size || 0) / 1024 / 1024;
        const originalSizeStr = sizeMB.toFixed(2);

        const isCompressionSkipped = !compressed && sizeMB <= 10;
        const compressedPreviewPath = compressed ? compressed.path : (isCompressionSkipped ? m.path : '');
        const compressedClick = compressed
            ? `ImageViewer.open('${compressed.path}', '${m.name} - 压缩图')`
            : (isCompressionSkipped ? `ImageViewer.open('${m.path}', '${m.name} - 压缩图(原图兜底)')` : '');

        const bust = Date.now();
        const withBust = (p) => (p ? (p.includes('?') ? `${p}&v=${bust}` : `${p}?v=${bust}`) : '');

        container.innerHTML = `
            <div style="margin-bottom: 16px; display: flex; justify-content: space-between; align-items: center;">
                <div>
                    <h4 style="margin:0">${m.name}</h4>
                    <p style="font-size:0.8rem; color:var(--text-secondary); margin:4px 0 0 0">
                        状态：${m.status === 'completed' ? '✅ 已完成' : (m.status === 'failed' ? '❌ 失败' : '⏳ 处理中')} 
                        ${m.errorMessage ? `<span style="color:var(--danger-color)">(${m.errorMessage})</span>` : ''}
                    </p>
                </div>
                <button class="secondary-btn" style="font-size:0.8rem" onclick="AIProcessModule.reProcess('${m.id}')">重新处理</button>
            </div>
            
            <div class="comparison-grid">
                <div class="comparison-card" onclick="ImageViewer.open('${m.path}', '${m.name} - 原始图')">
                    <img src="${withBust(m.path)}" alt="原图">
                    <span class="comparison-label">原始图 (${originalSizeStr} MB)</span>
                </div>
                <div class="comparison-card" onclick="${compressedClick}">
                    <img src="${withBust(compressedPreviewPath)}" alt="压缩图" style="opacity: ${compressedPreviewPath ? 1 : 0.2}">
                    <span class="comparison-label">压缩图 ${compressed ? `(${((compressed.size || 0) / 1024 / 1024).toFixed(2)} MB)` : (isCompressionSkipped ? '(已跳过，展示原图)' : '(待处理)')}</span>
                </div>
                <div class="comparison-card" onclick="${refined ? `ImageViewer.open('${refined.path}', '${m.name} - 精修图')` : ''}">
                    <img src="${withBust(refined ? refined.path : '')}" alt="精修图" style="opacity: ${refined ? 1 : 0.2}">
                    <span class="comparison-label">AI 精修图${refined ? '' : ' (待生成)'}</span>
                </div>
                <div class="comparison-card" onclick="${scene ? `ImageViewer.open('${scene.path}', '${m.name} - 商品场景图')` : ''}">
                    <img src="${withBust(scene ? scene.path : '')}" alt="场景图" style="opacity: ${scene ? 1 : 0.2}">
                    <span class="comparison-label">商品场景图${scene ? '' : ' (待生成)'}</span>
                </div>
            </div>

            <div class="log-container">
                <div class="log-header">处理日志详细记录</div>
                <div class="log-body" id="log-body-content">
                    ${this.renderLogs(m.logs)}
                </div>
            </div>
        `;

        // 右侧详情区域整体滚动：切换任务时回到顶部，避免停留在上一次的滚动位置导致“看起来没内容”
        container.scrollTop = 0;
    },

    renderLogs(logs) {
        if (!logs || logs.length === 0) return '<div style="color:#666">暂无处理日志</div>';
        return logs.map(log => {
            const time = new Date(log.timestamp).toLocaleTimeString();
            return `
                <div class="log-entry log-level-${log.level || 'info'}">
                    <span class="log-time">[${time}]</span>
                    <span class="log-msg">${this.escapeHtml(log.message || '')}</span>
                </div>
            `;
        }).join('');
    },

    escapeHtml(str) {
        return String(str)
            .replace(/&/g, '&amp;')
            .replace(/</g, '&lt;')
            .replace(/>/g, '&gt;')
            .replace(/"/g, '&quot;')
            .replace(/'/g, '&#39;');
    },

    async startBatchProcess() {
        console.log('[AIProcessModule] 点击了开始批量处理按钮');
        if (this.isProcessing) {
            console.log('[AIProcessModule] 正在处理中，忽略本次点击');
            return;
        }
        
        const waitingItems = this.queue.filter(q => q.aiStatus === 'waiting' || q.aiStatus === 'error');
        console.log(`[AIProcessModule] 待处理任务数: ${waitingItems.length}`);
        
        if (waitingItems.length === 0) {
            return alert('队列中没有待处理的任务');
        }

        this.isProcessing = true;
        const startBtn = document.getElementById('start-batch-process-btn');
        if (startBtn) {
            startBtn.disabled = true;
            startBtn.textContent = '⏳ 批量处理中...';
        }

        for (const item of waitingItems) {
            console.log(`[AIProcessModule] 正在派发任务: ${item.name} (${item.id})`);
            try {
                await window.electronAPI.processMaterial({ materialId: item.id });
                this.refreshQueueStatus();
            } catch (err) {
                console.error(`[AIProcessModule] 处理单张失败: ${item.name}`, err);
            }
            await new Promise(resolve => setTimeout(resolve, 1000));
        }

        this.isProcessing = false;
        if (startBtn) {
            startBtn.disabled = false;
            startBtn.textContent = '🚀 开始批量处理';
        }
        console.log('[AIProcessModule] 批量处理队列执行完毕');
        alert('批量处理任务已完成');
    },

    async reProcess(id) {
        let item = this.queue.find(q => q.id === id);
        if (!item) {
            // 如果在当前队列没找到，从历史中找并加入当前队列
            const histItem = this.history.find(h => h.id === id);
            if (histItem) {
                item = { ...histItem };
                this.queue.push(item);
            }
        }

        if (item) {
            item.aiStatus = 'waiting';
            item.status = 'unprocessed';
            
            // 自动切回当前队列
            const currentTab = document.querySelector('.queue-tab[data-mode="current"]');
            if (currentTab) currentTab.click();

            this.renderQueue();
            if (!this.isProcessing) {
                this.startBatchProcess();
            }
        }
    }
};

window.AIProcessModule = AIProcessModule;
