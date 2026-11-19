import type { RunSummary, Step, WorkflowRun } from "./contract";
import type { ProductionEvent } from "../production-records";
import { steps } from "./contract";

export const workflowStatusLabels: Record<string, string> = {
  queued:"已排队", running:"运行中", direction:"待选择样式", approval:"待确认规格",
  acceptance:"待走查验收", completed:"已验收", failed:"需要处理",
};

export const businessGroups = [
  { title: "产品与素材", nodes: ["research", "organize", "directions"] },
  { title: "UI 与动效", nodes: ["design", "verify"] },
  { title: "开发与验收", nodes: ["develop", "test", "accept"] },
] satisfies { title: string; nodes: Step[] }[];

export type NodeRef = { runId: string; step: Step };
export type NodeLink = NodeRef & { documentId: string; projectId: string; app: string; label: string; runTitle: string };
export type CenterRun = RunSummary & { changeId?: string; workflow?: typeof requirementWorkflow; projectId: string; projectName: string; step: Step; completed: number; nodes: NodeLink[] };
export const requirementWorkflow = { id: "requirement-development", version: 1, label: "需求开发" } as const;
export const workflowDirectionModes = [
  { id:"manual", label:"手动选样式" },
  { id:"automatic", label:"AI 自动选样式" },
] as const;
export type ChangeIntent = {
  id: string; projectId: string; documentId: string; documentTitle: string;
  title: string; reason: string; goal: string; actor: string; at: string; documentVersion: string;
  parentId: string | null;
};
export type Changeset = {
  id: string;
  projectId: string;
  projectName: string;
  title: string;
  at: string;
  actor?: string;
  description?: string;
  before?: string;
  after?: string;
  runId?: string;
  production?: ProductionEvent;
  intent?: ChangeIntent;
  executions?: CenterRun[];
  links: NodeLink[];
};
export type CenterData = {
  runs: CenterRun[];
  changes: Changeset[];
  nextCursor: string | null;
  total: number;
  apps: string[];
};

export function nodeLink(run: WorkflowRun, step: Step): NodeLink {
  const tool = step === "accept" ? "" : run.toolIds?.[step];
  const app = ["verify", "accept"].includes(step) ? "ClawNote" :
    tool === "codex" || tool === "codex-worktree" ? "Codex" :
    tool === "registered-tests" ? "项目测试" :
    !tool || ["source-cards", "visual-references-first", "contract-check"].includes(tool) ? "ClawNote" :
    run.toolLabels?.[step as Exclude<Step, "accept">] ?? tool;
  return { runId: run.id, documentId: run.documentId, projectId: run.projectId, step, app,
    label: steps.find(item => item.id === step)!.label, runTitle: run.task };
}

export function nodeState(run: WorkflowRun, step: Step) {
  if (run.step === step && run.status !== "completed") return run.status;
  return run.endTimes?.[step] ? "done" : "pending";
}
