# 隔离修复线（未应用到运行副本）

- 目录：`/Users/duchi/Desktop/code/clawnote-fix-20261116`
- 分支：`fix/isolated-review-20261116`，基线 `f17eda7`，并接入主仓库当时的未提交认证 / DeepSeek 工作。
- 未改：桌面主仓库 dirty 树、`clawnote-candidate`（32182）、`clawnote-astryx`（4188）、既有检查点与微信 worktree。
- 未合并：检查点产品功能、微信登录分支、design-tokens、Astryx 运行副本。
- Astryx 体积拆分在另一隔离目录：`/Users/duchi/Desktop/application/clawnote-astryx-fix-20261116`。
- 验证（仅本目录，无真实业务库写入、无付费模型调用）：
  - `npm run test:auth`：38 通过 / 0 失败
  - `npm run test:agent`：11 通过 / 0 失败
  - `npx tsc --noEmit --incremental false`：通过
