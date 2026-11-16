# ClawNote 项目约定

## UI 设计与实现

- 新增、修改或审查任何 ClawNote 页面前，阅读 `docs/design/UI-SYSTEM.md` 与 `.interface-design/system.md`。
- 现行基线是用户认可的极简玻璃工作台；字体、布局、材质、组件状态和动效使用 `docs/design/ui-tokens.css` 中的约定。本预览已接入该文件；主页和文档迁移状态见 DEV_STATUS.md，不能推断其他模块已迁移。
- `design/clawnote-next/`、`design/clawnote-web-v2/`、`design/clawnote-web-v3/` 是历史方案；冲突时以现行规范为准。
- 使用 Astryx 组件与统一适配层；保留现有功能、权限、审批和数据行为。禁止为视觉简化删除能力。
- 按模块实施并验证；不得因为一项局部任务自动重写全部页面。新全局规则同步主规范与令牌，报告实际完成和待验证项。
- 尊重工作区现有改动，避免覆盖与任务无关的文件。
