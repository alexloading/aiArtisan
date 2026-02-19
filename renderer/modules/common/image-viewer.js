// 图片查看器核心逻辑
const ImageViewer = {
    scale: 1,
    translateX: 0,
    translateY: 0,
    isDragging: false,
    startX: 0,
    startY: 0,
    
    init() {
        const canvas = document.getElementById('viewer-canvas');
        const img = document.getElementById('viewer-img');
        
        // 鼠标滚轮缩放
        canvas.addEventListener('wheel', (e) => {
            e.preventDefault();
            const delta = e.deltaY > 0 ? 0.9 : 1.1;
            this.zoom(delta);
        });
        
        // 拖拽平移
        canvas.addEventListener('mousedown', (e) => {
            this.isDragging = true;
            this.startX = e.clientX - this.translateX;
            this.startY = e.clientY - this.translateY;
        });
        
        window.addEventListener('mousemove', (e) => {
            if (!this.isDragging) return;
            this.translateX = e.clientX - this.startX;
            this.translateY = e.clientY - this.startY;
            this.updateTransform();
        });
        
        window.addEventListener('mouseup', () => {
            this.isDragging = false;
        });
        
        // 按下 Esc 关闭
        window.addEventListener('keydown', (e) => {
            if (e.key === 'Escape' && document.getElementById('image-viewer-modal').style.display === 'flex') {
                this.close();
            }
        });
    },
    
    open(src, filename) {
        const modal = document.getElementById('image-viewer-modal');
        const img = document.getElementById('viewer-img');
        const filenameLabel = document.getElementById('viewer-filename');
        
        img.src = src;
        filenameLabel.textContent = filename || '未命名图片';
        modal.style.display = 'flex';
        
        // 等待图片加载后重置位置
        img.onload = () => {
            this.reset();
        };
    },
    
    close() {
        document.getElementById('image-viewer-modal').style.display = 'none';
        document.getElementById('viewer-img').src = '';
    },
    
    zoom(delta) {
        const newScale = this.scale * delta;
        // 限制缩放范围 0.1x 到 10x
        if (newScale > 0.1 && newScale < 10) {
            this.scale = newScale;
            this.updateTransform();
        }
    },
    
    zoomIn() {
        this.zoom(1.2);
    },
    
    zoomOut() {
        this.zoom(0.8);
    },
    
    reset() {
        this.scale = 1;
        this.translateX = 0;
        this.translateY = 0;
        this.updateTransform();
    },
    
    updateTransform() {
        const img = document.getElementById('viewer-img');
        img.style.transform = `translate(${this.translateX}px, ${this.translateY}px) scale(${this.scale})`;
    }
};

// 立即初始化
document.addEventListener('DOMContentLoaded', () => {
    ImageViewer.init();
});

window.ImageViewer = ImageViewer;
