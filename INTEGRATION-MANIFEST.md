# 统一开发分支整合清单

分支：`dev/clawnote-unified-20261116`  
目录：`/Users/duchi/Desktop/code/clawnote-unified-20261116`  
起点：检查点整合线 `3cc7d27`（父提交 `55950e2`）  
整理时间：2026-11-16（北京时间，Asia/Shanghai）

这次不是重写一套产品，而是把各条线上已经完成、并且可以在隔离环境里验证的成果，收敛到一条本地开发分支。原来的主仓库 dirty 树、正在跑的 candidate（32182）和 Astryx（4188）都没有改动，也没有切换、重启、推送或改真实业务库。

## 来源复查（2026-11-16 09:02 起）

| 来源 | 当时状态 | 处理 |
|---|---|---|
| 检查点整合线 `/Users/duchi/Desktop/code/clawnote-fix-checkpoint-20261116` @ `3cc7d27` | 干净 | 作为本分支起点，已含 55950e2 产品功能、认证隔离、DeepSeek 草稿工具、协作只读降级、Next 14.2.35 |
| 第一批隔离线 @ `2460258` | 干净 | 已由 3cc7d27 适配过，不再重复整树合并 |
| 10 月检查点 @ `0c16a2c` | 干净 | 已是 55950e2 的父提交，不重复合 |
| 11 月检查点 @ `55950e2` | 干净 | 已在起点中 |
| 主仓库 dirty `/Users/duchi/Desktop/code/notion-clone` @ `f17eda7` | 仍为未提交认证 / DeepSeek / 文档与研究资料；条目变多是因为列出了未跟踪目录里的单个文件 | 认证与 DeepSeek 已在 3cc7d27；没有发现需要再覆盖进去的新完成功能 |
| candidate（无 Git，32182 仍在跑） | 源码仍止于 2026-11-12 12:54；与 55950e2 相比，产品源码几乎相同 | 未把测试页 `document-audit`、`loading-audit` 和 `diagnostic-evidence` 合进产品（标注为测试工具，且写文件路径绑在 candidate 目录） |
| 微信 `ebc3a9a` | `/tmp` worktree 仍在，干净 | 已适配合入扫码/回调/绑定代码；未配置时隐藏入口并返回 503；保留邮箱登录和会话隔离。不宣称真实扫码已验收 |
| 设计令牌 `383652e`（2026-07-22） | 干净 | 未盲覆盖现行 `docs/design/ui-tokens.css` 与主界面。详见下文「被替代」 |
| Astryx 运行目录与隔离拆包 `20e5248` | 运行目录证据止于 00:38；源码与 20e5248 只差 `vite.config.ts`（拆包） | 以 20e5248 为基准，并补入运行目录里的 consistency 证据，放入 `apps/astryx/`，独立安装和构建，不替换 32182 前端 |
| DSH 插件 0.1.2 | 源码止于 2026-11-11 | 放入 `plugins/dsh-clawnote/`，安装包放在 `releases/`，保持外部插件边界 |
| 移动端工程与研究文档 | 已在 3cc7d27 | 保留工程，不声称真机验收完成 |

## 实际合入

- 产品主干：3cc7d27 上的检查点功能（保存重试、素材画廊、生产记录、日历）、认证隔离、DeepSeek 草稿白名单、协作失败只读、Next 14.2.35、隔离测试与 CI 说明。
- 微信网站登录代码：`src/lib/wechat-web.ts`、`wechat-login-client.ts`、路由增强、票据原子更新、账户绑定。登录页仍以邮箱为主；仅当开放平台已配置，或显式设置 `CLAWNOTE_WECHAT_MOCK=1` / `CLAWNOTE_AUTH_DEV_MOCKS=1` 时才显示微信入口。
- nginx 示例：回调路径不把 code/state 写入完整 access log，并允许上游覆盖 Referrer-Policy。
- Astryx 预览前端：独立子工程 `apps/astryx`（含拆包配置与 consistency 证据）。
- DSH 插件：独立子工程 `plugins/dsh-clawnote`。

## 2026-11-16 后续提交：开发轮次结构化存储

在本统一分支上追加了开发轮次数据契约、Prisma 表、经鉴权的读写接口，以及隔离库测试。详见 `docs/DEV-CYCLE-STORAGE.md`。这是新代码与隔离验证，不是实时采集，也尚未对真实业务库迁移或切换运行中的服务。

另有 `scripts/run-dev-cycle-import-local-history.sh`，用于把已落盘的真实提交与验证文档以 IMPORTED 来源写入隔离库并读回导出。这是显式人工导入，不是自动采集，也不会写入真实业务库。



- Astryx 继续单独 `npm install` / `npm run dev` / `npm run build`，默认仍代理到原 API，不并进 Next 应用。
- DSH 继续作为外部插件走 Agent API，不把插件源码折进主界面。
- 移动端两套工程只作为子目录保留。
- 协作失败策略维持 3cc7d27 / candidate 的只读，没有改回第一批的本地继续编辑。

## 被替代或没有整树覆盖

- 7 月 `refactor/design-tokens`（`383652e`）整树 CSS：与当前主线、后续 UI 规范、Astryx 令牌相比是更早的实现。相对 3cc7d27 几乎没有独有源文件，差异都在已被后续规范取代的样式里，因此不覆盖。说明见 `DESIGN-TOKENS-REVIEW.md`。
- 微信分支的旧登录页（手机号主入口、自动开发模拟）和旧账户页（未完成的设置壳）：不采用。只移植扫码/绑定能力。
- 微信分支里放宽密码注册校验、取消登录限流、取消 tokenVersion 重校验、以及 `LOCAL_MODE` 在非 production 自动开启的改法：不采用，以免削弱已验证的认证隔离。
- candidate 里的审计测试页：不作为产品功能合入。
- `0c16a2c`：祖先关系已包含，不重复合。

## 待完成 / 未验收（不能标完成）

- 真实微信扫码：缺开放平台非个人主体资质和已配置的生产回调，本分支只集成了代码路径。
- 真模型调用、付费密钥、embedding。
- 协作双客户端现场验收。
- 移动端真机签名包与登录/写入验收。
- 浏览器对统一分支新端口的预览验收（本轮未启动预览服务）。
- 对真实业务库的集成测试（未跑 `test:auth:integration` / `test:agent:smoke`）。
- 推送、部署、HTTPS、对象存储、正式 `prisma migrate deploy`。`prisma/sql/dev-cycle-storage.sql` 只作为可审查的增量脚本，本轮未对真实库执行。
- 开发轮次的全套 UI、后台常驻自动采集、自动 Git 写入/恢复、业务数据回滚，以及把 Codex 私人会话导入为业务记录。

- 字段筛选排序等功能缺口，没有为了「全部完成」去补实现。
- 是否把本分支同步到 candidate 或替换 32182 / 4188：仍需你决定。

## 明确未改动的目录

- `/Users/duchi/Desktop/code/notion-clone`（主仓库 dirty 树）
- `/Users/duchi/Documents/Codex/2026-10-26/task/clawnote-candidate`（32182）
- `/Users/duchi/Desktop/application/clawnote-astryx`（4188）
- 既有检查点与隔离 worktree 的已有提交


## 本轮隔离验证（未启动新预览，未改业务库）

- `npm run test:auth`：42 通过 / 0 失败
- `npm run test:unit`：19 通过 / 0 失败
- `npm run test:wechat`：4 通过 / 0 失败
- `npm run test:agent`：11 通过 / 0 失败
- `npx tsc --noEmit --incremental false`：通过（根配置已排除 Astryx / DSH，它们各自检查）
- `CLAWNOTE_DIST_DIR=.next-unified npx next build`：通过（Next 14.2.35，静态页 78）
- `apps/astryx`：`npm run typecheck` 与 `npm run build` 通过；主包约 1,370.04 kB
- `plugins/dsh-clawnote`：`node --test tests/client.test.mjs tests/plugin.test.mjs` 12 通过 / 0 失败
- 未跑 `test:auth:integration`、`test:agent:smoke`、浏览器预览或付费模型调用

### 开发轮次存储（2026-11-16 10:20 左右，隔离验证）

- `npm run test:dev-cycle` / 契约测试：6 通过 / 0 失败
- `./scripts/run-dev-cycle-isolated-db.sh --example`：隔离 Postgres（127.0.0.1:55511 / clawnote_dev_cycle_iso）上 3 项持久化测试通过（重启再读、跨工作空间拒绝、幂等与防伪）；示例导入仅写入 EXAMPLE 数据，随后关闭临时数据库
- `npm run test:auth`：42 通过 / 0 失败（使用本机 x64 Node 22，因仓库现有 esbuild 为 darwin-x64）
- `npm run test:unit`：25 通过 / 0 失败（含新增 6 项契约测试；隔离库测试不在此命令内）
- `npm run test:wechat`：4 通过 / 0 失败
- `npm run test:agent`：11 通过 / 0 失败
- `npx tsc --noEmit --incremental false`：通过
- `CLAWNOTE_DIST_DIR=.next-unified-devcycle npx next build`：通过（Next 14.2.35，静态页 79）
- 未对真实业务库执行迁移或写入，未启动或切换 32182 / 4188，未推送
