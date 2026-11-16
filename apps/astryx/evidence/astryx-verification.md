# UI-MODULES-03 验证记录

日期：2026-11-13。预览：http://127.0.0.1:4188/clawnote 。组件版本：Astryx 0.7.14。

## 已通过

- `npm run build`：TypeScript 与 Vite 构建通过。仍有既有的大包提示：主包约3.55MB、gzip约1.15MB，超过配置的2000kB提示阈值。
- 五页分别在1440×900、1280×800、1024×768、768×1024、390×844检查，共25组无整页横向溢出；见 `astryx-layout-checks.json`。
- 实际多维表格：搜索3→1→3条、五个已有视图切换、字段 Dialog、排序 Popover、记录 Drawer 的字段/评论/历史与 Escape。精确列宽检查通过。
- 实际生产记录：阶段/甘特/历史切换、历史展开；保存范围与日期、登记证据的按钮均为 submit，原 required 属性保留。
- 实际 AI：六个子入口可加载；设置深色→浅色、玻璃关→开均恢复初始状态。
- 事件编辑器手机宽度366px，390px视口内完整显示；日期/时间分行，避免值被截断；未选中复选框有明确边界。
- 最终视觉复查修正 AI 输入框双层边框、导航换行间距及设置主题选项间距。

## 隔离回调测试

入口 `evidence/fixtures/index.html` 导入实际 GridView/EventEditor，使用内存记录与回调，不连接业务写入接口。状态证据为 `astryx-fixture-state.json`。

- 文本与数字编辑、Enter 提交与焦点前移。
- 单选、多选添加并关闭提交、日期选择。
- 数字汇总结果10、分组折叠、列宽240→280。
- 事件结束早于开始时显示错误并禁用保存；恢复有效时间后保存回调得到正确时间。
- 全天开关隐藏/恢复时间输入；嵌套日期弹层 Esc 只关闭弹层；关闭事件后焦点返回触发按钮。

## 未运行与边界

本轮未提交真实生产项目、事件、表格记录或 AI 任务/审批；未为验证修改既有文档。未做所有业务写入、所有导入导出、真实模型流式任务、多人同步、完整屏幕阅读器/对比度/200%缩放或性能压测。原后台与部署保持不变。

## 截图

五页桌面截图为 `astryx-v2-bitable.png`、`astryx-v2-production.png`、`astryx-v2-calendar.png`、`astryx-v2-ai.png`、`astryx-v2-settings.png`；同名 `-mobile.png` 为390px预览。`astryx-record-drawer.png` 展示实际记录抽屉；`astryx-calendar-editor-mobile.png` 展示隔离事件编辑器的手机布局。

源文件修改清单：`astryx-changed-files.json`。组件能力边界见 [ASTRYX-COVERAGE.md](../docs/design/ASTRYX-COVERAGE.md)。
