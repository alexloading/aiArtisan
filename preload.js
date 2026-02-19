const { contextBridge, ipcRenderer } = require('electron');

contextBridge.exposeInMainWorld('electronAPI', {
    // AI 模块
    processMaterial: (data) => ipcRenderer.invoke('process:material', data),
    
    // 素材模块
    importMaterials: (filePaths) => ipcRenderer.invoke('import:materials', filePaths),
    getMaterials: (filters) => ipcRenderer.invoke('get:materials', filters),
    getCategories: () => ipcRenderer.invoke('get:categories'),
    updateCategories: (categories) => ipcRenderer.invoke('update:categories', categories),
    updateConfig: (config) => ipcRenderer.invoke('update:config', config),
    getConfig: () => ipcRenderer.invoke('get:config'),
    updateMaterial: (id, updates) => ipcRenderer.invoke('update:material', { id, updates }),
    deleteMaterials: (ids) => ipcRenderer.invoke('delete:materials', ids),
    openFileDialog: (options) => ipcRenderer.invoke('open:file-dialog', options),
    copyImageToClipboard: (path) => ipcRenderer.invoke('copy:image', path),
    saveImageAs: (path, filename) => ipcRenderer.invoke('save:image-as', { path, filename })
});
