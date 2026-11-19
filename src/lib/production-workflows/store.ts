import { createHash, randomUUID } from "node:crypto";
import type { Prisma } from "@prisma/client";
import { prisma } from "../prisma";
import { lockDocument } from "../document-history";
import { getProductionProjectMetadata, ProductionError } from "../production-records";
import { loadAdapters, verifier } from "./design-adapters.mjs";
import { developer, tester, projectExecution, fingerprint } from "./execution";
import { getChange } from "./changes";
import { requirementWorkflow } from "./center-contract";
import { steps } from "./contract";
import type { Step, ToolStep, WorkflowOverview, WorkflowRun, RunSummary } from "./contract";

const TYPE = "production.workflow.run.v1";
const slots = steps.filter(item => item.id !== "accept").map(item => item.id) as ToolStep[];
const json = (value: unknown) => JSON.parse(JSON.stringify(value)) as Prisma.InputJsonValue;
function canonical(value: unknown): unknown {
  if (Array.isArray(value)) return value.map(canonical);
  if (value && typeof value === "object") {
    return Object.fromEntries(Object.entries(value).sort(([a], [b]) => a.localeCompare(b))
      .map(([key, item]) => [key, canonical(item)]));
  }
  return value;
}
const legacyDigest = (value: unknown) => createHash("sha256").update(JSON.stringify(value)).digest("hex");
export const digest = (value: unknown) => legacyDigest(canonical(value));
const now = () => new Date().toISOString();
export const registry = () => loadAdapters({ develop: developer, test: tester });
function required(value: unknown, label: string, max: number) {
  if (typeof value !== "string" || !value.trim() || value.length > max) throw new ProductionError(label + "必填且最多 " + max + " 字");
  return value.trim();
}
function event(run: WorkflowRun, step: Step, text: string) {
  run.events.push({ step, at: now(), text });
}
function summary(run: WorkflowRun): RunSummary {
  return { id: run.id, documentId: run.documentId, documentTitle: run.documentTitle, task: run.task, status: run.status, createdAt: run.createdAt };
}
export async function getRun(workspaceId: string, projectId: string, id: string) {
  const row = await prisma.knowledgeObject.findFirst({ where: { id, workspaceId, type: TYPE } });
  const run = row?.properties as unknown as WorkflowRun | undefined;
  if (!run || run.projectId !== projectId) throw new ProductionError("运行不存在", 404);
  return run;
}
export async function overview(workspaceId: string, projectId: string, documentId?: string, cursor?: string): Promise<WorkflowOverview> {
  await getProductionProjectMetadata(workspaceId, projectId);
  const documents = await prisma.document.findMany({ where: { workspaceId, isArchived: false, agentReadable: true },
    select: { id: true, title: true }, orderBy: [{ updatedAt: "desc" }, { id: "desc" }] });
  const records = await prisma.knowledgeObject.findMany({
    where: { workspaceId, type: TYPE, ...(documentId ? { documentId } : {}),
      properties: { path: ["projectId"], equals: projectId } },
    orderBy: [{ createdAt: "desc" }, { id: "desc" }], take: 51,
    ...(cursor ? { cursor: { id: cursor }, skip: 1 } : {}),
  });
  const { catalog, defaults } = await registry();
  const tools = Object.fromEntries(slots.map(slot => [slot, catalog[slot].map(({ id, label }) => ({ id, label }))])) as WorkflowOverview["tools"];
  return { documents, runs: records.slice(0, 50).map(row => summary(row.properties as unknown as WorkflowRun)),
    nextCursor: records.length > 50 ? records[49].id : null, tools,
    defaults: Object.fromEntries(slots.map(slot => [slot, defaults[slot].id])) as WorkflowOverview["defaults"],
    developmentConfigured: Boolean(await projectExecution(projectId)) };
}

export async function createRun(workspaceId: string, projectId: string, actorId: string, body: Record<string, unknown>, key: string, launcher?: { agentId:string }) {
  const project = await getProductionProjectMetadata(workspaceId, projectId);
  const requestKey = required(key, "运行请求标识", 200);
  const id = "workflow_" + digest([workspaceId, projectId, actorId, requestKey]).slice(0, 40);
  const startedWith = digest(body);
  const existing = await prisma.knowledgeObject.findUnique({ where: { id } });
  if (existing) {
    const run = existing.properties as unknown as WorkflowRun;
    if (run.startedWith !== startedWith && run.startedWith !== legacyDigest(body)) throw new ProductionError("同一请求标识的内容已改变", 409);
    return run;
  }
  const documentId = required(body.documentId, "内容", 200);
  const doc = await prisma.document.findFirst({ where: { id: documentId, workspaceId, isArchived: false, agentReadable: true } });
  if (!doc) throw new ProductionError("内容不存在或尚未允许 AI 读取", 404);
  const task = required(body.task, "本轮目标", 6000);
  let productionChange: WorkflowRun["productionChange"];
  let documentTitle = doc.title;
  let documentUpdatedAt = doc.updatedAt.toISOString();
  let inputContent = doc.contentText.slice(0,24000);
  let truncated = doc.contentText.length > 24000;
  if (body.changeId !== undefined) {
    const intent = await getChange(workspaceId,projectId,required(body.changeId,"变更",128));
    if (intent.documentId !== documentId) throw new ProductionError("本次运行需使用该变更绑定的文档",409);
    if (body.workflowId !== requirementWorkflow.id) throw new ProductionError("请选择已注册的工作流");
    if (intent.baseline) {
      documentTitle = intent.documentTitle;
      documentUpdatedAt = intent.documentVersion;
      inputContent = intent.baseline.content;
      truncated = intent.baseline.truncated;
    }
    productionChange = { id:intent.id,title:intent.title,reason:intent.reason,goal:intent.goal,workflow:requirementWorkflow };
  }
  const style = required(body.style, "风格偏好", 1000);
  const materialTypes = required(body.materialTypes, "搜集范围", 1000);
  const { catalog, defaults } = await registry();
  const requested = body.tools as Partial<Record<ToolStep, string>> | undefined;
  const toolIds = {} as WorkflowRun["toolIds"], toolLabels = {} as WorkflowRun["toolLabels"];
  for (const slot of slots) {
    const adapter = catalog[slot].find(item => item.id === (requested?.[slot] ?? defaults[slot].id));
    if (!adapter) throw new ProductionError("未注册的节点工具 " + slot);
    toolIds[slot] = adapter.id;
    toolLabels[slot] = adapter.label;
  }
  const run: WorkflowRun = {
    id, projectId, actorId, documentId, documentTitle, documentUpdatedAt, inputContent,
    task, style, materialTypes, manualDirection: body.manualDirection !== false,
    toolIds, toolLabels, createdAt: now(), status: "queued", step: "research", revision: 1, startedWith,
    startTimes: {}, endTimes: {}, events: [], ...(productionChange ? { productionChange } : {}),
  };
  if (launcher?.agentId === "dsh-clawnote") {
    event(run, "research", "由 DSH · ClawNote 插件启动（" + (run.manualDirection ? "手动选样式" : "AI 自动选样式") + "）。");
  }
  if (productionChange) event(run,"research",`已从变更「${productionChange.title}」启动${productionChange.workflow.label}工作流 v${productionChange.workflow.version}。`);
  if (truncated) event(run, "research", "当前内容超过单轮上下文，本轮保存前 24000 字快照。请按任务范围拆分后续运行。");
  event(run, "research", "已绑定「" + documentTitle + "」及版本 " + run.documentUpdatedAt + "。项目 " + project.name);
  // A stable ID makes network retries return the same run.
  await prisma.knowledgeObject.upsert({ where: { id }, create: { id, type: TYPE, workspaceId, documentId, title: task.slice(0, 180), properties: json(run) }, update: {} });
  const stored = await getRun(workspaceId, projectId, id);
  if (stored.startedWith !== startedWith && stored.startedWith !== legacyDigest(body)) throw new ProductionError("运行请求冲突", 409);
  return stored;
}

async function update(id: string, change: (run: WorkflowRun) => Promise<void | WorkflowRun> | void | WorkflowRun) {
  return prisma.$transaction(async tx => {
    await lockDocument(tx, "workflow:" + id);
    const row = await tx.knowledgeObject.findFirst({ where: { id, type: TYPE } });
    if (!row) throw new ProductionError("运行不存在", 404);
    const run = row.properties as unknown as WorkflowRun;
    const next = await change(run) ?? run;
    next.revision = run.revision + 1;
    await tx.knowledgeObject.update({ where: { id }, data: { properties: json(next) } });
    return next;
  }, { timeout: 20000 });
}

export async function mutateRun(workspaceId: string, projectId: string, actorId: string, id: string, body: Record<string, unknown>, key: string) {
  await getProductionProjectMetadata(workspaceId, projectId);
  await getRun(workspaceId, projectId, id);
  required(key, "动作请求标识", 200);
  const payloadDigest = digest(body);
  const { catalog } = await registry();
  return update(id, async run => {
    if (run.lastAction?.key === key) {
      if (run.lastAction.digest !== payloadDigest && run.lastAction.digest !== legacyDigest(body)) throw new ProductionError("动作标识冲突", 409);
      return;
    }
    if (body.revision !== run.revision) throw new ProductionError("运行已更新，请刷新后操作", 409);
    if (body.action === "tool") {
      if (run.status === "running" || run.status === "queued") throw new ProductionError("等待当前节点结束后更换后续工具", 409);
      const slot = body.step as ToolStep;
      if (!slots.includes(slot) || run.endTimes[slot]) throw new ProductionError("已完成的节点保留工具快照，请发起新一轮比较", 409);
      const adapter = catalog[slot].find(item => item.id === body.toolId);
      if (!adapter) throw new ProductionError("工具尚未注册");
      run.toolIds[slot] = adapter.id;
      run.toolLabels[slot] = adapter.label;
      event(run, slot, actorId + " 将工具替换为 " + adapter.label);
    } else if (body.action === "direction") {
      if (run.status !== "direction") throw new ProductionError("当前没有待选择的方向", 409);
      const option = run.directions?.options.find(item => item.name === body.name);
      if (!option) throw new ProductionError("请选择本轮已有方向");
      run.selection = { name: option.name, by: actorId, reason: required(body.reason, "选择理由", 1000) };
      event(run, "directions", "用户选择「" + option.name + "」。" + run.selection.reason);
      run.status = "queued";
    } else if (body.action === "spec") {
      if (run.status !== "approval" || !run.design) throw new ProductionError("规格只能在确认前修订", 409);
      let errors: string[];
      try {
        errors = await verifier.run({ stage: "verify", input: { phase: "design", result: body.design, sources: run.sources ?? [] },
          signal: new AbortController().signal, emit: () => {} });
      } catch { throw new ProductionError("页面或规格结构无效，请保留 UI、动效和验收必需字段"); }
      if (errors.length) throw new ProductionError(errors.join(" "));
      const reason = required(body.reason, "修订理由", 1000);
      run.specHistory ??= [];
      run.specHistory.push({ design: run.design, reason, by: actorId, at: now() });
      run.design = body.design as WorkflowRun["design"];
      event(run, "verify", "用户修订页面与规格。" + reason);
    } else if (body.action === "approve") {
      if (run.status !== "approval" || !run.design) throw new ProductionError("当前没有待确认规格", 409);
      if (body.specHash !== digest(run.design)) throw new ProductionError("确认的规格版本不匹配", 409);
      const config = await projectExecution(projectId);
      if (!config) throw new ProductionError("请先为此项目注册仓库及测试命令", 409);
      run.approved = { by: actorId, at: now(), specHash: digest(run.design), hashVersion: 2 };
      event(run, "verify", "用户确认当前页面、UI 与交互规格，排入 Codex 开发。");
      run.endTimes.verify = now();
      run.status = "queued";
    } else if (body.action === "accept") {
      if (run.status !== "acceptance" || !run.development || run.test?.exitCode !== 0) throw new ProductionError("需要先完成开发和真实测试", 409);
      if (await fingerprint(run.development.checkout, new AbortController().signal) !== run.test.tree) throw new ProductionError("测试后的代码已改变，需要重新测试", 409);
      const verdict = body.verdict;
      if (verdict !== "pass" && verdict !== "fail") throw new ProductionError("请填写验收结论");
      run.acceptance = { by: actorId, at: now(), environment: required(body.environment, "走查环境", 1000),
        evidence: required(body.evidence, "走查证据", 6000), verdict,
        reviewMethod: body.reviewMethod === "browser-automation" ? "browser-automation" : "manual", tree: run.test.tree };
      event(run, "accept", (run.acceptance.reviewMethod === "browser-automation" ? "浏览器代理走查 " : "人工验收 ") + verdict + "。" + run.acceptance.evidence);
      run.status = verdict === "pass" ? "completed" : "failed";
      if (verdict === "fail") run.error = "人工走查未通过，请依据证据修订后发起新一轮。";
      run.endTimes.accept = now();
    } else if (body.action === "retry") {
      if (run.status !== "failed" || run.acceptance) throw new ProductionError("该轮当前不能重试，请发起新一轮", 409);
      delete run.error;
      delete run.test;
      run.status = "queued";
      event(run, run.step, "用户发起节点重试，已完成的上游产物保留。");
    } else throw new ProductionError("未知运行操作");
    run.lastAction = { key, digest: payloadDigest };
  });
}

async function processRun(initial: WorkflowRun) {
  const run = initial;
  const controller = new AbortController();
  const pending: string[] = [];
  let lostLease = false;
  const token = initial.workerToken;
  let writes: Promise<unknown> = Promise.resolve();
  const save = () => {
    if (run.status !== "running") clearInterval(heartbeat);
    writes = writes.then(async () => {
      const saved = await update(run.id, stored => {
        if (stored.status !== "running" || stored.workerToken !== token) {
          lostLease = true;
          controller.abort();
          throw new Error("节点执行租约已失效");
        }
        for (const text of pending.splice(0)) event(run, run.step, text);
        run.leaseUntil = new Date(Date.now() + 15 * 60000).toISOString();
        return { ...run, revision: stored.revision };
      });
      run.revision = saved.revision;
    });
    return writes;
  };
  // The lease duration exceeds each bounded tool invocation. Heartbeat is visible to the UI.
  const heartbeat = setInterval(() => {
    void save().catch(() => controller.abort());
  }, 15000);
  let catalog: Awaited<ReturnType<typeof registry>>["catalog"];
  let root: string;
  const call = async (slot: ToolStep, input: unknown) => {
    run.step = slot;
    run.startTimes[slot] = now();
    await save();
    const adapter = catalog[slot].find(tool => tool.id === run.toolIds[slot]);
    if (!adapter) throw new Error("当前节点的工具已移除，请注册或替换后重试。");
    event(run, slot, "正在使用 " + adapter.label);
    await save();
    const output = await adapter.run({ stage: slot, input, signal: controller.signal, emit: text => pending.push(text) });
    if (slot !== "verify") run.endTimes[slot] = now();
    return output;
  };
  const validate = async (phase: string, result: unknown, sources: unknown[]) => {
    const errors = await call("verify", { phase, result, sources });
    if (!Array.isArray(errors) || errors.some(item => typeof item !== "string")) throw new Error("校验工具返回格式无效");
    if (errors.length) {
      delete run.endTimes[phase as Step];
      if (phase === "research") delete run.endTimes.organize;
    }
    return errors as string[];
  };
  const task = { description: run.task, productionChange:run.productionChange, contentSnapshot: run.inputContent, style: run.style, platform: "macOS desktop", collect: run.materialTypes };
  try {
    catalog = (await registry()).catalog;
    root = (await getProductionProjectMetadata(initialWorkspace(initial), run.projectId)).root;
    if (!run.research) {
      let feedback: string[] = [];
      for (let attempt = 0; attempt < 2; attempt++) {
        const result = await call("research", { task, feedback });
        const sources = await call("organize", result);
        feedback = await validate("research", result, sources);
        if (!feedback.length) {
          run.research = result;
          run.sources = sources;
          event(run, "organize", "保留 " + sources.length + " 条带来源、观察和用途的资料卡。");
          await save();
          break;
        }
        if (attempt) throw new Error(feedback.join(" "));
        event(run, "research", "校验后补搜 " + feedback.join(" "));
      }
    }
    if (!run.directions) {
      let feedback: string[] = [];
      for (let attempt = 0; attempt < 2; attempt++) {
        const result = await call("directions", { task, research: run.research, sources: run.sources, feedback });
        feedback = await validate("directions", result, run.sources ?? []);
        if (!feedback.length) {
          run.directions = result;
          event(run, "directions", "AI 推荐「" + result.recommendation + "」。" + result.rationale);
          await save();
          break;
        }
        if (attempt) throw new Error(feedback.join(" "));
        event(run, "directions", "按校验反馈修订 " + feedback.join(" "));
      }
    }
    if (!run.selection) {
      if (run.manualDirection) {
        run.status = "direction";
        run.step = "directions";
        event(run, "directions", "等待用户比较候选并填写选择理由。");
        await save();
        return;
      }
      run.selection = { name: run.directions!.recommendation, reason: run.directions!.rationale, by: "AI（用户启用自动选向）" };
      event(run, "directions", "AI 自动选择。" + run.selection.reason);
      await save();
    }
    if (!run.design) {
      let feedback: string[] = [];
      for (let attempt = 0; attempt < 2; attempt++) {
        const direction = run.directions!.options.find(option => option.name === run.selection!.name);
        const result = await call("design", { task, brief: run.research!.brief, direction, selection: run.selection,
          sources: run.sources!.filter(source => direction!.sourceIds.includes(source.id)), feedback });
        feedback = await validate("design", result, run.sources ?? []);
        if (!feedback.length) {
          run.design = result;
          event(run, "design", "页面、UI 规格、交互反馈、减少动态效果及验收草案已生成。");
          await save();
          break;
        }
        if (attempt) throw new Error(feedback.join(" "));
        event(run, "design", "按校验反馈补齐规格 " + feedback.join(" "));
      }
    }
    if (!run.approved) {
      run.step = "verify";
      run.status = "approval";
      delete run.endTimes.verify;
      event(run, "verify", "等待用户确认本版页面和规格。");
      await save();
      return;
    }
    const approvedHash = run.approved.hashVersion === 2 ? digest(run.design) : legacyDigest(run.design);
    if (run.approved.specHash !== approvedHash) throw new Error("已确认规格发生变化，需要重新确认。");
    for (let attempt = 0; attempt < 2; attempt++) {
      if (!run.development) {
        const result = await call("develop", { run, root });
        run.development = result;
        event(run, "develop", "Codex 已生成代码改动，待独立测试。工作目录 " + result.checkout);
        await save();
      }
      if (!run.test || run.test.exitCode !== 0) {
        run.test = await call("test", { run });
        await save();
      }
      if (run.test!.exitCode === 0) break;
      if (attempt) throw new Error("真实测试仍未通过，退出码 " + run.test!.exitCode + "。请查看测试输出。");
      run.deliveryAttempts ??= [];
      run.deliveryAttempts.push({ development: run.development!, test: run.test, at: now() });
      delete run.development;
      delete run.test;
      delete run.endTimes.develop;
      delete run.endTimes.test;
      event(run, "develop", "测试失败，保留本次代码与测试输出，Codex 将依据反馈修复一次。");
      await save();
    }
    run.step = "accept";
    run.startTimes.accept = now();
    run.status = "acceptance";
    event(run, "accept", "测试通过，等待 Mac 走查和人工验收证据。");
    await save();
  } catch (error) {
    if (!lostLease) {
      run.error = error instanceof Error ? error.message : String(error);
      run.status = "failed";
      delete run.endTimes[run.step];
      event(run, run.step, run.error);
      await save().catch(() => {});
    }
  } finally {
    clearInterval(heartbeat);
  }
}

// Worker identity is attached only in memory, never included in the public run.
const workspaces = new Map<string, string>();
function initialWorkspace(run: WorkflowRun) {
  const workspaceId = workspaces.get(run.id);
  if (!workspaceId) throw new Error("运行工作空间缺失");
  return workspaceId;
}
export async function processOneWorkflow() {
  const candidates = await prisma.knowledgeObject.findMany({ where: { type: TYPE,
    OR: [{ properties: { path: ["status"], equals: "queued" } }, {
      AND: [{ properties: { path: ["status"], equals: "running" } },
        { properties: { path: ["leaseUntil"], lte: now() } }],
    }] },
    orderBy: { createdAt: "asc" }, take: 20 });
  for (const row of candidates) {
    const candidate = row.properties as unknown as WorkflowRun;
    if (candidate.status === "running" && new Date(candidate.leaseUntil ?? 0).getTime() > Date.now()) continue;
    let claimed = false;
    const run = await update(row.id, stored => {
      if (stored.status === "running") {
        if (new Date(stored.leaseUntil ?? 0).getTime() > Date.now()) return;
        stored.status = "failed";
        stored.error = "Worker 在节点执行期间中断，请核对已生成产物后重试。";
        event(stored, stored.step, stored.error);
        return;
      }
      if (stored.status !== "queued") return;
      stored.status = "running";
      stored.workerToken = randomUUID();
      stored.leaseUntil = new Date(Date.now() + 15 * 60000).toISOString();
      claimed = true;
    });
    if (claimed) {
      workspaces.set(run.id, row.workspaceId);
      try { await processRun(run); } finally { workspaces.delete(run.id); }
      return true;
    }
  }
  return false;
}
