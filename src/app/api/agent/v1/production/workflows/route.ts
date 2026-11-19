import { requireAgent, assertProjectAccess, routeError } from "@/lib/agent-v1";
import { AgentAuthError } from "@/lib/agent-auth";
import { prisma } from "@/lib/prisma";
import { listProductionProjects, ProductionError } from "@/lib/production-records";
import { changeType, getChange } from "@/lib/production-workflows/changes";
import { requirementWorkflow, workflowDirectionModes } from "@/lib/production-workflows/center-contract";
import { createRun, getRun } from "@/lib/production-workflows/store";
import type { WorkflowRun } from "@/lib/production-workflows/contract";
import type { ChangeIntent } from "@/lib/production-workflows/center-contract";

export const dynamic = "force-dynamic";

async function access(request: Request) {
  const principal = await requireAgent(request, ["production:run"]);
  const member = await prisma.workspaceMember.findUnique({
    where: { userId_workspaceId:{ userId:principal.userId, workspaceId:principal.workspaceId } },
  });
  if (!member || member.role === "GUEST" || !principal.projectIds.length) {
    throw new AgentAuthError("需要拥有指定生产项目的工作流授权。", 403);
  }
  return principal;
}

function receipt(run: WorkflowRun) {
  const params = new URLSearchParams({ view:"production", "production-tab":"workflows",
    "production-project":run.projectId, "workflow-content":run.documentId, "workflow-run":run.id });
  return {
    id:run.id, projectId:run.projectId, changeId:run.productionChange?.id, workflow:run.productionChange?.workflow,
    status:run.status, step:run.step, path:"/clawnote?" + params,
  };
}

export async function GET(request: Request) {
  try {
    const principal = await access(request);
    const { workspaceId } = principal;
    const params = new URL(request.url).searchParams;
    const projectId = params.get("projectId");
    const runId = params.get("runId");
    if (projectId) assertProjectAccess(principal, projectId);
    if (runId) {
      if (!projectId) throw new ProductionError("请选择项目");
      const run = await getRun(workspaceId, projectId, runId);
      if (!run.productionChange) throw new ProductionError("此运行未绑定生产变更",404);
      return Response.json({ run:receipt(run) });
    }
    const projects = (await listProductionProjects(workspaceId))
      .filter(project => principal.projectIds.includes(project.id))
      .map(({ id, name }) => ({ id, name }));
    const whereProject = projectId
      ? { properties:{ path:["projectId"], equals:projectId } }
      : { OR:projects.map(project => ({ properties:{ path:["projectId"], equals:project.id } })) };
    const rows = projects.length ? await prisma.knowledgeObject.findMany({
      where:{ workspaceId, type:changeType, ...whereProject, document:{ isArchived:false, agentReadable:true } },
      select:{ properties:true }, take:100, orderBy:[{ createdAt:"desc" }, { id:"desc" }],
    }) : [];
    const changes = rows.map(row => {
      const { id, projectId, title, at } = row.properties as unknown as ChangeIntent;
      return { id, projectId, title, at };
    });
    return Response.json({ projects, changes, workflow:requirementWorkflow, modes:workflowDirectionModes });
  } catch (error) { return failure(error); }
}

export async function POST(request: Request) {
  try {
    const principal = await access(request);
    if (!request.headers.get("content-type")?.toLowerCase().startsWith("application/json")) {
      throw new ProductionError("请求必须为 JSON", 415);
    }
    if (Number(request.headers.get("content-length")) > 8000) throw new ProductionError("请求内容过长", 413);
    const raw = await request.text();
    if (raw.length > 8000) throw new ProductionError("请求内容过长", 413);
    const input = (() => { try { return JSON.parse(raw); } catch { return null; } })();
    if (!input || typeof input.projectId !== "string" || typeof input.changeId !== "string") {
      throw new ProductionError("请选择项目及已保存的变更");
    }
    const mode = workflowDirectionModes.find(option => option.id === input.mode);
    if (!mode) throw new ProductionError("请选择已注册的需求开发模式");
    if (typeof input.requestId !== "string" || !/^[A-Za-z0-9_-]{8,128}$/.test(input.requestId)) {
      throw new ProductionError("运行请求标识无效");
    }
    assertProjectAccess(principal, input.projectId);
    const change = await getChange(principal.workspaceId, input.projectId, input.changeId);
    const run = await createRun(principal.workspaceId, input.projectId, principal.userId, {
      changeId:change.id, documentId:change.documentId, task:change.goal, workflowId:requirementWorkflow.id,
      mode:mode.id, manualDirection:mode.id === "manual",
      style:"沿用产品现有设计系统，强调简约易用、可访问性与克制的交互反馈。",
      materialTypes:"与验收目标相关的官方规范、公开产品案例与样式参考",
    }, "agent-" + principal.credentialId + "-" + input.requestId, { agentId:principal.agentId });
    return Response.json({ run:receipt(run) }, { status:202 });
  } catch (error) { return failure(error); }
}

function failure(error: unknown) {
  if (error instanceof ProductionError) return Response.json({ error:error.message }, { status:error.status });
  return routeError(error);
}
