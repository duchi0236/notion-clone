import type { Prisma } from "@prisma/client";
import { prisma } from "../prisma";
import { lockDocument } from "../document-history";
import { listProductionProjects, ProductionError } from "../production-records";
import type { ProductionEvent } from "../production-records";
import { steps } from "./contract";
import type { Design, Step, WorkflowRun } from "./contract";
import { nodeLink } from "./center-contract";
import type { NodeRef, Changeset, CenterData, CenterRun } from "./center-contract";
import { digest } from "./store";
import { changeIntent, changeType } from "./changes";

const runType = "production.workflow.run.v1";
const linkType = "production.workflow.change-links.v1";
const receiptTypes = ["PRODUCTION_EVENT", "PRODUCTION_ATTEMPT"];
type SavedLink = NodeRef & { by: string; at: string; app?: string; label?: string };
const stepIds = new Set<string>(steps.map(({ id }) => id));
const legacyActions: Record<string, string> = {
  configure: "调整计划与验收范围", start: "开始生产阶段", block: "登记阻塞",
  evidence: "登记阶段证据", linkJob: "关联任务", accept: "通过阶段验收", reopen: "重新打开阶段",
  adoptPrd: "采纳 PRD 基线", adoptStatus: "更新 DEV_STATUS",
};

function specText(design?: Design) {
  if (!design) return undefined;
  return JSON.stringify({ 页面: design.preview, UI: design.ui, 交互动效: design.motion, 验收条件: design.acceptance, 待验证: design.gaps }, null, 2);
}

async function records(workspaceId: string) {
  const [projects, rows] = await Promise.all([
    listProductionProjects(workspaceId),
    prisma.knowledgeObject.findMany({
      where: { workspaceId, type: { in: [runType, linkType, changeType, ...receiptTypes] } },
      select: { id: true, type: true, properties: true, createdAt: true },
    }),
  ]);
  const names = new Map(projects.map(project => [project.id, project.name]));
  const runs = rows.filter(row => row.type === runType).map(row => row.properties as unknown as WorkflowRun)
    .filter(run => names.has(run.projectId)).sort((a,b) => b.createdAt.localeCompare(a.createdAt) || a.id.localeCompare(b.id));
  return { rows, runs, names };
}

export async function readCenter(workspaceId: string, filters: { query?: string; app?: string; cursor?: string; runId?: string; selected?: string; changesOnly?: boolean }): Promise<CenterData> {
  const { rows, runs, names } = await records(workspaceId);
  const byRun = new Map(runs.map(run => [run.id, run]));
  const stored = new Map(rows.filter(row => row.type === linkType).map(row => {
    const value = row.properties as unknown as { changeId: string; links: SavedLink[] };
    return [value.changeId, value.links];
  }));
  const changes: Changeset[] = [];
  function add(record: Changeset) {
    for (const ref of stored.get(record.id) ?? []) {
      const run = byRun.get(ref.runId);
      if (run && !record.links.some(link => link.runId === ref.runId && link.step === ref.step)) {
        const node = nodeLink(run, ref.step);
        record.links.push({ ...node, app:ref.app ?? node.app, label:ref.label ?? node.label });
      }
    }
    changes.push(record);
  }
  for (const row of rows.filter(row => receiptTypes.includes(row.type))) {
    const event = { ...row.properties as object, id: row.id, createdAt: row.createdAt.toISOString() } as ProductionEvent & { projectId: string; actor?: string };
    const projectName = names.get(event.projectId);
    if (!projectName) continue;
    add({ id: row.id, projectId: event.projectId, projectName, title: legacyActions[event.action] ?? event.action,
      at: event.createdAt, actor: event.actor, description: event.reason ?? event.message, production: event, links: [] });
  }
  const summaries: CenterRun[] = runs.map(run => ({
    id:run.id, documentId:run.documentId, documentTitle:run.documentTitle, task:run.task,
    status:run.status, createdAt:run.createdAt, projectId:run.projectId, projectName:names.get(run.projectId)!,
    step:run.step, nodes:steps.map(({id}) => nodeLink(run,id)), completed:steps.filter(({id}) => run.endTimes?.[id] && !(run.step === id && run.status === "failed")).length,
    changeId:run.productionChange?.id, workflow:run.productionChange?.workflow,
  }));
  const executionsByChange = new Map<string,CenterRun[]>();
  for (const run of summaries) {
    if (!run.changeId) continue;
    const list = executionsByChange.get(run.changeId) ?? [];
    list.push(run);
    executionsByChange.set(run.changeId,list);
  }
  for (const row of rows.filter(row => row.type === changeType)) {
    const intent = changeIntent(row.properties);
    const projectName = names.get(intent.projectId);
    if (!projectName) continue;
    const executions = executionsByChange.get(intent.id) ?? [];
    const latest = executions[0];
    add({ id:intent.id, projectId:intent.projectId, projectName, title:intent.title, at:intent.at, actor:intent.actor,
      description:intent.reason, intent, executions, runId:latest?.id,
      links:latest?.nodes.filter(node => ["research","verify","develop","test","accept"].includes(node.step)) ?? [] });
  }
  for (const run of runs) {
    const common = { projectId: run.projectId, projectName: names.get(run.projectId)!, runId: run.id };
    const history = run.specHistory ?? [];
    history.forEach((item, index) => add({
      ...common, id: run.id + ":spec:" + index, title: "修订页面与交互规格",
      at: item.at, actor: item.by, description: item.reason,
      before: specText(item.design), after: specText(history[index + 1]?.design ?? run.design),
      links: [nodeLink(run, "verify")],
    }));
    run.events.forEach((item,index) => {
      if (item.step === "verify" && history.some(version => item.text === "用户修订页面与规格。" + version.reason &&
        Math.abs(Date.parse(version.at) - Date.parse(item.at)) < 1000)) return;
      if (!stepIds.has(item.step)) return;
      add({ ...common, id: run.id + ":event:" + index, at: item.at, title: nodeLink(run,item.step).label,
        description: item.text, links: [nodeLink(run,item.step)] });
    });
  }
  const apps = [...new Set(changes.flatMap(change => change.links.map(link => link.app)))].sort();
  const query = filters.query?.trim().toLowerCase();
  const filtered = changes.filter(change => (!filters.changesOnly || !change.id.includes(":event:")) && (!filters.runId || change.runId === filters.runId || change.executions?.some(run => run.id === filters.runId)) &&
    (!filters.app || change.links.some(link => link.app === filters.app)) &&
    (!query || [change.title, change.projectName, change.description, change.intent?.goal, change.intent?.documentTitle, change.before, change.after, ...change.links.flatMap(link => [link.app, link.label, link.runTitle])]
      .some(value => value?.toLowerCase().includes(query))));
  const reverseChronological = (a: Changeset, b: Changeset) => b.at.localeCompare(a.at) || b.id.localeCompare(a.id);
  filtered.sort(reverseChronological);
  const start = filters.cursor ? Math.max(0, filtered.findIndex(change => change.id === filters.cursor) + 1) : 0;
  const page = filtered.slice(start,start + 40);
  const selection = filtered.find(change => change.id === filters.selected);
  const visible = selection && !page.includes(selection) ? [...page,selection].sort(reverseChronological) : page;
  return {
    runs:summaries,
    changes: visible, nextCursor: filtered.length > start + page.length ? page.at(-1)!.id : null, total: filtered.length, apps,
  };
}

export async function addChangeLinks(workspaceId: string, actor: string, changeId: string, refs: unknown) {
  if (!Array.isArray(refs) || refs.length < 1 || refs.length > 20 || refs.some(ref => !ref ||
    typeof ref.runId !== "string" || !stepIds.has(ref.step))) throw new ProductionError("请选择有效的运行节点");
  const inWorkspace = await prisma.knowledgeObject.findMany({
    where: { workspaceId, type: runType, id: { in: refs.map((ref: NodeRef) => ref.runId) } },
    select: { id: true, properties:true },
  });
  const destinations = new Map(inWorkspace.map(row => [row.id,row.properties as unknown as WorkflowRun]));
  if (refs.some((ref: NodeRef) => !destinations.has(ref.runId))) throw new ProductionError("关联的运行不存在",404);
  const source = /^(workflow_[a-f0-9]+):(spec|event):(\d+)$/.exec(changeId);
  const row = await prisma.knowledgeObject.findFirst({
    where: { workspaceId, id: source?.[1] ?? changeId, type: source ? runType : { in: [changeType,...receiptTypes] } },
    select: { properties: true },
  });
  const run = row?.properties as unknown as WorkflowRun;
  const entry = source ? (source[2] === "spec" ? run?.specHistory : run?.events)?.[Number(source[3])] : row;
  if (!entry) throw new ProductionError("变更记录不存在",404);
  const id = "workflow_links_" + digest([workspaceId,changeId]).slice(0,40);
  await prisma.$transaction(async tx => {
    await lockDocument(tx,id);
    const previous = await tx.knowledgeObject.findUnique({ where: { id } });
    const links = (previous?.properties as unknown as { links: SavedLink[] } | undefined)?.links ?? [];
    for (const { runId, step } of refs as NodeRef[]) {
      if (!links.some(link => link.runId === runId && link.step === step)) {
        const target = nodeLink(destinations.get(runId)!, step as Step);
        links.push({ runId, step, app:target.app, label:target.label, by:actor, at:new Date().toISOString() });
      }
    }
    const properties = { changeId, links } as Prisma.InputJsonValue;
    await tx.knowledgeObject.upsert({ where: { id }, create: { id, workspaceId, type: linkType, title: "生产变更关联", properties }, update: { properties } });
  });
}
