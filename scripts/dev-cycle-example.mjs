/**
 * EXAMPLE-only importer for development-cycle storage.
 * Requires an isolated database (CLAWNOTE_DEV_CYCLE_ISOLATED_DB=1).
 * Never writes to a real business database.
 */
import { PrismaClient } from "@prisma/client";
import { assertIsolatedDevCycleDatabaseUrl } from "../src/lib/dev-cycle/isolated-guard.ts";
import {
  addDevArtifactRef,
  addDevCodeRef,
  addDevVerification,
  appendDevCycleEvent,
  createDevCycle,
  getDevCycle,
  recordDevAcceptance,
} from "../src/lib/dev-cycle/store.ts";

const url = assertIsolatedDevCycleDatabaseUrl(process.env.DATABASE_URL).toString();
const prisma = new PrismaClient({ datasources: { db: { url } } });
const SHA = "b57d2da160847787aba01deb22de2183916940d0";
const HASH = "ab".repeat(32);

try {
  const user = await prisma.user.create({
    data: { email: `dev-cycle-example-${Date.now()}@example.invalid`, name: "Example Importer" },
  });
  const workspace = await prisma.workspace.create({
    data: {
      name: "example-dev-cycle",
      ownerId: user.id,
      members: { create: { userId: user.id, role: "OWNER" } },
    },
  });

  const first = await createDevCycle(workspace.id, user.id, {
    title: "示例：侧栏返回保留筛选",
    requirementGoal: "这是example数据，不是真实验收。返回文档上一层时保留筛选。",
    requirementSourceKind: "EXAMPLE",
    requirementSourceRef: "example-script",
  }, { prisma, sourceKind: "EXAMPLE" });

  await appendDevCycleEvent(workspace.id, user.id, first.id, {
    idempotencyKey: `example-start-${first.id}`,
    kind: "STARTED",
    summary: "示例导入：开始第一轮",
  }, { prisma, sourceKind: "EXAMPLE", actorType: "IMPORTER" });

  const codeRef = await addDevCodeRef(workspace.id, first.id, {
    kind: "GIT_COMMIT",
    commitSha: SHA,
    branch: "dev/clawnote-unified-20261116",
  }, { prisma, sourceKind: "EXAMPLE" });

  await appendDevCycleEvent(workspace.id, user.id, first.id, {
    idempotencyKey: `example-complete-${first.id}`,
    kind: "COMPLETED",
    summary: "示例导入：实现完成（仍不是人工验收）",
  }, { prisma, sourceKind: "EXAMPLE", actorType: "IMPORTER" });

  const verification = await addDevVerification(workspace.id, user.id, first.id, {
    result: "PASSED_IN_SCOPE",
    scope: ["example-sidebar-back"],
    summary: "示例测试范围内通过",
    codeRefId: codeRef.id,
  }, { prisma, sourceKind: "EXAMPLE" });

  await addDevArtifactRef(workspace.id, first.id, {
    kind: "REPORT",
    uri: "file:docs/DEV-CYCLE-STORAGE.md",
    checksumSha256: HASH,
    verificationId: verification.verification.id,
  }, { prisma, sourceKind: "EXAMPLE" });

  await recordDevAcceptance(workspace.id, user.id, first.id, {
    decision: "ACCEPTED",
    reason: "示例验收决定，仅用于说明数据如何串联，不能当作真实产品验收。",
  }, { prisma, sourceKind: "EXAMPLE" });

  const second = await createDevCycle(workspace.id, user.id, {
    title: "示例：继续处理遗留间距",
    requirementGoal: "这是example数据。在上一轮之后继续修文档页间距。",
    requirementSourceKind: "EXAMPLE",
    parentCycleId: first.id,
    relationKind: "CONTINUATION",
  }, { prisma, sourceKind: "EXAMPLE" });

  await addDevCodeRef(workspace.id, second.id, {
    kind: "GIT_WORKTREE",
    branch: "dev/clawnote-unified-20261116",
    commitSha: SHA,
    dirty: true,
  }, { prisma, sourceKind: "EXAMPLE" });

  const detail = await getDevCycle(workspace.id, first.id, { prisma });
  console.log(JSON.stringify({
    label: "EXAMPLE_ONLY",
    workspaceId: workspace.id,
    firstCycle: {
      id: detail.id,
      title: detail.title,
      implementationStatus: detail.implementationStatus,
      verificationStatus: detail.verificationStatus,
      acceptanceStatus: detail.acceptanceStatus,
      eventCount: detail.events.length,
      codeRefKind: detail.codeRefs[0]?.kind,
      verificationResult: detail.verifications[0]?.result,
      acceptedBy: detail.acceptances[0]?.decidedByUserId,
    },
    continuationId: second.id,
    note: "以上记录的sourceKind均为EXAMPLE，未写入真实业务库。",
  }, null, 2));
} finally {
  await prisma.$disconnect();
}
