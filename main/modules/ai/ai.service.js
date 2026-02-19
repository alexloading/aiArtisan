const axios = require('axios');
const fs = require('fs-extra');
const FormData = require('form-data');
const path = require('path');

class AIService {
    /**
     * 调用 Dify 工作流处理素材
     * @param {string} filePath 本地文件路径
     * @param {string} apiKey Dify API Key (由分类绑定传入)
     * @param {object} config 全局基础配置 (baseUrl)
     * @param {object} inputs 附加输入参数
     * @param {function} onLog 日志回调函数
     */
    async processWorkflow(filePath, apiKey, config, inputs = {}, onLog = () => {}) {
        const { difyBaseUrl: baseUrl } = config;
        
        if (!apiKey) {
            throw new Error('缺少 Dify API Key (分类未绑定)');
        }

        try {
            // 1. 上传文件到 Dify
            onLog(`正在上传文件到 Dify 服务器...`);
            const fileId = await this.uploadFile(filePath, apiKey, baseUrl);
            onLog(`文件上传成功，得到文件 ID: ${fileId}`);

            // 2. 运行工作流
            const requestBody = {
                inputs: {
                    ...inputs,
                    image: {
                        transfer_method: 'local_file',
                        upload_file_id: fileId,
                        type: 'image'
                    }
                },
                response_mode: 'blocking',
                user: 'ai-artisan-client'
            };

            onLog(`发起工作流运行请求...`);
            onLog(`请求参数详情: ${JSON.stringify(requestBody, null, 2)}`);
            const response = await axios.post(
                `${baseUrl}/workflows/run`,
                requestBody,
                {
                    headers: {
                        'Content-Type': 'application/json',
                        'Authorization': `Bearer ${apiKey}`
                    }
                }
            );

            const result = response.data;
            const actualData = result.data || result;
            
            if (actualData.status === 'succeeded') {
                onLog('Dify 工作流执行完毕，结果已返回');
                return {
                    success: true,
                    outputs: actualData.outputs,
                    logs: actualData
                };
            }
            
            const errorDetail = actualData.error || actualData.message || '未知错误';
            onLog(`工作流执行失败: ${errorDetail}`, 'error');
            throw new Error(errorDetail);
        } catch (error) {
            const errorMsg = error.response?.data?.message || error.message;
            onLog(`Dify 调用异常: ${errorMsg}`, 'error');
            throw new Error(`Dify 调用异常: ${errorMsg}`);
        }
    }

    /**
     * 上传本地文件到 Dify 存储
     */
    async uploadFile(filePath, apiKey, baseUrl) {
        const form = new FormData();
        form.append('file', fs.createReadStream(filePath));
        form.append('user', 'ai-artisan-client');

        const response = await axios.post(`${baseUrl}/files/upload`, form, {
            headers: {
                ...form.getHeaders(),
                'Authorization': `Bearer ${apiKey}`
            }
        });

        return response.data.id;
    }
}

module.exports = new AIService();
