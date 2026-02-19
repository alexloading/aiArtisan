const { ipcMain, dialog, clipboard, nativeImage } = require('electron');
const path = require('path');
const fs = require('fs-extra');
const SparkMD5 = require('spark-md5');
const materialStore = require('./material.service');

async function calculateMD5(filePath) {
    const buffer = await fs.readFile(filePath);
    const spark = new SparkMD5.ArrayBuffer();
    spark.append(buffer);
    return spark.end();
}

const ALLOWED_FORMATS = ['.jpg', '.jpeg', '.png', '.raw', '.tiff', '.tif'];
function isValidFormat(filePath) {
    const ext = path.extname(filePath).toLowerCase();
    return ALLOWED_FORMATS.includes(ext);
}

async function processSingleFile(filePath, subCategory) {
    const md5 = await calculateMD5(filePath);
    const stats = await fs.stat(filePath);
    const name = path.basename(filePath);
    return await materialStore.addMaterial({
        name,
        path: filePath,
        size: stats.size,
        md5,
        format: path.extname(filePath).substring(1).toUpperCase(),
        subCategory
    });
}

function registerMaterialIPC() {
    // 防御性逻辑：先尝试移除旧的 Handler，防止热更新导致的重复注册报错
    const handlers = [
        'get:materials', 
        'get:categories', 
        'update:categories', 
        'get:config',
        'update:config',
        'update:material', 
        'delete:materials',
        'import:materials', 
        'open:file-dialog',
        'copy:image',
        'save:image-as'
    ];
    
    handlers.forEach(channel => {
        ipcMain.removeHandler(channel);
    });

    ipcMain.handle('get:materials', (event, filters) => materialStore.getMaterials(filters));
    ipcMain.handle('get:categories', () => materialStore.data.categories);
    ipcMain.handle('update:categories', async (event, categories) => {
        return await materialStore.updateCategories(categories);
    });
    ipcMain.handle('get:config', () => materialStore.getConfig());
    ipcMain.handle('update:config', async (event, config) => {
        return await materialStore.updateConfig(config);
    });
    ipcMain.handle('update:material', (event, { id, updates }) => materialStore.updateMaterial(id, updates));
    ipcMain.handle('delete:materials', (event, ids) => materialStore.deleteMaterials(ids));
    ipcMain.handle('open:file-dialog', (event, options) => dialog.showOpenDialog(options));
    
    ipcMain.handle('copy:image', (event, filePath) => {
        try {
            const image = nativeImage.createFromPath(filePath);
            clipboard.writeImage(image);
            return true;
        } catch (e) {
            console.error('Copy failed:', e);
            return false;
        }
    });

    ipcMain.handle('save:image-as', async (event, { path: filePath, filename }) => {
        try {
            const { filePath: savePath } = await dialog.showSaveDialog({
                defaultPath: filename || path.basename(filePath),
                filters: [{ name: 'Images', extensions: [path.extname(filePath).substring(1)] }]
            });
            if (savePath) {
                await fs.copy(filePath, savePath);
                return true;
            }
        } catch (e) {
            console.error('Save failed:', e);
        }
        return false;
    });
    
    ipcMain.handle('import:materials', async (event, { filePaths, categoryId }) => {
        const results = { imported: [], skipped: [], errors: [] };
        for (const filePath of filePaths) {
            try {
                if (!(await fs.exists(filePath))) continue;
                const stats = await fs.stat(filePath);
                if (stats.isDirectory()) {
                    const files = await fs.readdir(filePath);
                    for (const file of files) {
                        const subPath = path.join(filePath, file);
                        const subStats = await fs.stat(subPath);
                        if (subStats.isFile() && isValidFormat(subPath)) {
                            const res = await processSingleFile(subPath, categoryId);
                            if (res.success) results.imported.push(res.material);
                            else results.skipped.push({ path: subPath, reason: res.reason });
                        }
                    }
                } else if (stats.isFile() && isValidFormat(filePath)) {
                    const res = await processSingleFile(filePath, categoryId);
                    if (res.success) results.imported.push(res.material);
                    else results.skipped.push({ path: filePath, reason: res.reason });
                }
            } catch (error) {
                results.errors.push({ path: filePath, reason: error.message });
            }
        }
        return results;
    });
}

module.exports = { registerMaterialIPC };
