# 内容工作流

适用本轮开发分支。用户从 ClawNote → 生产记录 → 内容工作流进入，选择工作区内允许 AI 读取的文档，填写目标、风格和资料范围。

## Web 运行中心

进入「生产记录 → 运行中心」，左侧切换项目内不同内容的生产运行，画布按业务阶段展示持久化节点状态。节点详情可查看真实工具、选择依据、产物、测试与验收。选择关联节点后的 URL 带有运行和节点标识，可刷新或直接打开。

「全部变更」默认显示生产调整、阶段回执和规格修订。「全部活动」可逐条回看运行日志。可以搜索、按关联应用筛选并翻阅历史。已有变更及其前后版本继续从原始记录读取。通过「添加工作流关联」选择真实目标运行和一个或多个节点，再保存。关联记录单独追加且按变更、运行、节点去重，历史原文与版本由原始对象保管。

运行画布显示该节点当前配置的执行应用或服务。现有内置节点接入 ClawNote、Codex 与项目注册测试。外部应用可通过已注册的节点执行工具进入同一流程。

## 以变更启动工作流

在运行中心点「记录变更」，保存关联的内容、变更名称、原因、目标和验收标准。记录随后进入按产品时区分组的工作区时间线。详情保留内容基线、同项目同内容的上一条变更，以及所有绑定的运行和相关应用节点。新变更记录同时保存工作流读取的原始内容快照。

在变更详情点击「运行需求开发 · v1」，调整资料范围、方向选择和各步骤工具，启动新一轮。DSH 也可以从已保存的变更直接启动。插件运行使用项目限定的独立 `production:run` 密钥。两种入口创建同一种运行，现有规格确认和验收继续使用 ClawNote。详见 [DSH 插件配置](../plugins/dsh-clawnote/README.md)。

## 可执行链路

1. 创建运行，保存文档 ID、修改时间、内容快照与本轮工具配置。
2. 本机 Codex 真实联网搜索，资料整理工具输出可追溯来源卡。
3. 生成 2–3 个不同版式，记录推荐、依据和取舍。默认等待用户选择，也可在创建时启用自动选向。
4. 按所选方向生成页面结构小样、UI 和交互动效规格，检查反馈、减少动态效果及验收条件。结构缺项自动修订一次。
5. 用户核对并确认规格。可先修订规格 JSON，填写理由，保留旧规格和修订历史。
6. Codex 从注册仓库的 HEAD 建立独立 worktree，读取代码及确认版本的规格，生成真实代码。
7. 工作流运行该项目注册的测试。第一次失败保留改动和输出，再让 Codex 依据失败反馈修复一次。再次失败进入可处理状态。
8. 测试通过后进入走查验收。记录环境、证据和人工／浏览器代理走查方式，通过后完成本轮。验收时重新核对代码树指纹。

每条内容可有多轮运行。节点显示工具、进度、公开检索事件、资料来源、方案选择理由、代码差异和测试输出。浏览器地址包含项目、内容和运行 ID，刷新可回到该轮。导出包含该轮产物、来源、决策、规格修订、修复尝试和验收记录。

AI 选择理由使用可公开审阅的决策说明。测试结论和走查结论分别保存。资料卡的来源与使用价值来自本轮研究，授权使用素材仍按来源本身的条件处理。

## 启动配置

复用应用现有 PostgreSQL 与会话。数据存储在带 workspaceId、documentId 的 KnowledgeObject 中，类型为 production.workflow.run.v1，沿用现有数据库结构。

应用与 worker 均设置以下变量。开发仓库及测试配置由本机操作者维护。

```sh
export WORKFLOW_PROJECTS_FILE=/absolute/path/workflow-projects.json
npm run dev:preview
npm run worker
```

[本地预览](http://localhost:4188/clawnote) 是统一入口。启动器从当前检出目录启动一个 Next 开发服务，并把页面、接口和 Fast Refresh 统一接到 4188。浏览器打开此入口即可读取当前代码。已经在同一目录跑着 32194 的开发服务时，可用 `npm run dev:preview -- --relay-only` 复用它。

`/dsh-direction-comparison` 保留设计评审原型。`/__clawnote-preview` 返回本地预览所在工作树的 Git 提交号，便于核对入口。ClawNote 页面和生产记录接口由现有中间件禁止缓存。

本机演示环境采用单独数据库及 CLAWNOTE_LOCAL_MODE=1。正式实例沿用已有认证设置。

项目配置按真实生产项目 ID 绑定，repo 必须与生产项目根目录一致。

```json
{
  "production-project-id": {
    "repo": "/absolute/path/to/repository",
    "tests": [
      ["node", "--test", "tests/search.test.mjs"]
    ]
  }
}
```

测试命令由工作流在生成代码的 worktree 内以参数数组启动。仅配置该项目实际使用且可在隔离 worktree 运行的命令。需要依赖的项目应为其提供可复现的现有安装／测试入口，并在本机预先备好依赖。浏览器请求只选择已注册工具 ID。

开发产物默认持久保存在应用目录的 .clawnote-data/workflow-deliveries，可通过 WORKFLOW_DELIVERIES_DIR 指定已有持久目录。每轮保留 worktree、完整差异、确认任务及测试证据。清理这些目录前应先完成交付归档。

Codex 默认使用本机 ChatGPT 应用内已登录的 CLI。可用 WORKFLOW_CODEX_BIN、WORKFLOW_CODEX_MODEL 指定本机已有的执行器和模型。

Worker 与现有 AgentJob 分别轮询，设计／开发运行期间原有任务和 outbox 继续工作。每轮使用数据库事务锁、worker 标识及有时限的租约。中断后的过期执行转为待处理失败，重试由用户发起。每个工具调用和注册测试有执行时限。

## 插拔工具

设置 WORKFLOW_ADAPTERS_FILE 为本机可信的 ESM 模块路径，应用与 worker 使用同一份注册表。支持 research、organize、directions、design、verify、develop、test 七个槽位。

```js
export const adapters = {
  organize: {
    id: "my-source-cards",
    label: "自定义来源整理",
    async run({ input, signal, emit }) {
      signal.throwIfAborted();
      emit("开始整理本轮来源");
      return input.sources.map((source, index) => ({
        ...source,
        id: "S" + (index + 1),
      }));
    },
  },
};

export const preferred = { organize: "my-source-cards" };
```

同槽位工具必须遵守对应的输入输出结构。设计相关结构见 src/lib/production-workflows/design-adapters.mjs，开发／测试结构见 contract.ts 和 execution.ts。来源需含公开 HTTPS URL、标题、观察和用途。比较方向需引用真实来源 ID。页面规格需保留 UI、motion、acceptance、gaps。

运行保存具体工具 ID 和名称。新运行可逐步选工具，暂停时可替换尚未完成的节点。已完成节点的工具和产物随历史保留。需要重做上游时发起新一轮。

目前内置两种整理工具，资料整理和视觉参考优先。其他节点复用本机 Codex、结构校验器、隔离开发工具与项目注册测试。

## 验证

```sh
npm run test:unit
npx --no-install tsc --noEmit
DATABASE_URL=postgresql://user@127.0.0.1:port/clawnote_workflow_tests \
  node --import tsx --test tests/isolated/production-workflows.test.mts
```

隔离测试只接受名为 clawnote_workflow_tests 的本机测试数据库。先对该独立数据库执行现有 Prisma schema 的 db push。测试涵盖多轮持久化、幂等、工作区与项目隔离、AI 读取控制、并发领取、工具快照、选择方向、规格版本、一次修复、测试与验收区分及过期租约。

本轮实际验证采用一个已有三条来源的参考资料列表，目标为本地即时搜索。真实联网研究、Codex 代码改动、5 项独立功能测试和 9 项 macOS 浏览器走查的证据位于 evidence/workflows。VoiceOver 人工试听待验证。

当前仓库尚无 ESLint 配置，next lint 会进入首次配置向导，本轮保留现状。类型检查、现有单元测试和专用隔离测试分别执行。

project-plan-sync 能力清单仍绑定原候选目录。此次刷新计划返回 source root 不匹配，原清单保留，未进行跨项目重绑。开发分支的文档和证据随本次代码一起交付。
