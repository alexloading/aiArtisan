const { app, BrowserWindow } = require('electron');
const path = require('path');
require('dotenv').config();

// 启用热更新
try {
    require('electron-reload')(path.join(__dirname, '..'), {
        electron: path.join(__dirname, '..', 'node_modules', '.bin', 'electron'),
        ignored: /data|[\\/]\./  // 忽略 data 目录和隐藏文件，防止写入数据时触发页面重载
    });
} catch (err) {
    console.log('热更新加载失败');
}

const { registerMaterialIPC } = require('./modules/material/material.ipc');
const { registerAIIPC } = require('./modules/ai/ai.ipc');

function createWindow() {
    const win = new BrowserWindow({
        width: 1300,
        height: 900,
        webPreferences: {
            preload: path.join(__dirname, '..', 'preload.js'),
            contextIsolation: true,
            nodeIntegration: false
        }
    });
    win.loadFile(path.join(__dirname, '..', 'renderer', 'index.html'));
}

app.whenReady().then(() => {
    registerMaterialIPC();
    registerAIIPC();
    createWindow();
});

app.on('window-all-closed', () => {
    if (process.platform !== 'darwin') app.quit();
});
