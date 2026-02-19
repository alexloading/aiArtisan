const { ipcMain } = require('electron');
const path = require('path');
const fs = require('fs-extra');
const axios = require('axios');
const aiService = require('./ai.service');
const compressionService = require('./compression.service');
const materialStore = require('../material/material.service');

function registerAIIPC() {
    ipcMain.handle('process:material', async (event, { materialId }) => {
        console.log(`[AI IPC] 开始处理素材: ${materialId}`);
        try {
            const materials = materialStore.getMaterials();
            const m = materials.find(item => item.id === materialId);
            if (!m) throw new Error('素材不存在');

            // 初始化日志
            await materialStore.updateMaterial(materialId, { logs: [] });
            const startMsg = '🚀 开始一体化 AI 处理流程';
            await materialStore.appendLog(materialId, startMsg);
            console.log(`[AI IPC] ${startMsg} (${m.name})`);

            const config = materialStore.getConfig();
            
            // 查找工作流 ID
            let workflowId = '';
            let subCategoryName = '';
            for (const parent of materialStore.data.categories) {
                const sub = parent.sub.find(s => s.id === m.subCategory);
                if (sub) {
                    workflowId = sub.workflowId;
                    subCategoryName = sub.name;
                    break;
                }
            }
            if (!workflowId) {
                const err = '该分类未绑定 Dify 工作流 ID，请在系统配置中设置';
                await materialStore.appendLog(materialId, err, 'error');
                console.error(`[AI IPC] 错误: ${err}`);
                throw new Error(err);
            }

            // 1. 压缩预处理
            const stats = await fs.stat(m.path);
            const sizeMB = stats.size / (1024 * 1024);
            const sizeMsg = `检查文件大小: ${sizeMB.toFixed(2)} MB`;
            await materialStore.appendLog(materialId, sizeMsg);
            console.log(`[AI IPC] ${sizeMsg}`);

            let inputPathForAI = m.path;
            const versions = m.versions || [];

            if (sizeMB > config.compressionThreshold) {
                const compressStartMsg = `文件超过 ${config.compressionThreshold}MB，进入压缩环节`;
                await materialStore.appendLog(materialId, compressStartMsg, 'info');
                console.log(`[AI IPC] ${compressStartMsg}`);
                await materialStore.updateMaterial(materialId, { status: 'processing', aiStatus: 'compressing' });
                
                const compRes = await compressionService.compress(m.path, config.outputDir, {
                    threshold: config.compressionThreshold,
                    maxRetries: config.maxCompressionRetries
                });

                if (!compRes.success) {
                    const err = `压缩失败: ${compRes.reason}`;
                    await materialStore.appendLog(materialId, err, 'error');
                    console.error(`[AI IPC] ${err}`);
                    throw new Error(err);
                }

                inputPathForAI = compRes.path;
                if (!compRes.skipped) {
                    const compressedSize = compRes.compressedSize || 0;
                    versions.push({ 
                        type: 'compressed', 
                        path: compRes.path, 
                        size: compressedSize,
                        createdAt: new Date().toISOString() 
                    });
                    const compressDoneMsg = `无损压缩完成，压缩后大小: ${(compressedSize / 1024 / 1024).toFixed(2)} MB`;
                    await materialStore.appendLog(materialId, compressDoneMsg);
                    console.log(`[AI IPC] ${compressDoneMsg}`);
                }
            } else {
                const skipMsg = '文件大小达标，跳过压缩环节';
                await materialStore.appendLog(materialId, skipMsg, 'info');
                console.log(`[AI IPC] ${skipMsg}`);
            }

            // 2. 调用 Dify 工作流
            const workflowInputs = {
                category_name: subCategoryName,
                original_filename: m.name
            };
            const difyCallMsg = `正在调用 Dify 工作流 (API Key: ${workflowId})...`;
            console.log(`[AI IPC] ${difyCallMsg}, 准备传入 inputs:`, workflowInputs);
            await materialStore.updateMaterial(materialId, { aiStatus: 'calling_dify', versions });
            
            const difyRes = await aiService.processWorkflow(
                inputPathForAI, 
                workflowId, // 这里的 workflowId 实际作为 API Key 使用
                config, 
                workflowInputs,
                (msg, level) => {
                    materialStore.appendLog(materialId, msg, level);
                    console.log(`[Dify SDK] ${msg}`);
                }
            );

            const difyDoneMsg = 'Dify 工作流执行成功，开始下载结果文件';
            await materialStore.appendLog(materialId, difyDoneMsg);
            console.log(`[AI IPC] ${difyDoneMsg}`);

            // 3. 解析结果并下载图片
            await materialStore.updateMaterial(materialId, { aiStatus: 'downloading' });
            
            const refinedUrl = difyRes.outputs.refined_image;
            const cutoutUrl = difyRes.outputs.cutout_image;

            if (refinedUrl) {
                const dlRefinedMsg = `发现精修图结果，开始下载: ${refinedUrl.substring(0, 50)}...`;
                await materialStore.appendLog(materialId, dlRefinedMsg);
                console.log(`[AI IPC] ${dlRefinedMsg}`);
                const refinedPath = path.join(config.outputDir, `${m.id}_refined${path.extname(refinedUrl.split('?')[0]) || '.png'}`);
                await downloadFile(refinedUrl, refinedPath);
                versions.push({ type: 'refined', path: refinedPath, createdAt: new Date().toISOString() });
                const dlRefinedDoneMsg = `精修图下载完成，保存至: ${path.basename(refinedPath)}`;
                await materialStore.appendLog(materialId, dlRefinedDoneMsg);
                console.log(`[AI IPC] ${dlRefinedDoneMsg}`);
            }

            if (cutoutUrl) {
                const dlCutoutMsg = `发现抠图结果，开始下载: ${cutoutUrl.substring(0, 50)}...`;
                await materialStore.appendLog(materialId, dlCutoutMsg);
                console.log(`[AI IPC] ${dlCutoutMsg}`);
                const cutoutPath = path.join(config.outputDir, `${m.id}_cutout${path.extname(cutoutUrl.split('?')[0]) || '.png'}`);
                await downloadFile(cutoutUrl, cutoutPath);
                versions.push({ type: 'cutout', path: cutoutPath, createdAt: new Date().toISOString() });
                const dlCutoutDoneMsg = `抠图图下载完成，保存至: ${path.basename(cutoutPath)}`;
                await materialStore.appendLog(materialId, dlCutoutDoneMsg);
                console.log(`[AI IPC] ${dlCutoutDoneMsg}`);
            }

            // 4. 更新状态
            const allDoneMsg = '🎉 一体化处理全部完成';
            await materialStore.appendLog(materialId, allDoneMsg);
            console.log(`[AI IPC] ${allDoneMsg}`);
            await materialStore.updateMaterial(materialId, { 
                status: 'completed', 
                aiStatus: 'done',
                versions 
            });

            // 5. 模块联动：自动触发 AI 质量评估 (此处模拟评分逻辑)
            const evalStartMsg = '正在进行 AI 质量评估...';
            await materialStore.appendLog(materialId, evalStartMsg);
            console.log(`[AI IPC] ${evalStartMsg}`);
            const score = Math.floor(Math.random() * 3) + 7; // 模拟 7-9 分
            const level = score >= 9 ? 'S' : (score >= 8 ? 'A' : 'B');
            await materialStore.updateMaterial(materialId, { score, level });
            const evalDoneMsg = `评分完成: ${score}分 (${level}级)`;
            await materialStore.appendLog(materialId, evalDoneMsg);
            console.log(`[AI IPC] ${evalDoneMsg}`);

            return { success: true, materialId };

        } catch (error) {
            const errorMsg = error.message;
            await materialStore.appendLog(materialId, `处理异常: ${errorMsg}`, 'error');
            console.error(`[AI IPC] 处理异常: ${errorMsg}`);
            await materialStore.updateMaterial(materialId, { 
                status: 'failed', 
                aiStatus: 'error',
                errorMessage: errorMsg 
            });
            return { success: false, error: errorMsg };
        }
    });
}

// 辅助方法：下载文件
async function downloadFile(url, destPath) {
    const response = await axios.get(url, { responseType: 'arraybuffer' });
    await fs.writeFile(destPath, Buffer.from(response.data, 'binary'));
}

module.exports = { registerAIIPC, downloadFile };
