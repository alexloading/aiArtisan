// 渲染进程中枢
document.addEventListener('DOMContentLoaded', () => {
    initNavigation();
    initGlobalEvents();
    
    // 初始化子模块
    if (window.MaterialModule) window.MaterialModule.init();
    if (window.AIProcessModule) window.AIProcessModule.init();
    if (window.QualityEvalModule) window.QualityEvalModule.init();
    if (window.SceneGenModule) window.SceneGenModule.init();
    if (window.CopyScrapeModule) window.CopyScrapeModule.init();
});

function initNavigation() {
    const navItems = document.querySelectorAll('.nav-item');
    const contentViews = document.querySelectorAll('.content-view');
    const breadcrumb = document.getElementById('breadcrumb');

    navItems.forEach(item => {
        item.addEventListener('click', () => {
            const viewId = item.getAttribute('data-view');
            navItems.forEach(nav => nav.classList.remove('active'));
            item.classList.add('active');
            contentViews.forEach(view => view.classList.remove('active'));
            document.getElementById(viewId).classList.add('active');
            breadcrumb.textContent = `模块 / ${item.textContent.trim()}`;

            // 关键修复：切换视图时强制触发对应模块的数据刷新
            if (viewId === 'asset-manage' && window.MaterialModule) {
                window.MaterialModule.refreshData();
            }
            if (viewId === 'ai-process' && window.AIProcessModule) {
                window.AIProcessModule.checkPendingTasks();
            }
            if (viewId === 'quality-eval' && window.QualityEvalModule) {
                window.QualityEvalModule.refresh();
            }
        });
    });
}

function initGlobalEvents() {
    const dragOverlay = document.getElementById('drag-overlay');
    
    document.addEventListener('dragover', (e) => {
        e.preventDefault();
        dragOverlay.style.display = 'flex';
    });

    document.addEventListener('dragleave', (e) => {
        if (e.relatedTarget === null) dragOverlay.style.display = 'none';
    });

    document.addEventListener('drop', (e) => {
        e.preventDefault();
        dragOverlay.style.display = 'none';
    });

    // Modal 关闭
    document.getElementById('close-modal-btn').onclick = () => {
        document.getElementById('preview-modal').style.display = 'none';
    };

    window.addEventListener('keydown', (e) => {
        if (e.key === 'Escape') document.getElementById('preview-modal').style.display = 'none';
    });
}
