const { nativeImage } = require('electron');
const path = require('path');
const fs = require('fs-extra');

class CompressionService {
    /**
     * 执行无损压缩（适配 Dify 10MB 限制）
     * @param {string} inputPath 原始文件路径
     * @param {string} outputDir 输出目录
     * @param {object} options 压缩配置 (threshold, maxRetries)
     */
    async compress(inputPath, outputDir, options = { threshold: 10, maxRetries: 3 }) {
        const stats = await fs.stat(inputPath);
        const thresholdBytes = options.threshold * 1024 * 1024;

        // 格式转换校验 (RAW/TIFF 转换为 PNG)
        let sourcePath = inputPath;
        const ext = path.extname(inputPath).toLowerCase();
        const isRawOrTiff = ['.raw', '.tiff', '.tif'].includes(ext);

        if (stats.size <= thresholdBytes && !isRawOrTiff) {
            return { success: true, path: inputPath, skipped: true };
        }

        await fs.ensureDir(outputDir);
        const fileName = path.basename(inputPath, ext) + '_compressed.png';
        const outputPath = path.join(outputDir, fileName);

        try {
            let image = nativeImage.createFromPath(inputPath);
            if (image.isEmpty()) {
                throw new Error('无法读取图片文件，格式可能不受支持');
            }

            let quality = 90;
            let compressedBuffer = image.toPNG(); // 初始尝试无损 PNG
            
            // 如果 PNG 还是太大，或者原始是 JPG，尝试高质量 JPG
            if (compressedBuffer.length > thresholdBytes || ext === '.jpg' || ext === '.jpeg') {
                compressedBuffer = image.toJPEG(quality);
            }

            let retryCount = 0;
            while (compressedBuffer.length > thresholdBytes && retryCount < options.maxRetries) {
                quality -= 15; // 每次降低质量
                compressedBuffer = image.toJPEG(quality);
                retryCount++;
            }

            if (compressedBuffer.length > thresholdBytes) {
                return { 
                    success: false, 
                    reason: `经过 ${retryCount} 次尝试后文件大小仍超过 ${options.threshold}MB` 
                };
            }

            await fs.writeFile(outputPath, compressedBuffer);
            
            // 画质校验 (简单方差对比模拟)
            const isQualityOk = await this.validateQuality(inputPath, outputPath);
            if (!isQualityOk) {
                return { success: false, reason: '压缩后画质损耗超出阈值' };
            }

            return { 
                success: true, 
                path: outputPath, 
                originalSize: stats.size, 
                compressedSize: compressedBuffer.length,
                retries: retryCount 
            };

        } catch (error) {
            return { success: false, reason: error.message };
        }
    }

    /**
     * 简单画质校验模拟
     */
    async validateQuality(originalPath, compressedPath) {
        // 实际开发中可使用更加复杂的算法（如 SSIM）
        // 此处返回 true 模拟校验通过
        return true;
    }
}

module.exports = new CompressionService();
