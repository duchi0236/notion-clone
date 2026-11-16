/** Versioned contract for development-cycle records. Bump when stored shapes change. */
export const DEV_CYCLE_CONTRACT_VERSION = "1" as const;
export type DevCycleContractVersion = typeof DEV_CYCLE_CONTRACT_VERSION;

export const DEV_SOURCE_KINDS = ["DECLARED", "IMPORTED", "EXAMPLE"] as const;
export type DevSourceKind = (typeof DEV_SOURCE_KINDS)[number];

/** Reserved for a future server-side observer. Clients may not set this. */
export const DEV_OBSERVED_SOURCE = "OBSERVED" as const;

export const DEV_REQUIREMENT_SOURCE_KINDS = ["USER_REQUEST", "IMPORTED", "EXAMPLE"] as const;
export type DevRequirementSourceKind = (typeof DEV_REQUIREMENT_SOURCE_KINDS)[number];

export const DEV_RELATION_KINDS = ["CONTINUATION", "ATTEMPT", "MERGED"] as const;
export type DevRelationKind = (typeof DEV_RELATION_KINDS)[number];

export const DEV_IMPLEMENTATION_STATUSES = ["NOT_STARTED", "IN_PROGRESS", "IMPLEMENTED", "REWORK"] as const;
export type DevImplementationStatus = (typeof DEV_IMPLEMENTATION_STATUSES)[number];

export const DEV_VERIFICATION_STATUSES = ["NOT_RUN", "PASSED_IN_SCOPE", "FAILED", "ERROR", "EVIDENCE_STALE", "UNKNOWN"] as const;
export type DevVerificationStatus = (typeof DEV_VERIFICATION_STATUSES)[number];

export const DEV_ACCEPTANCE_STATUSES = ["NOT_SUBMITTED", "PENDING", "ACCEPTED", "REJECTED"] as const;
export type DevAcceptanceStatus = (typeof DEV_ACCEPTANCE_STATUSES)[number];

export const DEV_DELIVERY_STATUSES = ["NOT_DEPLOYED", "LOCAL_PREVIEW", "TEST", "PRODUCTION"] as const;
export type DevDeliveryStatus = (typeof DEV_DELIVERY_STATUSES)[number];

export const DEV_EVENT_KINDS = ["STARTED", "STEP", "PAUSED", "FAILED", "RETRIED", "COMPLETED", "NOTE"] as const;
export type DevEventKind = (typeof DEV_EVENT_KINDS)[number];

export const DEV_ACTOR_TYPES = ["USER", "AGENT", "SYSTEM", "IMPORTER"] as const;
export type DevActorType = (typeof DEV_ACTOR_TYPES)[number];

export const DEV_CODE_REF_KINDS = ["GIT_COMMIT", "GIT_WORKTREE", "WORKSPACE_SNAPSHOT", "NONE_RECORDED"] as const;
export type DevCodeRefKind = (typeof DEV_CODE_REF_KINDS)[number];

export const DEV_ARTIFACT_KINDS = ["SCREENSHOT", "BUILD", "LOG", "REPORT", "PREVIEW"] as const;
export type DevArtifactKind = (typeof DEV_ARTIFACT_KINDS)[number];

export const DEV_ACCEPTANCE_DECISIONS = ["ACCEPTED", "REJECTED"] as const;
export type DevAcceptanceDecision = (typeof DEV_ACCEPTANCE_DECISIONS)[number];

export const DEV_SUMMARY_MAX = 500;
export const DEV_TITLE_MAX = 200;
export const DEV_GOAL_MAX = 2000;
export const DEV_REASON_MAX = 2000;
export const DEV_REF_MAX = 200;
export const DEV_URI_MAX = 1000;
export const DEV_SCOPE_MAX = 50;
export const DEV_IDEMPOTENCY_MAX = 120;

const COMMIT_SHA = /^[0-9a-f]{40}([0-9a-f]{24})?$/i;
const SNAPSHOT_HASH = /^[0-9a-f]{64}$/i;
const CUIDISH = /^[a-z0-9_-]{1,64}$/i;

export function isDevSourceKind(value: unknown): value is DevSourceKind {
  return typeof value === "string" && (DEV_SOURCE_KINDS as readonly string[]).includes(value);
}

export function isObservedSource(value: unknown): boolean {
  return value === DEV_OBSERVED_SOURCE;
}

function inList<T extends string>(value: unknown, list: readonly T[], name: string): T {
  if (typeof value !== "string" || !(list as readonly string[]).includes(value)) {
    throw new Error(`${name}无效`);
  }
  return value as T;
}

export function requireText(value: unknown, name: string, max: number): string {
  if (typeof value !== "string") throw new Error(`${name}必须是文本`);
  const text = value.trim();
  if (!text) throw new Error(`${name}不能为空`);
  if (text.length > max) throw new Error(`${name}最多${max}个字符`);
  if (/[\u0000-\u0008\u000B\u000C\u000E-\u001F]/.test(text)) throw new Error(`${name}含非法控制字符`);
  return text;
}

export function optionalText(value: unknown, name: string, max: number): string | null {
  if (value === undefined || value === null || value === "") return null;
  return requireText(value, name, max);
}

export function requireIsoTime(value: unknown, name: string): Date {
  if (typeof value !== "string" && !(value instanceof Date)) throw new Error(`${name}必须是时间`);
  const date = value instanceof Date ? value : new Date(value);
  if (!Number.isFinite(date.getTime())) throw new Error(`${name}不是有效时间`);
  return date;
}

export function optionalIsoTime(value: unknown, name: string): Date | null {
  if (value === undefined || value === null || value === "") return null;
  return requireIsoTime(value, name);
}

export function requireId(value: unknown, name: string): string {
  const text = requireText(value, name, 64);
  if (!CUIDISH.test(text)) throw new Error(`${name}格式无效`);
  return text;
}

export function optionalId(value: unknown, name: string): string | null {
  if (value === undefined || value === null || value === "") return null;
  return requireId(value, name);
}

export function normalizeCommitSha(value: unknown): string {
  const text = requireText(value, "commitSha", 64).toLowerCase();
  if (!COMMIT_SHA.test(text)) throw new Error("commitSha必须是40或64位十六进制Git对象名，不能用自由文本代替");
  return text;
}

export function normalizeSnapshotHash(value: unknown): string {
  const text = requireText(value, "snapshotHash", 64).toLowerCase();
  if (!SNAPSHOT_HASH.test(text)) throw new Error("snapshotHash必须是64位十六进制摘要");
  return text;
}

export function normalizeScope(value: unknown): string[] {
  if (value === undefined || value === null) return [];
  if (!Array.isArray(value) || value.length > DEV_SCOPE_MAX) throw new Error("验证范围无效");
  const items = value.map((item, index) => requireText(item, `scope[${index}]`, 200));
  if (new Set(items).size !== items.length) throw new Error("验证范围含重复项");
  return items;
}

export function parseSourceKind(value: unknown, fallback: DevSourceKind): DevSourceKind {
  if (isObservedSource(value)) {
    throw new Error("不能把来源标记为已观测；本接口不采集实时Git或任务，客户端不得伪装OBSERVED");
  }
  if (value === undefined || value === null || value === "") return fallback;
  if (!isDevSourceKind(value)) throw new Error("来源类型无效，只允许DECLARED、IMPORTED或EXAMPLE");
  return value;
}

export function parseRequirementSourceKind(value: unknown): DevRequirementSourceKind {
  if (isObservedSource(value)) throw new Error("需求来源不能伪装为已观测");
  return inList(value ?? "USER_REQUEST", DEV_REQUIREMENT_SOURCE_KINDS, "需求来源");
}

export type ParsedCodeRefInput = {
  kind: DevCodeRefKind;
  sourceKind: DevSourceKind;
  branch: string | null;
  commitSha: string | null;
  dirty: boolean;
  detached: boolean;
  worktreeRoot: string | null;
  snapshotHash: string | null;
  observedAt: Date | null;
  notes: string | null;
};

export function parseCodeRefInput(body: Record<string, unknown>, defaultSource: DevSourceKind): ParsedCodeRefInput {
  const kind = inList(body.kind, DEV_CODE_REF_KINDS, "代码引用类型");
  const sourceKind = parseSourceKind(body.sourceKind, defaultSource);
  const branch = optionalText(body.branch, "branch", DEV_REF_MAX);
  const worktreeRoot = optionalText(body.worktreeRoot, "worktreeRoot", DEV_URI_MAX);
  const notes = optionalText(body.notes, "notes", DEV_SUMMARY_MAX);
  const observedAt = optionalIsoTime(body.observedAt, "observedAt");
  if (body.dirty !== undefined && typeof body.dirty !== "boolean") throw new Error("dirty必须是布尔值");
  const dirty = body.dirty === undefined ? false : body.dirty === true;
  if (body.detached !== undefined && typeof body.detached !== "boolean") throw new Error("detached必须是布尔值");
  const detached = body.detached === undefined ? false : body.detached === true;
  const commitSha = body.commitSha == null || body.commitSha === "" ? null : normalizeCommitSha(body.commitSha);
  const snapshotHash = body.snapshotHash == null || body.snapshotHash === "" ? null : normalizeSnapshotHash(body.snapshotHash);

  if (kind === "GIT_COMMIT") {
    if (!commitSha) throw new Error("GIT_COMMIT必须提供commitSha，不能只用说明文字表示提交");
    if (dirty) throw new Error("已记录的提交引用不能同时标为dirty；工作区未提交改动请使用GIT_WORKTREE");
    if (snapshotHash) throw new Error("GIT_COMMIT不能同时带工作区快照摘要");
  } else if (kind === "GIT_WORKTREE") {
    if (!branch && !commitSha && !worktreeRoot) throw new Error("GIT_WORKTREE至少要有分支、HEAD提交或工作区路径之一，且须显式记录dirty");
    if (body.dirty === undefined) throw new Error("GIT_WORKTREE必须显式提供dirty，不能用缺省值假装工作区是干净的");
    if (snapshotHash) throw new Error("工作区快照请使用WORKSPACE_SNAPSHOT，不要填进Git引用");
  } else if (kind === "WORKSPACE_SNAPSHOT") {
    if (!snapshotHash) throw new Error("WORKSPACE_SNAPSHOT必须提供snapshotHash");
    if (commitSha || branch || detached) throw new Error("工作区快照不能附带Git提交或分支，以免伪装成Git关系");
  } else if (kind === "NONE_RECORDED") {
    if (commitSha || branch || snapshotHash || worktreeRoot || dirty || detached) {
      throw new Error("NONE_RECORDED表示尚未记录代码来源，不能同时填写Git或快照字段");
    }
  }
  return { kind, sourceKind, branch, commitSha, dirty, detached, worktreeRoot, snapshotHash, observedAt, notes };
}

export type CreateCycleInput = {
  title: string;
  requirementGoal: string;
  requirementSourceKind: DevRequirementSourceKind;
  requirementSourceRef: string | null;
  productionProjectId: string | null;
  parentCycleId: string | null;
  relationKind: DevRelationKind | null;
  sourceKind: DevSourceKind;
};

export function parseCreateCycleInput(body: Record<string, unknown>, defaultSource: DevSourceKind): CreateCycleInput {
  const parentCycleId = optionalId(body.parentCycleId, "parentCycleId");
  const relationKind = body.relationKind == null || body.relationKind === ""
    ? null
    : inList(body.relationKind, DEV_RELATION_KINDS, "关系类型");
  if (parentCycleId && !relationKind) throw new Error("指定上一轮时必须说明关系是继续、尝试还是合入");
  if (!parentCycleId && relationKind) throw new Error("没有上一轮时不能填写关系类型");
  return {
    title: requireText(body.title, "title", DEV_TITLE_MAX),
    requirementGoal: requireText(body.requirementGoal, "requirementGoal", DEV_GOAL_MAX),
    requirementSourceKind: parseRequirementSourceKind(body.requirementSourceKind),
    requirementSourceRef: optionalText(body.requirementSourceRef, "requirementSourceRef", DEV_REF_MAX),
    productionProjectId: optionalId(body.productionProjectId, "productionProjectId"),
    parentCycleId,
    relationKind,
    sourceKind: parseSourceKind(body.sourceKind, defaultSource),
  };
}

export type AppendEventInput = {
  idempotencyKey: string;
  kind: DevEventKind;
  status: string | null;
  summary: string;
  occurredAt: Date | null;
  sourceKind: DevSourceKind;
};

export function parseAppendEventInput(body: Record<string, unknown>, defaultSource: DevSourceKind): AppendEventInput {
  return {
    idempotencyKey: requireText(body.idempotencyKey, "idempotencyKey", DEV_IDEMPOTENCY_MAX),
    kind: inList(body.kind, DEV_EVENT_KINDS, "事件类型"),
    status: optionalText(body.status, "status", 40),
    summary: requireText(body.summary, "summary", DEV_SUMMARY_MAX),
    occurredAt: optionalIsoTime(body.occurredAt, "occurredAt"),
    sourceKind: parseSourceKind(body.sourceKind, defaultSource),
  };
}

export type VerificationInput = {
  result: DevVerificationStatus;
  scope: string[];
  summary: string;
  reportRef: string | null;
  codeRefId: string | null;
  sourceKind: DevSourceKind;
};

export function parseVerificationInput(body: Record<string, unknown>, defaultSource: DevSourceKind): VerificationInput {
  const result = inList(body.result, DEV_VERIFICATION_STATUSES, "验证结果");
  if (result === "PASSED_IN_SCOPE" && normalizeScope(body.scope).length === 0) {
    throw new Error("范围内通过必须提供验证范围，缺失范围不能当作通过");
  }
  return {
    result,
    scope: normalizeScope(body.scope),
    summary: requireText(body.summary, "summary", DEV_SUMMARY_MAX),
    reportRef: optionalText(body.reportRef, "reportRef", DEV_URI_MAX),
    codeRefId: optionalId(body.codeRefId, "codeRefId"),
    sourceKind: parseSourceKind(body.sourceKind, defaultSource),
  };
}

export type ArtifactInput = {
  kind: DevArtifactKind;
  uri: string;
  checksumSha256: string | null;
  contentType: string | null;
  capturedAt: Date | null;
  environment: string | null;
  verificationId: string | null;
  sourceKind: DevSourceKind;
};

export function parseArtifactInput(body: Record<string, unknown>, defaultSource: DevSourceKind): ArtifactInput {
  const uri = requireText(body.uri, "uri", DEV_URI_MAX);
  if (/^data:/i.test(uri)) throw new Error("产物只保存引用，不能提交data URL或文件正文");
  if (typeof body.content === "string" || typeof body.blob === "string" || typeof body.bytes === "string") {
    throw new Error("产物只保存引用，不能提交文件正文");
  }
  return {
    kind: inList(body.kind, DEV_ARTIFACT_KINDS, "产物类型"),
    uri,
    checksumSha256: body.checksumSha256 == null || body.checksumSha256 === "" ? null : normalizeSnapshotHash(body.checksumSha256),
    contentType: optionalText(body.contentType, "contentType", 100),
    capturedAt: optionalIsoTime(body.capturedAt, "capturedAt"),
    environment: optionalText(body.environment, "environment", DEV_REF_MAX),
    verificationId: optionalId(body.verificationId, "verificationId"),
    sourceKind: parseSourceKind(body.sourceKind, defaultSource),
  };
}

export type AcceptanceInput = {
  decision: DevAcceptanceDecision;
  reason: string;
};

export function parseAcceptanceInput(body: Record<string, unknown>): AcceptanceInput {
  if (body.decidedBy || body.decidedByUserId || body.actorId || body.userId) {
    throw new Error("验收人由登录会话确定，不能由客户端指定");
  }
  return {
    decision: inList(body.decision, DEV_ACCEPTANCE_DECISIONS, "验收决定"),
    reason: requireText(body.reason, "reason", DEV_REASON_MAX),
  };
}
