# AI 修图匠 - 项目开发规范

## 1. 目录结构规范 (模块隔离版)
项目采用按进程、按功能模块的“完全隔离”组织方式。每个业务模块在主进程和渲染进程中都拥有独立的文件夹。

```text
aiArtisan/
├── main/                   # 主进程逻辑
│   ├── index.js            # 主进程入口 (负责窗口初始化与模块注册)
│   └── modules/            # 业务模块 (主进程侧)
│       ├── material/       # 素材管理模块
│       │   ├── material.ipc.js     # IPC 监听注册
│       │   └── material.service.js # 核心服务 (Store/业务逻辑)
│       └── ai/             # AI 处理模块
│           ├── ai.ipc.js
│           └── ai.service.js
├── renderer/               # 渲染进程逻辑 (前端)
│   ├── index.html          # 页面主体
│   ├── main.js             # 前端中枢 (路由/全局初始化)
│   ├── assets/             # 全局静态资源 (CSS, Fonts)
│   └── modules/            # 业务模块 (渲染进程侧 - 视图相关)
│       ├── material/       # 素材管理模块视图
│       │   ├── material.js # 交互逻辑
│       │   └── material.css # 模块专属样式
│       └── ai-process/     # AI 处理模块视图
│           ├── ai-process.js
│           └── ai-process.css
├── shared/                 # 跨进程共享的常量或工具
├── data/                   # 本地存储数据 (Git 忽略)
└── PROJECT_SPEC.md         # 本规范文档
```

## 2. 核心开发原则
- **模块自治**：每个功能模块的代码（JS/CSS/IPC）必须严格存放在对应的 `modules/{name}/` 文件夹下。
- **视图隔离**：渲染进程中，模块专属的 CSS 必须与 JS 放在同级模块文件夹内，通过 HTML 或主 JS 引入。
- **IPC 命名**：统一采用 `action:module` 格式（如 `fetch:materials`, `start:ai-process`）。
- **进程职责**：
    - 主进程：文件系统、API 调用、持久化存储。
    - 渲染进程：DOM 操作、用户交互、数据请求代理。

## 3. 命名与代码风格
- **文件夹名**：小写字母加中划线（如 `asset-manage`）。
- **文件名**：后缀标识职责（如 `.ipc.js`, `.service.js`）。
- **CSS 规范**：使用模块前缀避免样式污染（如 `.material-grid`, `.ai-btn`）。

## 4. 重构要求
在增加新功能时，先创建对应的模块文件夹，严禁在 `main/index.js` 或 `renderer/main.js` 中直接书写具体业务逻辑。
