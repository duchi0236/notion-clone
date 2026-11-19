import type { requirementWorkflow } from "./center-contract";

export const steps = [
  { id: "research", label: "收集资料" },
  { id: "organize", label: "整理来源" },
  { id: "directions", label: "比较风格" },
  { id: "design", label: "生成页面与规格" },
  { id: "verify", label: "检查与确认规格" },
  { id: "develop", label: "Codex 开发" },
  { id: "test", label: "运行测试" },
  { id: "accept", label: "走查与验收" },
] as const;

export type Step = typeof steps[number]["id"];
export type ToolStep = Exclude<Step, "accept">;
export type RunStatus = "queued" | "running" | "direction" | "approval" | "acceptance" | "completed" | "failed";
export type Source = { id: string; title: string; url: string; kind: string; observation: string; relevance: string };
export type Research = { brief: { audience: string; task: string; success: string; assumptions: string[] }; sources: Omit<Source, "id">[]; gaps: string[] };
export type Direction = { name: string; promise: string; layout: "list" | "split" | "canvas" | "focus"; palette: string[]; typography: string; rationale: string; tradeoff: string; sourceIds: string[] };
export type Directions = { options: Direction[]; recommendation: string; rationale: string };
export type Design = {
  preview: { title: string; section: string; action: string; items: string[] };
  ui: { title: string; specification: string }[];
  motion: { action: string; feedback: string; transition: string; reducedMotion: string }[];
  acceptance: string[];
  gaps: string[];
};
export type Development = { checkout: string; base: string; tree: string; patchFile: string; changes: string; diff: string; summary: string };
export type TestResult = { command: string[]; exitCode: number; output: string; tree: string };
export type RunSummary = { id: string; documentId: string; documentTitle: string; task: string; status: RunStatus; createdAt: string };
export type WorkflowRun = RunSummary & {
  projectId: string;
  productionChange?: { id: string; title: string; reason: string; goal: string; workflow: typeof requirementWorkflow };
  actorId: string;
  documentUpdatedAt: string;
  inputContent: string;
  style: string;
  materialTypes: string;
  manualDirection: boolean;
  toolIds: Record<ToolStep, string>;
  toolLabels: Record<ToolStep, string>;
  step: Step;
  revision: number;
  startedWith: string;
  lastAction?: { key: string; digest: string };
  leaseUntil?: string;
  workerToken?: string;
  startTimes: Partial<Record<Step, string>>;
  endTimes: Partial<Record<Step, string>>;
  events: { step: Step; at: string; text: string }[];
  research?: Research;
  sources?: Source[];
  directions?: Directions;
  selection?: { name: string; reason: string; by: string };
  design?: Design;
  specHistory?: { design: Design; reason: string; by: string; at: string }[];
  approved?: { by: string; at: string; specHash: string; hashVersion?: 2 };
  development?: Development;
  deliveryAttempts?: { development: Development; test?: TestResult; at: string }[];
  test?: TestResult;
  acceptance?: { by: string; at: string; environment: string; evidence: string; verdict: "pass" | "fail"; reviewMethod: "manual" | "browser-automation"; tree: string };
  error?: string;
};

export type WorkflowOverview = {
  documents: { id: string; title: string }[];
  runs: RunSummary[];
  nextCursor: string | null;
  tools: Record<ToolStep, { id: string; label: string }[]>;
  defaults: Record<ToolStep, string>;
  developmentConfigured: boolean;
};
