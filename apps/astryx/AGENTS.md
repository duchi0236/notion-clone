# ClawNote 项目约定

## UI 设计与实现

- 新增、修改或审查任何 ClawNote 页面前，阅读 `docs/design/UI-SYSTEM.md` 与 `.interface-design/system.md`。
- 现行基线是用户 2026-11-19 确认的极简玻璃工作台，这一版就是最新版。字体、布局、材质、组件状态和动效使用 `docs/design/ui-tokens.css` 中的玻璃约定。不要再改材质，不要重新启用 `data-design="soft-white"` 或 2026-11-17 的白色立体工作台。本预览已接入该文件；主页和文档迁移状态见 DEV_STATUS.md，不能推断其他模块已迁移。
- `design/clawnote-next/`、`design/clawnote-web-v2/`、`design/clawnote-web-v3/` 是历史方案；冲突时以现行规范为准。
- 使用 Astryx 组件与统一适配层；保留现有功能、权限、审批和数据行为。禁止为视觉简化删除能力。
- 按模块实施并验证；不得因为一项局部任务自动重写全部页面。新全局规则同步主规范与令牌，报告实际完成和待验证项。
- 尊重工作区现有改动，避免覆盖与任务无关的文件。

## 开发过程记录

每一轮开发用 `node scripts/round.mjs` 留下记录，不手写进页面：

1. 接到需求后 `open --title … --ask … --quoted`。
2. 动手前 `shot --before --page … --url …`。
3. 每次检查用 `check --kind build -- npm run build`。结果以命令退出码为准，不口头写成通过。
4. 改完后 `shot --page … --url …`。
5. 有提交时 `commit`，最后 `close --changed … --remaining …`。

令牌只放在 `.round-token` 或 `CLAWNOTE_ROUND_TOKEN`，脚本不创建也不打印令牌。后端没开时操作留在 `.round/outbox`，下次调用先补发。
