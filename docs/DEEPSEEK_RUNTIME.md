# DeepSeek 内建运行时

ClawNote 现在可以直接用工作区里配置的 DeepSeek（或其他 OpenAI 兼容）模型执行 Agent 任务，不再依赖 OpenClaw Gateway。本机个人使用默认走这条路径；OpenClaw 仍是可选的执行器。

## 运行方式选择

`src/lib/ai/provider-config.ts` 的 `resolveAgentRuntime(workspaceId)` 决定一次 AgentJob 由谁执行：

| AiConfig.provider | 条件 | 执行器 |
|---|---|---|
| `deepseek` | 任意 | 内建运行时（缺少 Key 时任务失败并给出明确提示） |
| `openai` / `custom` | 已保存 Key 或设置了 `OPENAI_API_KEY` | 内建运行时 |
| `openai` / `custom` | 没有 Key | 保持原 OpenClaw 路径 |
| `claude` / `none` | — | 保持原 OpenClaw 路径 |

两种执行器共用同一套 `AgentJob` / `AgentStep` / `ChangeSet` / `ApprovalRequest` 和消息落库逻辑，区别只在模型与工具由谁执行。

## 配置

1. 打开「设置 → 模型与媒体」。
2. 供应商选 **DeepSeek（ClawNote 内建运行）**，Base URL 默认 `https://api.deepseek.com`。
3. 模型选 `deepseek-chat`（工具调用）；`deepseek-reasoner` 的 `reasoning_content` 与工具调用兼容性以官方 API 为准。
4. 填入 API Key 并保存。Key 会以 AES-256-GCM 密文写入 `AiConfig.apiKey`。
5. 在 AI 对话或 AgentJob 里发起任务，无需启动 OpenClaw Gateway。

同一个工作区模型也会被文档摘要、标签提取、任务抽取复用；未配置时自动回退到部署级环境变量或规则助手。

也可以完全用环境变量（适合 worker/headless）：

```env
DEEPSEEK_API_KEY=sk-...
DEEPSEEK_MODEL=deepseek-chat        # 可选
DEEPSEEK_BASE_URL=https://api.deepseek.com  # 可选
```

环境变量只在数据库里没有 Key 时兜底，不会覆盖界面里保存的值。

## 执行流程

```text
AgentJob(PLANNING)
  -> resolveAgentRuntime -> builtin
  -> DeepSeek /chat/completions（带 tools）
  -> 工具调用：search_workspace / read_document / create_document_draft
  -> AgentStep 1..99999 记录每一轮规划与每次工具调用
  -> 草稿走 createDocumentDraft：ChangeSet + CommandExecution + OutboxEvent
  -> 有 ChangeSet 时 Job 进入 WAITING_REVIEW（与 OpenClaw 写路径一致）
  -> 100000+ 的运行时步骤记录结束状态
```

核心文件：

- `src/lib/ai/openai-compatible.ts`：请求、工具调用解析、超时与错误映射。
- `src/lib/ai/provider-config.ts`：工作区配置解析、运行方式选择、Key 解密。
- `src/lib/agent/loop.ts`：与数据库无关的工具调用循环（可单测）。
- `src/lib/agent/tools.ts`：三个工具的实现与权限边界。
- `src/lib/agent/builtin-runtime.ts`：循环 + AgentStep 审计 + 结果汇总。
- `src/lib/openclaw/execute-job.ts`：执行器选路，两套运行时共用状态机。

## 工具与权限

| 工具 | 风险 | 行为 |
|---|---|---|
| `search_workspace` | 读 | 搜索 AI 可读文档、任务、记录、日历事件 |
| `read_document` | 读 | 读取单篇 AI 可读文档，最多 12000 字 |
| `create_document_draft` | 写草稿 | 只创建 `AI_DRAFT`，不触碰正式文档 |

- 工具只访问当前 `workspaceId`；草稿写入还会经过工作区成员校验与 `documents:draft` scope 校验。
- 没有删除、归档、改权限工具；正式文档只能由用户在接受草稿后生成。
- 每次工具调用都写入 `AgentStep`，草稿写入同时产生 `ChangeSet`（可撤销/可验证）与 `OutboxEvent`。
- 幂等键为 `job:<jobId>:tool:<toolCallId>`，模型重放同一个调用不会重复建草稿。
- 续跑保护：同一任务、同一标题与正文的草稿会复用已有草稿；`continue` 重新入队不会产生重复草稿。

## 密钥安全

- 加密：`src/lib/crypto/secrets.ts`，AES-256-GCM，随机 IV，密文格式 `enc:v1:<iv>:<tag>:<data>`。
- 派生密钥优先级：`CLAWNOTE_AI_ENCRYPTION_KEY` → `NEXTAUTH_SECRET` → 仅开发用的固定兜底值。
- **web 进程与 worker 必须使用同一个密钥来源**，否则 worker 解不开 Key，会报“未配置 API Key”。
- 历史明文 Key 仍可读取（兼容），下一次在界面保存时自动转成密文。
- 媒体生成的 Key 仍保存在 `AiConfig.mediaProviders` 中，暂未纳入本次加密范围。

## 限制（当前 MVP）

- 非流式回复，一次任务最多 8 轮工具调用；单次模型请求超时 120 秒。
- 缺少 Key / Key 无法解密属于配置错误，任务直接 FAILED，不消耗重试次数。
- 不提供任务、表格、日历的 Preview/Apply 工具；这些能力仍在 OpenClaw 插件路径。
- 不加载第三方插件目录，工具集是代码内置的（这正是“内建运行时”的边界）。
- `deepseek-reasoner` 的推理字段不进入上下文，也不会展示思维链。

## 验证

```bash
npm run test:agent
npm run test:agent:smoke
```

冒烟脚本会创建隔离的用户/工作区，用本地 mock 模型服务跑完“搜索 → 建草稿 → 汇总”，断言 AgentStep、ChangeSet 与草稿都存在，最后删除测试用户（级联清理）。

## 回滚

把供应商切回 `none` / `claude`，或清空 Key 且不设置 `DEEPSEEK_API_KEY`，任务会回到 OpenClaw 路径；已加密的 Key 与草稿数据不受影响。
