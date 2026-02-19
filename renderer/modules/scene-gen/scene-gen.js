// 场景图生成模块逻辑
const SceneGenModule = {
    async init() {
        this.bindEvents();
        await this.loadCutoutMaterials();
    },

    bindEvents() {
        const genBtn = document.getElementById('generate-scene-btn');
        if (genBtn) {
            genBtn.onclick = () => this.generate();
        }

        // 导航切换监听
        const navItem = document.querySelector('.nav-item[data-view="scene-gen"]');
        if (navItem) {
            navItem.addEventListener('click', () => this.loadCutoutMaterials());
        }
    },

    async loadCutoutMaterials() {
        const select = document.getElementById('scene-material-select');
        if (!select) return;

        const materials = await window.electronAPI.getMaterials({});
        // 过滤出有抠图结果的素材
        const cutoutMaterials = materials.filter(m => m.versions?.some(v => v.type === 'cutout'));

        const currentVal = select.value;
        select.innerHTML = '<option value="">请选择素材...</option>' + 
            cutoutMaterials.map(m => `<option value="${m.id}" ${m.id === currentVal ? 'selected' : ''}>${m.name}</option>`).join('');
    },

    async generate() {
        const materialId = document.getElementById('scene-material-select').value;
        const prompt = document.getElementById('scene-prompt').value;

        if (!materialId) return alert('请选择素材');
        if (!prompt) return alert('请输入场景描述');

        const btn = document.getElementById('generate-scene-btn');
        btn.disabled = true;
        btn.textContent = '⏳ 正在生成...';

        // 模拟生成过程
        setTimeout(() => {
            btn.disabled = false;
            btn.textContent = '✨ 生成场景图';
            
            document.getElementById('scene-result-placeholder').style.display = 'none';
            document.getElementById('scene-result-display').style.display = 'block';
            
            // 随便放一张图作为模拟结果
            document.getElementById('scene-output-img').src = 'https://images.unsplash.com/photo-1505740420928-5e560c06d30e?ixlib=rb-1.2.1&auto=format&fit=crop&w=800&q=80';
            
            alert('场景图生成成功！');
        }, 3000);
    }
};

window.SceneGenModule = SceneGenModule;
