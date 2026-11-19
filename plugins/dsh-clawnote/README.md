# dsh-clawnote

将开发和线上 **ClawNote** 接入 DeepSeek Harness。DSH 可以搜索工作区、读文档、查表格记录，并在配置了草稿权限的环境将生成内容保存为**待审阅的草稿**。

它不复制 ClawNote 的数据，也不绕过 ClawNote 的权限：所有调用都走 ClawNote 自己的 Agent API（`/api/agent/v1/*`），使用工作区里的 scoped Agent Token。

## 从安装包安装

准备 DeepSeek Harness 和 `dsh-clawnote-0.1.3.tgz`。完整线上工作台需要 DSH 桌面版，DSH Web 可以使用「快速搜索」和「生产工作流」。

如果已安装旧版，先在插件管理中卸载旧版。

1. 把 `.tgz` 保存到运行 DSH 的机器上，例如 `/Users/你的用户名/Downloads/dsh-clawnote-0.1.3.tgz`，保留压缩包原样。
2. 在 DSH 左侧栏打开「插件」，点「添加插件」右侧的下拉箭头，选择「安装第三方插件」。首次启动时，可以关闭 DeepSeek 登录提示，继续安装。
3. 在「包名或地址」填入安装包的绝对路径，点「安装」。出现「已安装」后点「立即启用」。
4. 安装后重启 DSH，从左侧栏点「ClawNote」进入工作台。

## 配置线上快速搜索

桌面工作台使用独立的 ClawNote 邮箱登录会话，按内嵌页面提示登录即可。插件内的「快速搜索」使用工作区的 Agent Token。

1. 登录 [ClawNote](https://clawnote.ink)，切换到要搜索的工作区，打开「设置 → API Token」。创建 Agent Token，搜索和打开文档分别需要 `knowledge:read` 和 `documents:read`。要让文档出现在搜索里，它还需要允许 Agent 读取。
2. 在运行 DSH 的系统账号下准备 Token 文件。macOS 和 Linux 可在终端执行：

   ```sh
   mkdir -p ~/.clawnote
   (umask 077; touch ~/.clawnote/agent-token-production)
   chmod 600 ~/.clawnote/agent-token-production
   ```

   用文本编辑器打开 `~/.clawnote/agent-token-production`，只粘贴 Token 本身并保存。创建页面只显示一次 Token，保存在 DSH 主机即可。
3. 在 ClawNote 插件面板选「线上环境」，进入「快速搜索」。可以先搜 `*` 查看最近内容，再搜索一篇允许 Agent 读取的笔记。
4. 点结果预览，再点「在 ClawNote 打开」。浏览器会在新标签页打开线上原文，页面使用你在 ClawNote 的邮箱登录会话。

面板提示 Token 未配置时，检查文件是否保存在 DSH 进程所属用户的家目录，再点面板右上角的刷新按钮。若需要自定义路径，可在启动 DSH 时设置 `CLAWNOTE_PRODUCTION_AGENT_TOKEN_FILE`。

## 生产工作流

1. 在 ClawNote 的「生产记录 → 运行中心」保存要执行的变更。变更记录原因、目标、验收标准和内容基线。
2. 打开 ClawNote 的「访问密钥」，在「授权用途」中选择「DSH 需求开发」及对应生产项目。将密钥保存在 DSH 主机，开发环境使用 `~/.clawnote/workflow-token`，线上环境使用 `~/.clawnote/workflow-token-production`。设置文件权限为 600。
3. 在 DSH 左栏进入「ClawNote → 生产工作流」，选择匹配的环境、项目和变更。选择「手动选样式」或「AI 自动选样式」，点击「启动需求开发」。
4. 通过「查看运行与确认规格」进入该轮 ClawNote 运行。资料来源、AI 思路说明、样式与动效规格、代码差异和测试验收回到原变更。两种模式均在规格确认后进入 Codex 开发。

面板使用项目限定的 `production:run` 权限。技能启动与状态读取通过 DSH 主机的同源代理完成，浏览器不接收密钥。开发与线上均可通过 `workflowTokenFile` / `productionWorkflowTokenFile` 或 `CLAWNOTE_WORKFLOW_TOKEN_FILE` / `CLAWNOTE_PRODUCTION_WORKFLOW_TOKEN_FILE` 设置独立文件路径。

## 工具

| 工具 | 权限 | 行为 |
|---|---|---|
| `clawnote_search` | `knowledge:read` | 搜索文档、任务、表格记录、日历事件；`query: "*"` 列出最近内容 |
| `clawnote_read_document` | `documents:read` | 读取单篇 AI 可读文档，最多展示 12000 字 |
| `clawnote_query_records` | `records:read` | 分页查询表格（Collection）记录 |
| `clawnote_create_draft` | `documents:draft` | 创建 `AI_DRAFT` 草稿，不直接改正式文档 |

Agent 工具可在授权环境建立草稿。生产工作流由面板单独授权，在已有变更下创建运行。

## 可视化面板

插件同时带一个浏览器侧客户端（`client/client.js`），装好后**刷新 DSH Web 页面**，左侧栏会出现 ClawNote 图标：

- 桌面版点左侧 ClawNote 会在插件内直接加载当前环境的完整工作台。
- 「快速搜索」显示连接状态、Token 是否就绪和健康检查延迟。
- 搜索框支持 `*`（最近内容）和关键词；可按文档 / 任务 / 记录 / 日历筛选。
- 结果卡片带类型色、标题、摘要、时间和可复制的 id；任务/记录摘要转成人类可读字段。
- 点开文档读正文；任务/记录用字段卡片展示；HTML 渲染文档会提示正文占位限制。
- 交互：骨架屏加载、空状态、错误重试、复制 id、`/` 聚焦搜索、`Esc` 返回/清空。
- 自适应深色主题、窄屏单列、`prefers-reduced-motion` 降级。
- 面板通过 DSH 的浏览器会话访问同源接口 `/clawnote/api/{status,search,document,workflows}`。ClawNote Agent Token 保存在 DSH 宿主进程侧。

客户端 bundle 是手写的 `window.__ModuleLoader__` 模块，不需要额外构建；修改 `client/client.js` 后刷新页面即可。`package.json` 的 `dsh.client` 声明让 DSH 把它作为 Web 客户端插件加载。

## 配置

面板右上角可选「开发环境」或「线上环境」。首次打开默认选择线上环境，之后会记住选择。切换会更新工作台地址并清空上一环境的搜索结果。

| 环境 | 默认地址 | 默认 Token 文件 |
| --- | --- | --- |
| 开发环境 | `http://127.0.0.1:32182` | `~/.clawnote/agent-token` |
| 线上环境 | `https://clawnote.ink` | `~/.clawnote/agent-token-production` |

开发环境兼容 `baseUrl`、`token`、`tokenFile` 与 `CLAWNOTE_BASE_URL`、`CLAWNOTE_AGENT_TOKEN`、`CLAWNOTE_AGENT_TOKEN_FILE`。线上环境分别使用 `productionBaseUrl`、`productionToken`、`productionTokenFile` 与 `CLAWNOTE_PRODUCTION_BASE_URL`、`CLAWNOTE_PRODUCTION_AGENT_TOKEN`、`CLAWNOTE_PRODUCTION_AGENT_TOKEN_FILE`。请求超时可用 `timeoutMs` 配置，默认 15000 毫秒。

在 profile 的 `cordis.patch.yml` 里覆盖（可选）：

```yaml
- id: clawnote
  name: dsh-clawnote
  config:
    baseUrl: "http://127.0.0.1:32182"
    tokenFile: "~/.clawnote/agent-token"
    productionBaseUrl: "https://clawnote.ink"
    productionTokenFile: "~/.clawnote/agent-token-production"
```

调用 ClawNote 工具时可显式指定 `environment: "production"` 或 `environment: "development"`。未指定时使用插件配置的 `defaultEnvironment`，默认为开发环境。读取搜索结果时沿用结果里的 `environment`。

不要把 token 直接写进 `package.json` 或提交到仓库；默认从 600 权限的 token 文件读取。

## 开发环境 Token

在对应环境的 ClawNote 打开「设置 → API Token」（`/tokens`）。搜索和阅读使用 `knowledge:read`、`documents:read`，查表使用 `records:read`。需要建草稿的环境再加 `documents:draft`。

只使用读和草稿权限，不要给 `resources:archive`、`documents:merge` 或任何 `*:write`。

把返回的 token（只显示一次）写入文件：

```sh
mkdir -p ~/.clawnote
printf '%s' 'cln_...' > ~/.clawnote/agent-token
chmod 600 ~/.clawnote/agent-token
```

本机 ClawNote 运行在 `CLAWNOTE_LOCAL_MODE=1` 时，也可以直接：

```sh
curl -s -X POST http://127.0.0.1:32182/api/tokens \
  -H 'content-type: application/json' \
  -d '{"name":"DSH ClawNote plugin","agentId":"dsh","scopes":["knowledge:read","documents:read","documents:draft","records:read"]}' \
  | python3 -c 'import json,sys,os; t=json.load(sys.stdin)["token"]; open(os.path.expanduser("~/.clawnote/agent-token"),"w").write(t); os.chmod(os.path.expanduser("~/.clawnote/agent-token"),0o600)'
```

## 验证

```sh
npm test                     # 插件和面板测试
node scripts/verify-live.mjs  # 对本机 ClawNote 做一次只读搜索
```

在 DSH 里直接说“搜索一下 ClawNote 最近的项目计划”即可触发 `clawnote_search`。

## 安全边界

- Token 只从文件/环境变量读取，插件不打印、不落日志；错误信息只带 HTTP 状态与 ClawNote 返回的 message。
- 只访问 `baseUrl` 指向的 ClawNote；没有任意 URL 抓取工具。
- 所有结果受 ClawNote 工作区与 `agentReadable` 过滤；插件不直连 ClawNote 数据库。
- 草稿需要用户在 ClawNote 的 AI 草稿页确认，符合“AI 不直接覆盖正式文档”的约束。

## 打开 ClawNote 页面

桌面版通过 DSH 的原生网页容器加载完整工作台，线上和开发环境使用各自的登录会话。已有浏览器登录不会自动带入 DSH。

网页端受 clawnote.ink 的嵌入策略限制，可以使用「快速搜索」或打开本机开发工作台。快速搜索的文档预览仍提供「在 ClawNote 打开」链接。

## HTML 文档完整渲染

Agent API 只给 `contentText`，所以以前 HTML 文档只显示「（HTML 页面）」。现在宿主会额外尝试 ClawNote 的普通文档接口 `/api/documents/:id`：

- 成功时把真实 `contentHtml` 一起返回，详情页用 **sandbox iframe** 渲染完整文档（脚本禁用，保留样式与图片），不再显示占位提示。
- 失败时（例如部署开启了会话鉴权、接口 401）自动回退到 Agent 文本，不影响原有阅读。
- 这个回退只在 ClawNote 本地模式或同机可访问时生效；不会把 ClawNote 的登录态或 Token 暴露给浏览器。

## 已知限制

- 可视化面板只读：搜索、筛选、看详情；创建草稿仍由对话里的 `clawnote_create_draft` 工具完成。
- 面板依赖 DSH Web 的同源代理；headless/CLI 形态只有工具，没有页面。

- ClawNote 的 Agent 文档接口只返回 `contentText`；以 HTML 渲染保存的文档会显示占位符「（HTML 页面）」，正文无法通过该接口读取。纯文本/Markdown 文档不受影响。
- 不提供任务/表格/日历写入、审批、撤回；这些需要 OpenClaw 插件或 ClawNote 后续扩展 Agent API。
- 非流式：一次工具调用对应一次 HTTP 请求。
