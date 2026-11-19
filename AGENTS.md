# ClawNote 项目约定

## 当前 Web 入口

- `apps/astryx` 是 4190 现行 Web 应用的源码。修改页面及业务交互从这里开始，使用该目录的设计规范。根目录的 `npm run dev` 启动它，4188 跳到 4190。
- 4190 继续使用原配的 32182 服务。根目录的 Next 工作台与 32194 工作流实例供历史回看及独立开发，使用 `npm run dev:next` 启动。

## UI 设计与实现

- 新增、修改或审查任何 ClawNote 页面前，阅读 `docs/design/UI-SYSTEM.md` 与 `.interface-design/system.md`。
- 现行基线是用户认可的极简玻璃工作台；字体、布局、材质、组件状态和动效使用 `docs/design/ui-tokens.css` 中的约定。工作台外壳已按该材质实现；不能据此推断各业务页已全部迁移。
- `design/clawnote-next/`、`design/clawnote-web-v2/`、`design/clawnote-web-v3/` 是历史方案；冲突时以现行规范为准。
- 使用 Astryx 组件与统一适配层；保留现有功能、权限、审批和数据行为。禁止为视觉简化删除能力。
- 按模块实施并验证；不得因为一项局部任务自动重写全部页面。新全局规则同步主规范与令牌，报告实际完成和待验证项。
- 尊重工作区现有改动，避免覆盖与任务无关的文件。
