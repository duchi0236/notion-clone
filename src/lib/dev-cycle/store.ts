import { createHash } from "node:crypto";
import type { Prisma, PrismaClient } from "@prisma/client";
import { prisma as defaultPrisma } from "../prisma.ts";
import {
  DEV_CYCLE_CONTRACT_VERSION,
  parseAcceptanceInput,
  parseAppendEventInput,
  parseArtifactInput,
  parseCodeRefInput,
  parseCreateCycleInput,
  parseVerificationInput,
  type DevActorType,
  type DevSourceKind,
} from "./contract.ts";
import { DevCycleError } from "./errors.ts";
import { assertNoForbiddenKeys, devCycleLog, redactSecrets, sanitizeSummary } from "./sanitize.ts";
import {
  deriveVerificationStatus,
  implementationAfterAcceptance,
  implementationAfterEvent,
} from "./state.ts";

export type Db = PrismaClient | Prisma.TransactionClient;

function wrap(error: unknown): never {
  if (error instanceof DevCycleError) throw error;
  if (error instanceof Error) throw new DevCycleError(error.message, 400, "INVALID_DEV_CYCLE_INPUT");
  throw new DevCycleError("无效的开发轮次请求");
}

function asObject(body: unknown): Record<string, unknown> {
  if (!body || typeof body !== "object" || Array.isArray(body)) {
    throw new DevCycleError("请求体必须是对象");
  }
  return body as Record<string, unknown>;
}

function hashPayload(value: unknown): string {
  return createHash("sha256").update(JSON.stringify(value)).digest("hex");
}

function assertNoSpoofedIdentity(body: Record<string, unknown>): void {
  const forbidden = [
    "actorId", "actorType", "createdBy", "createdByUserId", "decidedBy",
    "decidedByUserId", "recordedBy", "recordedByUserId", "collector",
    "observedBy", "workspaceId",
  ];
  for (const key of forbidden) {
    if (body[key] !== undefined) {
      throw new DevCycleError("调用者身份、工作空间和来源采集方由服务端确定，不能由客户端指定", 403, "IDENTITY_FORGERY");
    }
  }
}

async function requireCycle(db: Db, workspaceId: string, cycleId: string) {
  const cycle = await db.devCycle.findFirst({ where: { id: cycleId, workspaceId } });
  if (!cycle) throw new DevCycleError("开发轮次不存在或不属于此工作空间", 404, "RESOURCE_NOT_FOUND");
  return cycle;
}

async function lockCycle(db: Prisma.TransactionClient, workspaceId: string, cycleId: string) {
  const rows = await db.$queryRaw<{ id: string }[]>`
    SELECT id FROM "DevCycle" WHERE id = ${cycleId} AND "workspaceId" = ${workspaceId} FOR UPDATE
  `;
  if (rows.length === 0) throw new DevCycleError("开发轮次不存在或不属于此工作空间", 404, "RESOURCE_NOT_FOUND");
}

async function assertProductionProject(db: Db, workspaceId: string, projectId: string) {
  const row = await db.knowledgeObject.findFirst({
    where: { id: projectId, workspaceId, type: "PRODUCTION_PROJECT" },
    select: { id: true },
  });
  if (!row) throw new DevCycleError("生产记录项目不存在或不属于此工作空间", 404, "PRODUCTION_PROJECT_NOT_FOUND");
}

async function refreshVerificationStatus(db: Db, workspaceId: string, cycleId: string) {
  const records = await db.devVerification.findMany({
    where: { workspaceId, cycleId },
    select: { result: true },
    orderBy: { recordedAt: "asc" },
  });
  const verificationStatus = deriveVerificationStatus(
    records.map((item) => ({ result: item.result as import("./contract.ts").DevVerificationStatus })),
  );
  await db.devCycle.update({
    where: { id: cycleId },
    data: { verificationStatus },
  });
  return verificationStatus;
}

export async function createDevCycle(
  workspaceId: string,
  actorUserId: string,
  rawBody: unknown,
  options?: { sourceKind?: DevSourceKind; prisma?: PrismaClient },
) {
  try {
    const body = asObject(rawBody);
    assertNoForbiddenKeys(body);
    assertNoSpoofedIdentity(body);
    const input = parseCreateCycleInput(body, options?.sourceKind ?? "DECLARED");
    input.requirementGoal = redactSecrets(input.requirementGoal);
    const db = options?.prisma ?? defaultPrisma;
    if (input.productionProjectId) await assertProductionProject(db, workspaceId, input.productionProjectId);
    if (input.parentCycleId) {
      const parent = await db.devCycle.findFirst({ where: { id: input.parentCycleId, workspaceId }, select: { id: true } });
      if (!parent) throw new DevCycleError("上一轮不存在或不属于此工作空间", 404, "PARENT_CYCLE_NOT_FOUND");
    }
    const cycle = await db.devCycle.create({
      data: {
        contractVersion: DEV_CYCLE_CONTRACT_VERSION,
        workspaceId,
        productionProjectId: input.productionProjectId,
        title: input.title,
        requirementGoal: input.requirementGoal,
        requirementSourceKind: input.requirementSourceKind,
        requirementSourceRef: input.requirementSourceRef,
        parentCycleId: input.parentCycleId,
        relationKind: input.relationKind,
        implementationStatus: "NOT_STARTED",
        verificationStatus: "NOT_RUN",
        acceptanceStatus: "NOT_SUBMITTED",
        deliveryStatus: "NOT_DEPLOYED",
        sourceKind: input.sourceKind,
        createdByUserId: actorUserId,
      },
    });
    devCycleLog("cycle.created", { workspaceId, cycleId: cycle.id, sourceKind: cycle.sourceKind });
    return cycle;
  } catch (error) {
    wrap(error);
  }
}

export async function listDevCycles(workspaceId: string, options?: { prisma?: PrismaClient }) {
  const db = options?.prisma ?? defaultPrisma;
  const cycles = await db.devCycle.findMany({
    where: { workspaceId },
    orderBy: [{ updatedAt: "desc" }, { id: "desc" }],
    include: {
      _count: { select: { events: true, codeRefs: true, verifications: true, acceptances: true, artifacts: true } },
    },
  });
  return cycles;
}

export async function getDevCycle(workspaceId: string, cycleId: string, options?: { prisma?: PrismaClient }) {
  const db = options?.prisma ?? defaultPrisma;
  const cycle = await db.devCycle.findFirst({
    where: { id: cycleId, workspaceId },
    include: {
      events: { orderBy: { sequence: "asc" } },
      codeRefs: { orderBy: { recordedAt: "asc" } },
      verifications: { orderBy: { recordedAt: "asc" } },
      artifacts: { orderBy: { recordedAt: "asc" } },
      acceptances: { orderBy: { decidedAt: "asc" } },
    },
  });
  if (!cycle) throw new DevCycleError("开发轮次不存在或不属于此工作空间", 404, "RESOURCE_NOT_FOUND");
  return cycle;
}

export async function appendDevCycleEvent(
  workspaceId: string,
  actorUserId: string,
  cycleId: string,
  rawBody: unknown,
  options?: { sourceKind?: DevSourceKind; actorType?: DevActorType; prisma?: PrismaClient },
) {
  try {
    const body = asObject(rawBody);
    assertNoForbiddenKeys(body);
    assertNoSpoofedIdentity(body);
    const sourceKind = options?.sourceKind ?? "DECLARED";
    const input = parseAppendEventInput(body, sourceKind);
    input.summary = sanitizeSummary(input.summary);
    const payloadHash = hashPayload({
      cycleId,
      kind: input.kind,
      status: input.status,
      summary: input.summary,
      occurredAt: input.occurredAt?.toISOString() ?? null,
      sourceKind: input.sourceKind,
    });
    const db = options?.prisma ?? defaultPrisma;
    try {
      return await db.$transaction(async (tx) => {
        await lockCycle(tx, workspaceId, cycleId);
        const existing = await tx.devCycleEvent.findFirst({ where: { workspaceId, idempotencyKey: input.idempotencyKey } });
        if (existing) {
          if (existing.cycleId !== cycleId || existing.payloadHash !== payloadHash) {
            throw new DevCycleError("同一幂等键已用于不同事件", 409, "IDEMPOTENCY_CONFLICT");
          }
          devCycleLog("event.replayed", { workspaceId, cycleId, id: existing.id, kind: existing.kind, replayed: true });
          return { replayed: true, event: existing };
        }
        const cycle = await requireCycle(tx, workspaceId, cycleId);
        const last = await tx.devCycleEvent.findFirst({
          where: { cycleId, workspaceId },
          orderBy: { sequence: "desc" },
          select: { sequence: true },
        });
        const event = await tx.devCycleEvent.create({
          data: {
            workspaceId,
            cycleId,
            idempotencyKey: input.idempotencyKey,
            payloadHash,
            sequence: (last?.sequence ?? 0) + 1,
            occurredAt: input.occurredAt ?? new Date(),
            kind: input.kind,
            status: input.status,
            summary: input.summary,
            actorType: options?.actorType ?? "USER",
            actorId: actorUserId,
            sourceKind: input.sourceKind,
          },
        });
        const implementationStatus = implementationAfterEvent(cycle.implementationStatus as "NOT_STARTED", input.kind);
        if (implementationStatus !== cycle.implementationStatus) {
          await tx.devCycle.update({ where: { id: cycleId }, data: { implementationStatus } });
        }
        devCycleLog("event.appended", { workspaceId, cycleId, id: event.id, kind: event.kind, sourceKind: event.sourceKind });
        return { replayed: false, event };
      });
    } catch (error) {
      if (error instanceof DevCycleError) throw error;
      if ((error as { code?: string }).code === "P2002") {
        const existing = await db.devCycleEvent.findFirst({ where: { workspaceId, idempotencyKey: input.idempotencyKey } });
        if (existing && existing.cycleId === cycleId && existing.payloadHash === payloadHash) {
          return { replayed: true, event: existing };
        }
        throw new DevCycleError("同一幂等键已用于不同事件", 409, "IDEMPOTENCY_CONFLICT");
      }
      throw error;
    }
  } catch (error) {
    wrap(error);
  }
}

export async function addDevCodeRef(
  workspaceId: string,
  cycleId: string,
  rawBody: unknown,
  options?: { sourceKind?: DevSourceKind; prisma?: PrismaClient },
) {
  try {
    const body = asObject(rawBody);
    assertNoForbiddenKeys(body);
    assertNoSpoofedIdentity(body);
    const input = parseCodeRefInput(body, options?.sourceKind ?? "DECLARED");
    if (input.notes) input.notes = redactSecrets(input.notes);
    const db = options?.prisma ?? defaultPrisma;
    await requireCycle(db, workspaceId, cycleId);
    const ref = await db.devCodeRef.create({
      data: {
        workspaceId,
        cycleId,
        kind: input.kind,
        sourceKind: input.sourceKind,
        branch: input.branch,
        commitSha: input.commitSha,
        dirty: input.dirty,
        detached: input.detached,
        worktreeRoot: input.worktreeRoot,
        snapshotHash: input.snapshotHash,
        observedAt: input.observedAt,
        notes: input.notes,
      },
    });
    devCycleLog("code-ref.added", { workspaceId, cycleId, id: ref.id, kind: ref.kind, sourceKind: ref.sourceKind });
    return ref;
  } catch (error) {
    wrap(error);
  }
}

export async function addDevVerification(
  workspaceId: string,
  actorUserId: string,
  cycleId: string,
  rawBody: unknown,
  options?: { sourceKind?: DevSourceKind; prisma?: PrismaClient },
) {
  try {
    const body = asObject(rawBody);
    assertNoForbiddenKeys(body);
    assertNoSpoofedIdentity(body);
    const input = parseVerificationInput(body, options?.sourceKind ?? "DECLARED");
    input.summary = sanitizeSummary(input.summary);
    const db = options?.prisma ?? defaultPrisma;
    return await db.$transaction(async (tx) => {
      await lockCycle(tx, workspaceId, cycleId);
      if (input.codeRefId) {
        const codeRef = await tx.devCodeRef.findFirst({ where: { id: input.codeRefId, workspaceId, cycleId } });
        if (!codeRef) throw new DevCycleError("代码引用不存在或不属于此开发轮次", 404, "CODE_REF_NOT_FOUND");
      }
      const verification = await tx.devVerification.create({
        data: {
          workspaceId,
          cycleId,
          codeRefId: input.codeRefId,
          sourceKind: input.sourceKind,
          result: input.result,
          scope: input.scope,
          summary: input.summary,
          reportRef: input.reportRef,
          recordedByUserId: actorUserId,
        },
      });
      const verificationStatus = await refreshVerificationStatus(tx, workspaceId, cycleId);
      devCycleLog("verification.added", {
        workspaceId, cycleId, id: verification.id, result: verification.result, sourceKind: verification.sourceKind,
      });
      return { verification, verificationStatus };
    });
  } catch (error) {
    wrap(error);
  }
}

export async function addDevArtifactRef(
  workspaceId: string,
  cycleId: string,
  rawBody: unknown,
  options?: { sourceKind?: DevSourceKind; prisma?: PrismaClient },
) {
  try {
    const body = asObject(rawBody);
    assertNoForbiddenKeys(body);
    assertNoSpoofedIdentity(body);
    const input = parseArtifactInput(body, options?.sourceKind ?? "DECLARED");
    const db = options?.prisma ?? defaultPrisma;
    await requireCycle(db, workspaceId, cycleId);
    if (input.verificationId) {
      const verification = await db.devVerification.findFirst({
        where: { id: input.verificationId, workspaceId, cycleId },
        select: { id: true },
      });
      if (!verification) throw new DevCycleError("验证记录不存在或不属于此开发轮次", 404, "VERIFICATION_NOT_FOUND");
    }
    const artifact = await db.devArtifactRef.create({
      data: {
        workspaceId,
        cycleId,
        verificationId: input.verificationId,
        kind: input.kind,
        uri: input.uri,
        checksumSha256: input.checksumSha256,
        contentType: input.contentType,
        capturedAt: input.capturedAt,
        environment: input.environment,
        sourceKind: input.sourceKind,
      },
    });
    devCycleLog("artifact.added", { workspaceId, cycleId, id: artifact.id, kind: artifact.kind, sourceKind: artifact.sourceKind });
    return artifact;
  } catch (error) {
    wrap(error);
  }
}

export async function recordDevAcceptance(
  workspaceId: string,
  actorUserId: string,
  cycleId: string,
  rawBody: unknown,
  options?: { sourceKind?: DevSourceKind; prisma?: PrismaClient },
) {
  try {
    const body = asObject(rawBody);
    assertNoForbiddenKeys(body);
    assertNoSpoofedIdentity(body);
    const input = parseAcceptanceInput(body);
    input.reason = redactSecrets(input.reason);
    const sourceKind = options?.sourceKind ?? "DECLARED";
    const db = options?.prisma ?? defaultPrisma;
    return await db.$transaction(async (tx) => {
      await lockCycle(tx, workspaceId, cycleId);
      const cycle = await requireCycle(tx, workspaceId, cycleId);
      const acceptance = await tx.devAcceptance.create({
        data: {
          workspaceId,
          cycleId,
          decision: input.decision,
          reason: input.reason,
          decidedByUserId: actorUserId,
          sourceKind,
        },
      });
      await tx.devCycle.update({
        where: { id: cycleId },
        data: {
          acceptanceStatus: input.decision,
          implementationStatus: implementationAfterAcceptance(
            cycle.implementationStatus as "NOT_STARTED",
            input.decision,
          ),
        },
      });
      devCycleLog("acceptance.recorded", {
        workspaceId, cycleId, id: acceptance.id, result: acceptance.decision, sourceKind,
      });
      return acceptance;
    });
  } catch (error) {
    wrap(error);
  }
}
