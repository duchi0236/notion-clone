# ClawNote Astryx 工作台

主页与文档编辑页的可操作新版前端，基于用户确认的极简玻璃 UI 规范。真实业务来自当前运行的 ClawNote，非静态展示或模拟数据。

## 使用

- 前端：http://127.0.0.1:4188/clawnote
- 后端：现有 http://127.0.0.1:32182；必须保持运行。
- 在本目录运行 `npm ci --legacy-peer-deps`、`npx prisma generate`、`npm run dev`。
- `npm run typecheck` 检查类型；`npm run build` 检查并生成 dist。此预览的 API 代理在 Vite dev server 中，dist 不包含后端或凭据。
- 可通过进程环境继续传入原 NEXT_PUBLIC_COLLAB / NEXT_PUBLIC_COLLAB_WS / NEXT_PUBLIC_DRAWIO_URL 公共配置；本次默认未启用多人 WebSocket。

预览使用原工作空间，编辑会保存到原文档。原 32182 前端未替换。Astryx 0.7.14 使用 React 19，因此本实现独立运行，原 React 18 应用继续可用。代码来源见 SOURCE.md。

## 实现

- 主页：真实最近文档、Astryx Table、分类/收藏 TabList、模板 Dialog、导入、新建、全局搜索。
- 编辑页：208px 可折叠导航、56px 工具栏、640px 正文、28/40 标题、15/28 正文；文档树、自动保存、块插入、嵌套页面、评论、历史/恢复、分享、封面/素材和 Agent 面板沿用原数据流程。
- Button、TextInput、TextArea、CheckboxInput、Selector、Slider 统一通过 Astryx 适配层；菜单、弹窗、浮层直接使用 Astryx DropdownMenu、Dialog、Popover；主页用 Layout/Text/Table/TabList。
- 富文本内容保留原 Tiptap 引擎及节点格式；树与插入菜单由 Astryx 控件组合，保留原拖动/键盘行为。文件选择器、contentEditable、媒体和嵌入内容不是替换对象。这些边界遵循设计规范第 6 节。
- 当前现存六个主入口全部保留（额外包含生产记录）；其他模块没有宣称完成视觉迁移。

尺寸和真实操作验收见 DEV_STATUS.md 与 evidence/verification.md。
