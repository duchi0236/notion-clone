import assert from "node:assert/strict";
import test from "node:test";
import { PrismaClient } from "@prisma/client";
import { assertIsolatedDevCycleDatabaseUrl } from "../../src/lib/dev-cycle/isolated-guard.ts";
import {
  addDevArtifactRef,
  addDevCodeRef,
  addDevVerification,
  appendDevCycleEvent,
  createDevCycle,
  getDevCycle,
  listDevCycles,
  recordDevAcceptance,
} from "../../src/lib/dev-cycle/store.ts";
import { DevCycleError } from "../../src/lib/dev-cycle/errors.ts";

const url = assertIsolatedDevCycleDatabaseUrl(process.env.DATABASE_URL).toString();
const prisma = new PrismaClient({ datasources: { db: { url } } });

const SHA = "b57d2da160847787aba01deb22de2183916940d0";
const HASH = "ab".repeat(32);

async function createWorkspace(suffix: string) {
  const user = await prisma.user.create({
    data: { email: `dev-cycle-${suffix}@example.invalid`, name: `Iso ${suffix}` },
  });
  const workspace = await prisma.workspace.create({
    data: {
      name: `iso-${suffix}`,
      ownerId: user.id,
      members: { create: { userId: user.id, role: "OWNER" } },
    },
  });
  return { user, workspace };
}

test.after(async () => {
  await prisma.$disconnect();
});

test("persists a cycle chain and rereads it after reconnect", async () => {
  const { user, workspace } = await createWorkspace("persist");
  const project = await prisma.knowledgeObject.create({
    data: {
      id: "clprojpersist000000000000001",
      type: "PRODUCTION_PROJECT",
      title: "demo project",
      workspaceId: workspace.id,
      properties: { key: "demo" },
    },
  });
  const cycle = await createDevCycle(workspace.id, user.id, {
    title: "侧栏返回保留筛选",
    requirementGoal: "返回上一层时保留筛选和展开状态",
    requirementSourceKind: "USER_REQUEST",
    requirementSourceRef: "local-request",
    productionProjectId: project.id,
  }, { prisma, sourceKind: "EXAMPLE" });
  assert.equal(cycle.sourceKind, "EXAMPLE");
  assert.equal(cycle.verificationStatus, "NOT_RUN");
  assert.equal(cycle.acceptanceStatus, "NOT_SUBMITTED");

  const started = await appendDevCycleEvent(workspace.id, user.id, cycle.id, {
    idempotencyKey: "persist-start",
    kind: "STARTED",
    summary: "开始改侧栏返回",
  }, { prisma, sourceKind: "EXAMPLE", actorType: "IMPORTER" });
  assert.equal(started.replayed, false);
  const replay = await appendDevCycleEvent(workspace.id, user.id, cycle.id, {
    idempotencyKey: "persist-start",
    kind: "STARTED",
    summary: "开始改侧栏返回",
  }, { prisma, sourceKind: "EXAMPLE", actorType: "IMPORTER" });
  assert.equal(replay.replayed, true);
  assert.equal(replay.event.id, started.event.id);

  await assert.rejects(
    () => appendDevCycleEvent(workspace.id, user.id, cycle.id, {
      idempotencyKey: "persist-start",
      kind: "STEP",
      summary: "不同内容",
    }, { prisma, sourceKind: "EXAMPLE" }),
    (error: unknown) => error instanceof DevCycleError && error.code === "IDEMPOTENCY_CONFLICT",
  );

  const codeRef = await addDevCodeRef(workspace.id, cycle.id, {
    kind: "GIT_COMMIT",
    commitSha: SHA,
    branch: "dev/clawnote-unified-20261116",
    sourceKind: "EXAMPLE",
  }, { prisma, sourceKind: "EXAMPLE" });

  const passed = await addDevVerification(workspace.id, user.id, cycle.id, {
    result: "PASSED_IN_SCOPE",
    scope: ["sidebar-back-keeps-filter"],
    summary: "隔离检查通过",
    codeRefId: codeRef.id,
  }, { prisma, sourceKind: "EXAMPLE" });
  assert.equal(passed.verificationStatus, "PASSED_IN_SCOPE");

  const afterPass = await getDevCycle(workspace.id, cycle.id, { prisma });
  assert.equal(afterPass.acceptanceStatus, "NOT_SUBMITTED");
  assert.equal(afterPass.implementationStatus, "IN_PROGRESS");

  await addDevArtifactRef(workspace.id, cycle.id, {
    kind: "SCREENSHOT",
    uri: "file:evidence/example-sidebar.png",
    checksumSha256: HASH,
    verificationId: passed.verification.id,
  }, { prisma, sourceKind: "EXAMPLE" });

  const acceptance = await recordDevAcceptance(workspace.id, user.id, cycle.id, {
    decision: "ACCEPTED",
    reason: "示例验收，仅用于隔离库演示",
  }, { prisma, sourceKind: "EXAMPLE" });
  assert.equal(acceptance.decidedByUserId, user.id);

  await prisma.$disconnect();
  const reread = new PrismaClient({ datasources: { db: { url } } });
  try {
    const listed = await listDevCycles(workspace.id, { prisma: reread });
    assert.equal(listed.some((item) => item.id === cycle.id), true);
    const detail = await getDevCycle(workspace.id, cycle.id, { prisma: reread });
    assert.equal(detail.events.length, 1);
    assert.equal(detail.events[0].sequence, 1);
    assert.equal(detail.codeRefs[0].commitSha, SHA);
    assert.equal(detail.verifications[0].result, "PASSED_IN_SCOPE");
    assert.equal(detail.artifacts[0].verificationId, passed.verification.id);
    assert.equal(detail.acceptances[0].decision, "ACCEPTED");
    assert.equal(detail.acceptanceStatus, "ACCEPTED");
  } finally {
    await reread.$disconnect();
  }
});

test("rejects cross-workspace reads, writes, and parent links", async () => {
  const a = await createWorkspace("a");
  const b = await createWorkspace("b");
  const cycleA = await createDevCycle(a.workspace.id, a.user.id, {
    title: "A轮次",
    requirementGoal: "工作空间A的目标",
    requirementSourceKind: "EXAMPLE",
  }, { prisma, sourceKind: "EXAMPLE" });

  await assert.rejects(
    () => getDevCycle(b.workspace.id, cycleA.id, { prisma }),
    (error: unknown) => error instanceof DevCycleError && error.status === 404,
  );
  await assert.rejects(
    () => appendDevCycleEvent(b.workspace.id, b.user.id, cycleA.id, {
      idempotencyKey: "cross",
      kind: "NOTE",
      summary: "should fail",
    }, { prisma, sourceKind: "EXAMPLE" }),
    (error: unknown) => error instanceof DevCycleError && error.status === 404,
  );
  await assert.rejects(
    () => createDevCycle(b.workspace.id, b.user.id, {
      title: "跨空间上一轮",
      requirementGoal: "不应成功",
      requirementSourceKind: "EXAMPLE",
      parentCycleId: cycleA.id,
      relationKind: "CONTINUATION",
    }, { prisma, sourceKind: "EXAMPLE" }),
    (error: unknown) => error instanceof DevCycleError && error.code === "PARENT_CYCLE_NOT_FOUND",
  );
  await assert.rejects(
    () => createDevCycle(a.workspace.id, a.user.id, {
      title: "假项目",
      requirementGoal: "不应绑定他处项目",
      requirementSourceKind: "EXAMPLE",
      productionProjectId: "clprojdoesnotexist00000000001",
    }, { prisma, sourceKind: "EXAMPLE" }),
    (error: unknown) => error instanceof DevCycleError && error.code === "PRODUCTION_PROJECT_NOT_FOUND",
  );
});

test("does not accept a forged observer source or acceptor via the store", async () => {
  const { user, workspace } = await createWorkspace("forge");
  const cycle = await createDevCycle(workspace.id, user.id, {
    title: "防伪",
    requirementGoal: "客户端不能伪装来源或验收人",
    requirementSourceKind: "EXAMPLE",
  }, { prisma, sourceKind: "EXAMPLE" });
  await assert.rejects(
    () => appendDevCycleEvent(workspace.id, user.id, cycle.id, {
      idempotencyKey: "obs",
      kind: "STEP",
      summary: "no",
      sourceKind: "OBSERVED",
    }, { prisma, sourceKind: "EXAMPLE" }),
    /不得伪装OBSERVED/,
  );
  await assert.rejects(
    () => recordDevAcceptance(workspace.id, user.id, cycle.id, {
      decision: "ACCEPTED",
      reason: "伪造验收人",
      decidedByUserId: "someone-else",
    }, { prisma, sourceKind: "EXAMPLE" }),
    /不能由客户端指定/,
  );
});
