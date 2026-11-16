# 开发轮次结构化存储（契约 v1）

本说明描述统一开发分支上的最小纵向切片：把「需求 → 执行事件 → Git/工作区引用 → 验证 → 产物引用 → 人工验收」存成可校验的结构化数据。这是新代码与隔离测试，不是实时采集，也尚未部署到运行中的 32182 / 4188，更不能把示例数据当成业务事实。

## 和现有生产记录的关系

原有生产记录仍存放在 `KnowledgeObject`（`PRODUCTION_PROJECT` / `STAGE` / `EVIDENCE` / `EVENT`）中。证据里的 `codeRevision` 仍是文本登记，本切片没有改写那套接口。

开发轮次使用新增 Prisma 表，同属一个 `Workspace`，可选择填写 `productionProjectId` 指向同工作空间的 `PRODUCTION_PROJECT`。没有生产项目也可以先建轮次。两者兼容，不互相覆盖。

## 实体如何串联

```
Workspace
  └── DevCycle（开发轮次，契约版本、需求目标与来源、分层状态）
        ├── 可选 parentCycle（继续 / 尝试 / 合入，必须同工作空间）
        ├── DevCycleEvent（追加事件：开始、步骤、失败、重试、完成；有序号和幂等键）
        ├── DevCodeRef（显式 Git 提交、脏工作区或快照引用，不是自由文本版本号）
        ├── DevVerification（验证结果和范围；缺失或 UNKNOWN 不等于通过）
        ├── DevArtifactRef（截图/报告/预览等引用和校验摘要，不存文件正文）
        └── DevAcceptance（人工决定；验收人只能来自登录会话）
```

分层状态是分开的：

- 实现：`NOT_STARTED` / `IN_PROGRESS` / `IMPLEMENTED` / `REWORK`
- 验证：`NOT_RUN` / `PASSED_IN_SCOPE` / `FAILED` / `ERROR` / `EVIDENCE_STALE` / `UNKNOWN`
- 验收：`NOT_SUBMITTED` / `PENDING` / `ACCEPTED` / `REJECTED`
- 交付：本切片默认 `NOT_DEPLOYED`，没有自动发布

范围内测试通过不会把验收改成已通过。

来源只能是 `DECLARED`（接口声明）、`IMPORTED`（导入）或 `EXAMPLE`（示例）。`OBSERVED` 留给未来服务端采集，客户端不能填写。

## 持久化方式

- 数据库：PostgreSQL，经 Prisma。模式追加在 `prisma/schema.prisma`，增量 SQL 在 `prisma/sql/dev-cycle-storage.sql`。
- **不要**对真实业务库、candidate 库或正在运行的预览库执行该 SQL / `prisma migrate deploy` / `prisma db push`。
- 事件按工作空间加幂等键去重，序号在事务中递增。相同键且相同内容视为重放；相同键不同内容返回 409。
- 日志只记录工作空间、轮次、对象 ID、类型和来源，不记录摘要、URI、命令或密钥。事件会拒绝 `stdout`、`password`、`token` 等字段，并对摘要做脱敏。

## 接口（需登录，且只能操作当前工作空间）

基础路径：`/api/dev-cycles`

- `GET /api/dev-cycles`：列出本工作空间轮次
- `POST /api/dev-cycles`：创建轮次
- `GET /api/dev-cycles/:id`：读取一轮的事件、代码引用、验证、产物和验收
- `POST /api/dev-cycles/:id/events`：追加事件，可用 `idempotencyKey`
- `POST /api/dev-cycles/:id/code-refs`：登记 Git 提交、脏工作区或快照引用
- `POST /api/dev-cycles/:id/verifications`：登记验证结果
- `POST /api/dev-cycles/:id/artifacts`：登记产物引用
- `POST /api/dev-cycles/:id/acceptance`：提交人工验收；不能在请求体里指定验收人

创建示例：

```json
{
  "title": "侧栏返回时保留筛选",
  "requirementGoal": "进入文档后返回上一层，并保留筛选和展开状态",
  "requirementSourceKind": "USER_REQUEST",
  "productionProjectId": "可选的同空间生产项目ID"
}
```

Git 提交引用必须是 40 或 64 位十六进制对象名。未提交改动使用 `kind: "GIT_WORKTREE"` 并显式提供 `dirty`。

## 示例导入（默认隔离）

`scripts/dev-cycle-example.mjs` 只用于在隔离库里演示数据如何串联，写入的 `sourceKind` 全是 `EXAMPLE`。请通过下面的脚本启动临时数据库后再运行，不要对真实库执行：

```bash
./scripts/run-dev-cycle-isolated-db.sh --example
```

该脚本会在仓库 `.tmp/dev-cycle-iso-pg` 创建一次性 Postgres（默认端口 55511），检查连接地址后再 `prisma db push` 到隔离库，然后跑持久化测试和可选示例。结束时关闭临时进程。不读取项目 `.env`。

## 明确未实现

- 全套 UI、后台常驻采集、自动读取/写入 Git、版本恢复或业务数据回滚
- 把 Codex 私人会话导入为业务记录
- 对真实数据库的迁移部署，以及运行中服务的切换或重启

## 显式导入本地历史（不是自动采集）

如需把本仓库已落盘的真实提交与验证文档写入隔离库再读回，可运行：

```sh
./scripts/run-dev-cycle-import-local-history.sh
```

它会启动隔离临时 Postgres，按契约以 `IMPORTED` 来源导入最近若干轮（例如 `3cc7d27`、`b57d2da`、`edeeaf7`），断开后重新连接读回，并写出 JSON。默认导出到 `.tmp/dev-cycle-real-export/`（不入库）。这是人工触发的一次性导入，不是后台实时采集，也不会写入真实业务库。导入身份只是隔离库中的操作者，不会生成人工验收。

