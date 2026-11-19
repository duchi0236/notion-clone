# 本轮验收证据

2026-11-18，独立开发分支与独立数据库。生产项目「AI 内容工作流闭环验证」。

## 已通过

- 实际从 ClawNote 生产记录进入内容工作流，工作区文档绑定及两轮运行可回看。
- 第一轮真实公开检索并整理 6 条来源，比较风格，保存推荐理由，按实际三条数据修订规格并保留旧版。
- 从应用确认入口调用本机已登录 Codex，在独立 Git worktree 修改 index.html 和 filter.mjs，保持既有来源、默认顺序和原始测试。
- 独立运行原测试，5/5 通过。
- macOS 本机 Chrome 156，9 项浏览器代理走查通过，包含即时筛选、大小写与空白、中文分类、URL、空状态、键盘恢复、焦点、来源链接和减少动态效果。
- 测试与代理走查证据回写同一运行。原生产阶段 WF-E2E 证据通过，项目修订 4，阶段 ACCEPTED，DEV_STATUS 受控区和原甘特行随原事务更新。
- 第二轮使用「资料整理」工具，第一轮使用「视觉参考优先」。第二轮重新真实检索，保留 5 条来源与两个不同方向，等待用户选择。
- 刷新完整运行链接可回到指定内容和运行，第一轮显示已验收，第二轮显示待选择方向。
- 既有单元测试 25/25、专用隔离集成测试 8/8、TypeScript 检查通过。

## 文件

- 本机保留 completed-run.json、second-run.json 两份原始回读，便于核对完整运行。
- production-stage-readback.json 为原生产记录阶段、证据、文档和甘特行回读。
- generated-code.patch 为真实 Codex 产物差异。
- mac-browser-checks.json 为实际浏览器操作断言。
- integrated-completed.png、second-run-directions.png 为接入后的页面截图。
- generated-search.png、generated-empty.png 为生成页面的默认与空状态。
- 本机保留 unit-tests.log、integration-tests.log 等原始测试输出。

生成代码与完整任务、原始差异、独立测试回执持久保存在本开发目录的 .clawnote-data/workflow-deliveries/first-completed。该目录由本机保存，包含当前可检查的 Git worktree。

## 验证边界

当前验收针对隔离开发实例和上述小型资料搜索功能。VoiceOver 人工试听、打包后的 Mac 应用及正式发布仍待验证。浏览器代理验收方式已在运行记录中标明。

项目缺少 ESLint 配置，next lint 会进入首次配置向导，本轮未增设配置。project-plan-sync 能力刷新计划因旧清单绑定另一源码目录返回 not_updated，原绑定保留。本地 PRD、DEV_STATUS 和本页随开发结果交付。
