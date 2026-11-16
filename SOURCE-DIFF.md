# 来源与差异清单

截止日期：2026-11-16（Asia/Shanghai）。本清单描述本隔离整合线，不代表已应用到运行副本。

## 基线与覆盖范围

| 来源 | 路径 / 引用 | 本线如何处理 |
|---|---|---|
| 产品基线 | `/Users/duchi/Documents/Codex/2026-10-26/task/clawnote-checkpoint-20261112` @ 55950e2 | 完整保留素材库、保存队列、画廊、生产记录、日历与检查点文档 |
| 第一批隔离修复 | `/Users/duchi/Desktop/code/clawnote-fix-20261116` @ 2460258 | 只合入相对 f17eda7 且检查点未改的认证 / DeepSeek / CI / 文档 / 测试，以及下方已审阅的 12 个重叠文件 |
| 主仓库 dirty 树 | `/Users/duchi/Desktop/code/notion-clone` @ f17eda7 + 59 项未提交 | 未改动。当时未提交内容已经由 2460258 间接纳入，未回写该工作树 |
| 运行副本 | `clawnote-candidate` :32182、Astryx :4188 | 未改动、未重启 |
| 微信登录 | `ebc3a9a` 与 `/private/tmp` worktree | 未合并、未触碰 |
| design-tokens | 383652e | 未合并 |
| 检查点 0c16a2c | 更早检查点 | 未单独合并；55950e2 已包含其产品演进 |

相对 f17eda7：第一批改动 81 个路径，检查点改动 85 个路径，重叠 12 个。

## 重叠文件处理

| 文件 | 处理 | 说明 |
|---|---|---|
| `.gitignore` | 双方保留 | 检查点 `.next-*/` + 第一批 `fix-evidence/` |
| `package.json` | 自动合并 | 保留检查点 markdown-it / entities；加入 test 脚本与 worker env 加载 |
| `tsconfig.json` | 自动合并 | 保留检查点 include/exclude，加入 `allowImportingTsExtensions` |
| `src/app/layout.tsx` | 自动合并 | 保留检查点素材 / 文档样式，加入 `SessionProvider localMode` |
| `src/lib/clawnote-store.ts` | 自动合并 | 保留检查点文档锁，改为 `getSessionUser`，无会话且非本地模式不回退共享空间 |
| `src/styles/clawnote-product.css` | 自动合并 | 保留检查点样式并加入文档详情面板样式（面板入口仍以检查点工具栏为准，未另做完整详情模块） |
| `src/components/clawnote/pro/api.ts` | 手工合并 | 保留检查点 `apiResult`（保存重试需要结构化错误），并在 401 时跳转登录 |
| `src/components/clawnote/pro/ClawNotePro.tsx` | 手工合并 | 保留检查点 URL / `navigationKey(userId, workspaceId)` 导航；账号入口改为显示会话名，不再使用已被检查点取代的 `recent-docs` 键 |
| `src/components/clawnote/pro/DocumentPanel.tsx` | 保留检查点 | 保留溢出菜单、创建/最后编辑时间、保存失败重试。未把第一批「文档详情」Inspector 整段加回来（检查点元数据行已覆盖同等信息） |
| `src/components/clawnote/pro/useWorkspaceState.ts` | 保留检查点并抽出纯函数 | 保留保存队列、工作区切换、正文按需加载。仅把保存判定抽到 `document-save-policy.ts`，行为保持一致 |
| `src/components/editor/ClawTipTapEditor.tsx` | 手工合并 | 保留检查点子页面对话框、画廊回调与失败只读；合入第一批「先取票据再连接、绝不无鉴权连房」 |
| `src/middleware.ts` | 手工合并 | 采用第一批「仅 CLAWNOTE_LOCAL_MODE=1 才匿名」与更广 matcher、无缓存头、`callbackUrl`；保留检查点 USER_PREVIEW 对诊断页的 404。诊断路径加入私有路由表 |

## 待决定的产品方向

协作票据失败后的编辑策略存在实质分歧，本线没有用其中一边覆盖另一边的产品含义：

- 检查点 55950e2：提示「多人协作未连接，当前为已保存内容的只读副本」，并 `setEditable(false)`。
- 第一批 2460258：提示「已改为本地编辑」，文档仍可改、只是不同步。

两边都不再回退到无鉴权 WebSocket。本整合线默认实现检查点只读策略，因为产品基线是 55950e2。若要改回本地编辑，需要单独确认。

## 未纳入

字段编辑器、筛选排序等仍为功能缺口，本轮不实现。微信生产扫码、真实/付费 LLM、移动端真机、对象存储、正式 migrate、HTTPS、推送与替换运行服务均未做。
