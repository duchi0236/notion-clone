# ClawNote 移动端技术方案调研

日期：2026-10-31（Asia/Shanghai）  
性质：调研建议，未进入开发或发布；不替代已确认 PRD。  
用户已确认的主场景：**随身阅读、查找资料、继续写作**。

产品依据：[移动端产品调研与方案](./MOBILE_PRODUCT_RESEARCH.md)。本文件说明对应的工程选择和验证边界。

## 1. 建议与决策条件

建议采用 **Expo + React Native 的原生导航和列表，配合共享 Tiptap WebView 编辑内核**。阅读和写作共享文档语义，移动端独立处理导航、键盘工具条、附件与系统入口。

`mobile/` 是工程主线候选，根启动命令已指向该目录；`apps/mobile/` 保留了另一套实现与待确认产品方案。不因 SDK 较新或页面较多就确定主线。完成依赖核对后，用最小验证样机检查以下三项，再决定是否沿用 `mobile/`：

1. **运行与阅读**：iOS、Android 开发构建可启动；文档列表、搜索结果跳转、含复杂块的文档阅读可用，键盘与返回行为正常。
2. **真实用户会话**：在关闭本地匿名模式的环境，用选定会话方案完成登录 → 业务 API → 重启恢复 → 退出的最小闭环，证明普通用户身份能够贯通业务层。
3. **写作可行性**：用候选共享内核完成一份代表性复杂文档的 Web → 手机 → Web 往返，检查结构及未知块保留；以持久草稿的进程结束后恢复概念验证，判断选型是否可行。

三项是选型门槛，均尚未执行；完整文档样本集、会话边界和故障矩阵属于 T2 发版验收，不要求在选主线前完成全部产品能力。验证通过前保留两套资产，不删除目录、不机械合并依赖，不将候选工程称为已验收版本。

## 2. 现状与源码证据

| 范围 | 本轮观察 | 对方案的影响 |
| --- | --- | --- |
| `mobile/` | Expo 56 / React Native，React Navigation；首页、文档、任务、日历、更多等原生屏幕 | 有可延续的移动 UI，但页面存在不代表流程通过 |
| `apps/mobile/` | Expo 52 / Expo Router / TypeScript；SecureStore 有调用；SQLite、通知只见依赖声明 | 可复用部分实现思路，不能据依赖表宣称离线和通知已完成 |
| Web / Desktop | Next.js + Tiptap；Electron 主要加载 Web 产品 | 后端、正文语义可共享；桌面导航不直接照搬手机 |
| Swift / Capacitor | 本次文件清单未见 `.swift`、`.xcodeproj` 或 Capacitor 工程配置 | 未发现另一条可直接延续的原生主线 |
| PWA | 已注册 Service Worker，但只缓存公开静态资源 | 不具备据此宣称私有文档可离线的证据 |

证据：[根启动命令:17](../package.json#L17)、[mobile 依赖:5](../mobile/package.json#L5)、[mobile 导航:59](../mobile/App.js#L59)、[apps/mobile 依赖:13](../apps/mobile/package.json#L13)、[旧方案确认状态:3](../apps/mobile/PRD.md#L3)、[Electron:1](../desktop/main.cjs#L1)、[PWA 缓存:1](../public/sw.js#L1)。

`mobile/` 的 Expo 主版本与相册、文件、文档选择器等模块版本需要统一核对。下一阶段应执行 Expo doctor / 依赖兼容检查，再验证开发构建；本轮未执行，不预设升级版本值。[目录规范:1](../mobile/AGENTS.md#L1)要求开发前查阅 Expo 56 对应文档。

## 3. 四条路线比较

| 路线 | 可复用与适用点 | 主要新增工作 | 本项目建议 |
| --- | --- | --- | --- |
| 响应式 Web / PWA | 复用现有 Web 与编辑器，便于链接打开和临时阅读 | 小屏导航、键盘、私有内容缓存与离线写入 | 保留为补充入口；当前安装能力不等于离线能力 |
| Capacitor + Web | 复用 Web UI，通过插件接设备能力 | 小屏重构、原生桥接、登录和离线；现有 RN 页面需要迁移 | 只有明确选择 Web 优先策略时再考虑 |
| Expo RN + WebView 编辑器 | 延续移动列表和导航；共享 Tiptap 正文规则，覆盖 iOS / Android | 编辑桥接、依赖核对、会话、草稿同步和真机键盘体验 | **推荐；`mobile/` 是否作为工程主线取决于三项验证** |
| Swift / Kotlin 双端原生 | 平台细节控制充分 | 两套客户端、编辑器与发布维护；当前无对应工程资产 | 现阶段投入较大，无必要先重建 |

以上为结合现有代码的工程判断，不是性能测试结果。Capacitor 的跨端与插件能力见[官方介绍](https://capacitorjs.com/docs)。Tiptap 官方介绍了 WebView + JSON bridge 的移动模式，并明确其参考实现属于实验示例，需要应用自行维护：[Tiptap mobile apps](https://tiptap.dev/docs/guides/mobile-apps)。

## 4. 鉴权：先确定一种用户会话契约

### 4.1 当前行为

移动 API 把设置中的 Token 放入 `Authorization: Bearer`；服务端普通业务 API 经 NextAuth 检查，业务层 `getSessionUser()` 读取 NextAuth session。[移动请求头:8](../mobile/src/api/client.js#L8)、[中间件:59](../src/middleware.ts#L59)、[业务用户解析:40](../src/lib/permissions.ts#L40)。

需要准确区分 Token：当前安装的 NextAuth `getToken()` 可尝试读取其自身格式的 Bearer JWT，**不能概括为所有 Bearer 均不受支持**。但数据库中按 hash、scope、委托用户验证的 Agent Token 属于另一套凭据，不能充当移动用户登录会话。[Agent 验证:52](../src/lib/agent-auth.ts#L52)。即使中间件接受某种 JWT，也仍需验证业务层是否能解析出同一用户，不能只测第一层通过。

`mobile/` 还有 CSRF + NextAuth credentials callback 登录代码；目前根据重定向 URL 判断结果，并将账号展示信息存本地，未见成功后读回 session 的确认步骤。[登录实现:21](../mobile/src/screens/AccountScreen.js#L21)、[账号持久化:50](../mobile/src/screens/AccountScreen.js#L50)。

### 4.2 两种候选，选定一种后验证

| 候选 | 适用条件 | 必须补齐或验证 |
| --- | --- | --- |
| A. 沿用 NextAuth 用户 cookie 会话 | 希望减少服务端改造，系统 cookie 行为能稳定满足双端 | CSRF / callback 返回解析、读回 session、cookie 持久化与退出清理、重启/过期、业务 API 同一身份；独立 WebView 的 cookie 共享不能假定自动成立 |
| B. 专用移动用户会话 | 需要明确的设备会话、续期与撤销机制 | 服务端统一校验和用户解析、短期访问凭据/续期/撤销、权限与工作区隔离、移动安全存储；可评估现有 OIDC/PKCE 资产，但不能直接称已接通 |

本轮不预先断言 B 必然需要重建，也不将“手填 Agent Token”作为 A 或 B 的替代。现有 OIDC 授权码、PKCE 检查属于可复用源码资产，移动回调、公共客户端约束、续期和业务 API 接入仍待审查：[OIDC:33](../src/lib/oidc.ts#L33)、[兑换端点:18](../src/app/api/auth/oidc/token/route.ts#L18)。

正式登录界面围绕用户账号；服务器与连接密钥进入高级设置。敏感用户凭据使用安全存储；目前 `mobile/` 将 Token 与地址一同存 AsyncStorage，旧 `apps/mobile` 的 SecureStore 实现可作迁移参考。[现状:46](../mobile/src/config/ServerContext.js#L46)、[SecureStore 调用:1](../apps/mobile/src/lib/api.ts#L1)、[Expo 56 SecureStore](https://docs.expo.dev/versions/v56.0.0/sdk/securestore/)。

## 5. 无损正文：先定义权威，再接编辑器

### 5.1 真实缺口

- `mobile/` 对普通文档先去除 HTML 标签得到纯文本，保存时重新生成简单 HTML；`apps/mobile` 读取 `contentText` 再重建 HTML。不能保留复杂块结构。[读取:63](../mobile/src/screens/DocumentEditorScreen.js#L63)、[保存:83](../mobile/src/screens/DocumentEditorScreen.js#L83)、[另一实现:55](../apps/mobile/app/document/%5Bid%5D.tsx#L55)。
- 当前文档 PUT 可替换 HTML，却在缺少 JSON 时保留旧 `contentJson`，没有正文一致性校验；Web 主工作台保存也主要提交 HTML / 文本。不能认为 JSON 已成为唯一真源。[PUT:27](../src/app/api/documents/%5Bid%5D/route.ts#L27)、[Web 保存:160](../src/components/clawnote/pro/useWorkspaceState.ts#L160)。
- Web 主编辑器已有 Tiptap 自定义扩展和 JSON 输出回调，可以提取复用，但还不是独立移动编辑包。[扩展与接口:3](../src/components/editor/ClawTipTapEditor.tsx#L3)、[JSON 输出:353](../src/components/editor/ClawTipTapEditor.tsx#L353)。

### 5.2 建议的内容契约（未实现）

1. **按文档种类定权威格式**：普通块文档逐步采用带 schema 版本的 JSON 为权威，HTML / 纯文本由同一版本规则生成；整页 HTML 文档以完整 HTML 为权威，不强转成块 JSON。
2. **先迁移校验，后切换权威**：当前历史文档可能只有 HTML，也可能 JSON 与 HTML 不一致。保留原始内容，比较与确认后迁移；发生差异时禁止客户端静默选一份覆盖。
3. **未知块原样保留**：不支持的节点、属性及嵌入资源不经过纯文本中转；只读展示或保留占位。编辑相邻段落后仍须保留未知块。移动暂不能编辑的内容可在 Web 继续。
4. **正文与元数据分开更新**：收藏、标题、标签等操作只提交变化字段，不附带由纯文本重建的正文；正文保存经统一服务校验派生格式。
5. **共享内核，独立移动外观**：提取 schema、扩展和转换规则；WebView 仅承载可信编辑包，原生提供工具条/附件，桥接使用版本、消息 ID、确认与超时。复杂 HTML 预览与带权限的编辑桥接隔离。

当前整页 HTML WebView 开启脚本与广泛来源，尚不能据 README 的“沙箱”用词视为已验证隔离；需另测链接跳转、外部资源与权限边界。[当前 WebView:238](../mobile/src/screens/DocumentEditorScreen.js#L238)。

## 6. 持久草稿、冲突与 API 缺口

| 问题 | 当前源码 | 建议补齐，均未实现验收 |
| --- | --- | --- |
| 输入尚未提交就退出 | 1.5 秒计时保存；卸载清计时器，未见本地持久草稿 | 先存本机草稿，再排同步；退出、切后台和进程结束不依赖最后一次网络请求 |
| 网络失败与重复创建 | fetch 无持久队列；收集箱请求前清空输入 | 持久队列、错误恢复、幂等创建和附件重试；区分本机保存与服务端确认 |
| 两端同时改正文 | 文档 PUT 未见基线比较或冲突响应 | 建议提交最新完整 GET 所得 `expectedUpdatedAt`，服务端原子比较，冲突保留草稿供比较；**该契约在当前文档 PUT 尚未实现**，不套用行记录版本字段 |
| 多种正文不一致 | HTML / JSON 可独立保留 | 服务端校验内容版本及派生格式；历史不一致数据先保护再迁移 |
| “全库搜索”范围 | 当前返回文档、记忆、收集箱；未返回清单/日程 | 主场景先保证查找和打开文档；若扩展清单/日程，需补服务端查询、结果类型与跳转契约 |
| 搜索命中定位 | 当前返回整份 `item`，未见稳定命中块锚点及其对应内容版本；移动按文档 ID 打开全文 | 命中定位须另补稳定块锚点、命中摘要与内容版本契约；正文改变或锚点失效时回退全文并保留关键词，不能误跳位置；均待实现 |
| 移动 AI 长任务 | 使用已标记 deprecated 的 `/api/ai/chat`；页面状态主要在内存 | T3 先做当前文档摘要/提问与预览插入；持久对话、AgentJob、审批和通知归 T4 独立候选，服务端已有对应资产但移动流程待接入 |

证据：[保存/卸载:109](../mobile/src/screens/DocumentEditorScreen.js#L109)、[请求封装:6](../mobile/src/api/client.js#L6)、[收集箱:26](../mobile/src/screens/InboxScreen.js#L26)、[文档更新:23](../src/app/api/documents/%5Bid%5D/route.ts#L23)、[搜索范围:10](../src/app/api/search/route.ts#L10)、[移动搜索已可打开文档:45](../mobile/src/screens/SearchScreen.js#L45)、[AI 兼容说明:6](../src/app/api/ai/chat/route.ts#L6)、[新任务创建:15](../src/app/api/ai/conversations/%5Bid%5D/messages/route.ts#L15)、[Web 任务事件:123](../src/components/clawnote/agent/AgentChat.tsx#L123)。

本地内容可评估 SQLite 存正文草稿与同步队列，安全存储只存凭据；安装 SQLite 不会自动获得同步能力。[Expo 56 SQLite](https://docs.expo.dev/versions/v56.0.0/sdk/sqlite/)。首期范围宜为最近阅读缓存、离线采集与当前编辑草稿，不提前承诺全部工作区完全离线。

## 7. 分阶段验收

以下全部为**下一阶段验证计划**。本轮没有执行测试，不标记通过，不给未经估算的交付日期。

| 阶段 | 交付边界 | 验收证据 |
| --- | --- | --- |
| T0 候选主线验证 | 依赖一致性检查、开发构建和最小验证样机；检查第 1 节三条选型门槛 | 两个平台运行记录；真实用户会话闭环；一份代表性复杂文档经候选共享内核往返；持久草稿进程恢复概念验证；据结果选定主线，不作为发版验收 |
| T1 可信阅读与查找 | 文档列表、全文阅读、搜索打开对应文档、最近访问缓存；命中定位依赖第 6 节新增契约 | 含表格/图片/折叠/绘图/未知块的样本；空/加载/权限/失败状态；断网时明确缓存范围；先验证可打开全文，补齐契约后再验证命中定位、版本变化与锚点失效回退 |
| T2 可靠继续写作 | 共享编辑内核、持久草稿、同步状态、基线冲突保护；完成发版验收 | 完整文档样本集与未知块保真；中文输入法、选区/粘贴、图片；输入后立即返回/切后台/杀进程；断网重试、两端并改等完整故障矩阵；会话过期、撤销与跨账号隔离 |
| T3 随身辅助 | 采集与附件、模板、轻量清单/日程、当前文档摘要/提问；摘要先预览再由用户插入 | 重复提交不重复建档；附件失败可恢复；AI 来源可查、结果过期可识别，未经用户插入不改变正文；AI 不可用仍可人工阅读和写作 |
| T4 系统入口与 Agent（独立候选） | 与产品 S4 对齐，另行立项评估系统入口、Agent 审批、任务恢复与通知 | 离开后可追踪真实任务；通知可返回真实对象；审批具备差异预览，重复或过期审核不会错误执行；不计入 T3 文档 AI |

“本机已保存 / 待同步 / 已同步 / 同步失败 / 冲突”应分别呈现。只有服务端确认才能显示已同步。正式验收必须覆盖关闭匿名本地模式的环境，以及 iOS / Android 真机或可复现的开发构建；Expo Go 可用于早期检查，不能代替最终构建证据。[Expo 开发构建说明](https://docs.expo.dev/develop/development-builds/introduction/)。

## 8. 复用范围与待决项

可共享：API 类型与错误模型、正文 schema/迁移/转换、编辑扩展、业务权限、任务状态和时间处理。移动独立：导航、阅读布局、键盘工具条、相册/文件/分享/通知和安全存储。身份签发密钥与服务端认证依赖留在服务端。

进入实现前还需确定：工程主线、用户会话选择、普通文档内容权威及迁移规则、未知块只读边界、首期缓存范围。现有 [移动 PRD](../apps/mobile/PRD.md) 仍是待确认方案；本调研提出的改动不自动纳入其基线。

## 9. 官方资料

- [Expo 56 SDK 总览](https://docs.expo.dev/versions/v56.0.0/)：后续实现按项目精确版本查阅模块 API。
- [Expo 56 SecureStore](https://docs.expo.dev/versions/v56.0.0/sdk/securestore/) 与 [SQLite](https://docs.expo.dev/versions/v56.0.0/sdk/sqlite/)：分别支持安全键值存储与本地数据库，均不替代用户会话/同步协议。
- [Expo 开发构建](https://docs.expo.dev/develop/development-builds/introduction/)：支持验证项目自己的原生依赖和配置。
- [Tiptap mobile apps](https://tiptap.dev/docs/guides/mobile-apps)：WebView 与消息桥接模式；官方实验参考方案，应用需自行维护。
- [Capacitor 官方文档](https://capacitorjs.com/docs)：Web 原生容器及插件路线的能力依据。

本轮结论来自本地工作区静态审计与上述官方资料，不能据此声称生产部署、接口联调、无损往返或商店发布已经通过。
