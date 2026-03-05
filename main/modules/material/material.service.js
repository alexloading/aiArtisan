const path = require('path');
const fs = require('fs-extra');

class MaterialStore {
    constructor() {
        this.dataPath = path.join(process.cwd(), 'data', 'materials.json');
        this.data = {
            categories: [
                // ... 现有分类结构将通过 init 保持
            ],
            materials: [],
            tags: ['主图备选', '详情图素材', '瑕疵素材', '紧急处理'],
            config: {
                difyBaseUrl: 'https://api.dify.ai/v1',
                // 精修专用：全局 Dify App Key（用于 /workflows/run 授权），请在系统配置中填写
                cutoutWorkflowId: '',
                compressionThreshold: 10, // MB
                maxCompressionRetries: 3,
                outputDir: path.join(process.cwd(), 'data', 'processed')
            }
        };
        this.init();
    }

    async init() {
        await fs.ensureDir(path.dirname(this.dataPath));
        await fs.ensureDir(this.data.config.outputDir);
        
        if (await fs.exists(this.dataPath)) {
            const savedData = await fs.readJson(this.dataPath);
            
            // 合并数据
            this.data.materials = savedData.materials || [];
            this.data.tags = savedData.tags || this.data.tags;
            this.data.config = { ...this.data.config, ...(savedData.config || {}) };
            
            // 如果存档中有分类，则合并存档分类
            if (savedData.categories) {
                // 确保默认分类始终存在
                const hasDefault = savedData.categories.some(c => c.id === 'default-parent');
                if (!hasDefault) {
                    this.data.categories = [
                        {
                            "id": "default-parent",
                            "name": "默认分类",
                            "sub": [{ "id": "default", "name": "未分类", "prompt": "日常电商拍摄精修", "workflowId": "" }]
                        },
                        ...savedData.categories
                    ];
                } else {
                    this.data.categories = savedData.categories;
                }
            } else {
                // 如果完全没有分类，初始化默认分类
                this.data.categories = [
                    {
                        "id": "default-parent",
                        "name": "默认分类",
                        "sub": [{ "id": "default", "name": "未分类", "prompt": "日常电商拍摄精修", "workflowId": "" }]
                    }
                ];
            }

            await this.save(); // 立即保存修复后的数据
        } else {
            // 初始化默认分类
            this.data.categories = [
                {
                    "id": "default-parent",
                    "name": "默认分类",
                    "sub": [{ "id": "default", "name": "未分类", "prompt": "日常电商拍摄精修", "workflowId": "" }]
                }
            ];
            await this.save();
        }
    }

    async save() {
        await fs.writeJson(this.dataPath, this.data, {
            spaces: 2
        });
    }

    async addMaterial(material) {
        const isDuplicate = this.data.materials.some(m => m.md5 === material.md5 || (m.name === material.name && m.size === material.size));
        if (isDuplicate) return {
            success: false,
            reason: 'duplicate'
        };

        this.data.materials.push({
            id: Date.now().toString(36) + Math.random().toString(36).substr(2, 5),
            createdAt: new Date().toISOString(),
            status: 'unprocessed',
            score: null,
            level: null,
            tags: [],
            versions: [],
            logs: [],
            ...material
        });
        await this.save();
        return {
            success: true,
            material: this.data.materials[this.data.materials.length - 1]
        };
    }

    getMaterials(filters = {}) {
        let results = [...this.data.materials];
        if (filters.keyword) {
            const kw = filters.keyword.toLowerCase();
            results = results.filter(m => m.name.toLowerCase().includes(kw));
        }
        if (filters.category) results = results.filter(m => m.category === filters.category);
        if (filters.subCategory) {
            results = results.filter(m => {
                if (filters.subCategory === 'default') {
                    return m.subCategory === 'default' || !m.subCategory;
                }
                return m.subCategory === filters.subCategory;
            });
        }
        if (filters.status) results = results.filter(m => m.status === filters.status);
        if (filters.level) results = results.filter(m => m.level === filters.level);

        results.sort((a, b) => (b.score || 0) - (a.score || 0));
        return results;
    }

    async updateMaterial(id, updates) {
        const index = this.data.materials.findIndex(m => m.id === id);
        if (index !== -1) {
            this.data.materials[index] = {
                ...this.data.materials[index],
                ...updates
            };
            await this.save();
            return true;
        }
        return false;
    }

    async deleteMaterials(ids) {
        const toDelete = this.data.materials.filter(m => ids.includes(m.id));
        
        for (const m of toDelete) {
            // 清理生成的版本文件 (不删除原始素材)
            if (m.versions && m.versions.length > 0) {
                for (const v of m.versions) {
                    try {
                        // 确保不删除原始素材文件
                        if (v.path && v.path !== m.path && await fs.exists(v.path)) {
                            await fs.remove(v.path);
                        }
                    } catch (e) {
                        console.error(`清理文件失败: ${v.path}`, e);
                    }
                }
            }
        }

        this.data.materials = this.data.materials.filter(m => !ids.includes(m.id));
        await this.save();
        return true;
    }

    async appendLog(id, message, level = 'info') {
        const index = this.data.materials.findIndex(m => m.id === id);
        if (index !== -1) {
            if (!this.data.materials[index].logs) this.data.materials[index].logs = [];
            this.data.materials[index].logs.push({
                timestamp: new Date().toISOString(),
                message,
                level
            });
            await this.save();
            return true;
        }
        return false;
    }

    async updateCategories(categories) {
        this.data.categories = categories;
        await this.save();
        return true;
    }

    async updateConfig(config) {
        this.data.config = { ...this.data.config, ...config };
        await this.save();
        return true;
    }

    getConfig() {
        return this.data.config;
    }
}

module.exports = new MaterialStore();
