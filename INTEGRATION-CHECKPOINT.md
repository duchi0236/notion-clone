# 检查点整合隔离线（2026-11-16）

本目录是新的隔离副本，不是运行版本。

- 分支：`fix/checkpoint-integrate-20261116`
- 产品基线：`55950e2`（clawnote-checkpoint-20261112，含素材库、保存队列、画廊、生产记录）
- 适配来源：第一批隔离修复 `2460258`（`/Users/duchi/Desktop/code/clawnote-fix-20261116`，其本身基于 `f17eda7` + 主仓库当时未提交的认证 / DeepSeek）
- 未修改：主仓库 dirty 树、`clawnote-candidate`、运行中的 4188 Astryx、原检查点 worktree、`/private/tmp` 微信 worktree

详情见 `SOURCE-DIFF.md` 与 `APPLY-ROLLBACK.md`。

## 本轮验证（2026-11-16，Asia/Shanghai）

在本隔离目录使用临时环境变量，DATABASE_URL 指向未使用的 127.0.0.1:65535，不写真实业务库，不调付费模型，不启动会替换 32182 的服务。

- `npm run test:auth`：38 通过 / 0 失败
- `npm run test:unit`：19 通过 / 0 失败（含原 agent-runtime 11 项，以及认证路由 / 导航隔离 / 保存重试 / 草稿工具策略）
- `npx tsc --noEmit --incremental false`：通过
- `CLAWNOTE_DIST_DIR=.next-isolated-fix npx next build`：通过（约 63 秒，Next.js 14.2.35；产物不写入运行副本）

未跑：`test:auth:integration`、`test:agent:smoke`（会写数据库或连服务）。

## Next.js 补丁（仅本隔离线）

官方来源：[Next.js Security Update: December 11, 2025](https://nextjs.org/blog/security-update-2025-12-11)。

- 本仓库使用 App Router。14.x 被列为受 DoS 影响（CVE-2025-55184，完整修复 CVE-2025-67779），同大版本补丁为 14.2.35。
- 同一公告中，源码暴露 CVE-2025-55183 的勾选在 15.x / 16.x；未把该 CVE 声称到 14.2.5。
- 本隔离线已从 14.2.5 升到 14.2.35（未升大版本）。未写回 candidate / 主仓库 dirty 树。运行中的 32182 仍是 14.2.5。
