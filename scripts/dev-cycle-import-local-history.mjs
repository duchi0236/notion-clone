/**
 * 显式人工导入：把本仓库已落盘的真实提交与验证文档写入隔离数据库。
 * 不是自动采集，不是实时 Git 观察，不写入真实业务库。
 *
 * 要求：
 *   CLAWNOTE_DEV_CYCLE_ISOLATED_DB=1
 *   DATABASE_URL 指向隔离库（由 isolated-guard 校验）
 *   CLAWNOTE_DEV_CYCLE_EXPORT_PATH 为导出 JSON 路径
 */
import { writeFileSync } from "node:fs";
import { PrismaClient } from "@prisma/client";
import { assertIsolatedDevCycleDatabaseUrl } from "../src/lib/dev-cycle/isolated-guard.ts";
import {
  addDevArtifactRef,
  addDevCodeRef,
  addDevVerification,
  appendDevCycleEvent,
  createDevCycle,
  getDevCycle,
  listDevCycles,
} from "../src/lib/dev-cycle/store.ts";

const url = assertIsolatedDevCycleDatabaseUrl(process.env.DATABASE_URL).toString();
const exportPath = process.env.CLAWNOTE_DEV_CYCLE_EXPORT_PATH;
if (!exportPath) {
  throw new Error("请设置 CLAWNOTE_DEV_CYCLE_EXPORT_PATH");
}

const COLLECTED_AT = new Date();
const SOURCE_KIND = "IMPORTED";

const CYCLES = [
  {
    key: "checkpoint-integrate",
    title: "检查点线上适配认证、DeepSeek 与协作降级",
    requirementGoal:
      "原始需求原文未单独落盘。导入时仅能引用提交说明作为本轮工作目标摘要：以检查点产品基线保留素材库、保存队列、画廊与生产记录，合入第一批已验证的认证隔离、草稿工具策略、CI 与文档修正。协作缺配置时按检查点保持只读，并先取票据再连接。",
    requirementSourceKind: "IMPORTED",
    requirementSourceRef: "git:3cc7d27",
    commitSha: "3cc7d279ff7ae9ef47cddb09630538d851050e3e",
    branch: "fix/checkpoint-integrate-20261116",
    commitAt: "2026-11-16T08:44:12+08:00",
    subject: "feat: 在 55950e2 检查点隔离线上适配认证、DeepSeek 与协作降级",
    parentCommitSha: "55950e2c8652c773dc05a6deeb1bfee56a47d1f0",
    relationKind: null,
    parentKey: null,
    changeSummary:
      "提交正文记载：补充无真实库的导航/保存回归测试，并在本隔离线将 Next.js 从 14.2.5 补丁至 14.2.35。未推送，未改运行副本。git show --stat：87 files changed, 4629 insertions(+), 632 deletions(-)。",
    eventSummary:
      "代码已落入提交 3cc7d27。本事件由事后人工导入生成，序号不代表当时的执行流水，也不表示已验收或已部署。",
    evidence: {
      path: "INTEGRATION-CHECKPOINT.md",
      atCommit: "3cc7d27",
      sha256: "85715eaf249779ff71a1d8a49cd3dc9ace0b66773365a6494be84857b0e68992",
      headingLine: 12,
    },
    passed: [
      { scope: "test:auth", summary: "历史文档记载：npm run test:auth：38 通过 / 0 失败。精确测试时刻未记录，此处不是本轮新跑。", line: 16 },
      { scope: "test:unit", summary: "历史文档记载：npm run test:unit：19 通过 / 0 失败（含原 agent-runtime 11 项，以及认证路由 / 导航隔离 / 保存重试 / 草稿工具策略）。精确测试时刻未记录，此处不是本轮新跑。", line: 17 },
      { scope: "tsc", summary: "历史文档记载：npx tsc --noEmit --incremental false：通过。精确测试时刻未记录，此处不是本轮新跑。", line: 18 },
      { scope: "next-build", summary: "历史文档记载：CLAWNOTE_DIST_DIR=.next-isolated-fix npx next build：通过（约 63 秒，Next.js 14.2.35；产物不写入运行副本）。精确开始/结束时刻未记录，此处不是本轮新跑。", line: 19 },
    ],
    notRun: [
      { scope: "test:auth:integration", summary: "历史文档记载未跑：test:auth:integration（会写数据库或连服务）。不是失败，也不能记为通过。", line: 21 },
      { scope: "test:agent:smoke", summary: "历史文档记载未跑：test:agent:smoke（会写数据库或连服务）。不是失败，也不能记为通过。", line: 21 },
    ],
  },
  {
    key: "unified-branch",
    title: "建立统一开发分支并纳入已验证成果",
    requirementGoal:
      "原始需求原文未单独作为需求文件落盘。导入时仅能引用提交说明作为本轮工作目标摘要：将微信网站登录代码适配进邮箱与隔离鉴权主线（未配置时隐藏入口），并把 Astryx 拆包预览与 DSH 插件作为独立子工程纳入。不覆盖现行设计令牌，不切换正在运行的 32182 / 4188，不宣称真实扫码或全部功能已完成。",
    requirementSourceKind: "IMPORTED",
    requirementSourceRef: "git:b57d2da",
    commitSha: "b57d2da160847787aba01deb22de2183916940d0",
    branch: "dev/clawnote-unified-20261116",
    commitAt: "2026-11-16T09:17:26+08:00",
    subject: "feat: 在 3cc7d27 上建立统一开发分支，纳入已验证成果与独立子工程",
    parentCommitSha: "3cc7d279ff7ae9ef47cddb09630538d851050e3e",
    relationKind: "CONTINUATION",
    parentKey: "checkpoint-integrate",
    changeSummary:
      "提交说明与清单记载：适配合入微信登录代码、Astryx 与 DSH 独立子工程。git show --stat：413 files changed, 49467 insertions(+), 51 deletions(-)。",
    eventSummary:
      "代码已落入提交 b57d2da。本事件由事后人工导入生成，序号不代表当时的执行流水，也不表示已验收或已部署。",
    evidence: {
      path: "INTEGRATION-MANIFEST.md",
      atCommit: "b57d2da",
      sha256: "67dff29b895e06d7c89ce96c1c01f7c6bec6c5c6b5fedf4c244947cebcb673b2",
      headingLine: 69,
    },
    passed: [
      { scope: "test:auth", summary: "历史文档记载：npm run test:auth：42 通过 / 0 失败。精确测试时刻未记录，此处不是本轮新跑。", line: 71 },
      { scope: "test:unit", summary: "历史文档记载：npm run test:unit：19 通过 / 0 失败。精确测试时刻未记录，此处不是本轮新跑。", line: 72 },
      { scope: "test:wechat", summary: "历史文档记载：npm run test:wechat：4 通过 / 0 失败。精确测试时刻未记录，此处不是本轮新跑。", line: 73 },
      { scope: "test:agent", summary: "历史文档记载：npm run test:agent：11 通过 / 0 失败。精确测试时刻未记录，此处不是本轮新跑。", line: 74 },
      { scope: "tsc", summary: "历史文档记载：npx tsc --noEmit --incremental false：通过（根配置已排除 Astryx / DSH，它们各自检查）。精确测试时刻未记录，此处不是本轮新跑。", line: 75 },
      { scope: "next-build", summary: "历史文档记载：CLAWNOTE_DIST_DIR=.next-unified npx next build：通过（Next 14.2.35，静态页 78）。精确测试时刻未记录，此处不是本轮新跑。", line: 76 },
      { scope: "astryx-typecheck-build", summary: "历史文档记载：apps/astryx 的 npm run typecheck 与 npm run build 通过；主包约 1,370.04 kB。精确测试时刻未记录，此处不是本轮新跑。", line: 77 },
      { scope: "dsh-plugin-tests", summary: "历史文档记载：plugins/dsh-clawnote 的 node --test tests/client.test.mjs tests/plugin.test.mjs 12 通过 / 0 失败。精确测试时刻未记录，此处不是本轮新跑。", line: 78 },
    ],
    notRun: [
      { scope: "test:auth:integration", summary: "历史文档记载未跑：test:auth:integration。不是失败，也不能记为通过。", line: 79 },
      { scope: "test:agent:smoke", summary: "历史文档记载未跑：test:agent:smoke。不是失败，也不能记为通过。", line: 79 },
      { scope: "browser-preview", summary: "历史文档记载未跑浏览器预览。不是失败，也不能记为通过。", line: 79 },
    ],
  },
  {
    key: "dev-cycle-storage",
    title: "增加开发轮次结构化存储与经鉴权接口",
    requirementGoal:
      "原始需求原文未作为独立需求文件落入本仓库。导入时仅能引用提交说明作为本轮工作目标摘要：在统一开发分支上定义开发轮次契约，复用既有 Workspace 与生产记录项目关联，持久化需求、执行事件、Git/快照引用、验证、产物引用和人工验收；测试通过不会自动验收。隔离库验证了持久化、重启读取、跨工作空间拒绝和幂等，未对真实业务库迁移或切换运行中的服务。",
    requirementSourceKind: "IMPORTED",
    requirementSourceRef: "git:edeeaf7",
    commitSha: "edeeaf7e0c5fc10f6b2f02937e1e9d4525c93613",
    branch: "dev/clawnote-unified-20261116",
    commitAt: "2026-11-16T10:12:27+08:00",
    subject: "feat: 增加开发轮次结构化存储与经鉴权的读写接口",
    parentCommitSha: "b57d2da160847787aba01deb22de2183916940d0",
    relationKind: "CONTINUATION",
    parentKey: "unified-branch",
    changeSummary:
      "提交说明记载新增契约、Prisma 表与经鉴权读写接口。git show --stat：25 files changed, 1914 insertions(+), 3 deletions(-)。同一文档中的示例导入（EXAMPLE）只用于当时证明模型可写，不作为本轮业务事实导入。",
    eventSummary:
      "代码已落入提交 edeeaf7。本事件由事后人工导入生成，序号不代表当时的执行流水，也不表示已验收或已部署。",
    evidence: {
      path: "INTEGRATION-MANIFEST.md",
      atCommit: "edeeaf7",
      sha256: "12895501dd77aaa6f95c19df452c35afd4548718eb6089f4d12bfdf9415986ac",
      headingLine: 86,
    },
    passed: [
      { scope: "test:dev-cycle", summary: "历史文档记载：npm run test:dev-cycle / 契约测试：6 通过 / 0 失败。文档时间写「2026-11-16 10:20 左右」，精确测试时刻未记录，此处不是本轮新跑。", line: 88 },
      { scope: "dev-cycle-isolated-store", summary: "历史文档记载：隔离 Postgres（127.0.0.1:55511 / clawnote_dev_cycle_iso）上 3 项持久化测试通过（重启再读、跨工作空间拒绝、幂等与防伪）。当时示例导入是 EXAMPLE 数据，随后关闭临时库；那些示例事件不是本轮业务记录。精确测试时刻未记录，此处不是本轮新跑。", line: 89 },
      { scope: "test:auth", summary: "历史文档记载：npm run test:auth：42 通过 / 0 失败（使用本机 x64 Node 22，因仓库现有 esbuild 为 darwin-x64）。精确测试时刻未记录，此处不是本轮新跑。", line: 90 },
      { scope: "test:unit", summary: "历史文档记载：npm run test:unit：25 通过 / 0 失败（含新增 6 项契约测试；隔离库测试不在此命令内）。精确测试时刻未记录，此处不是本轮新跑。", line: 91 },
      { scope: "test:wechat", summary: "历史文档记载：npm run test:wechat：4 通过 / 0 失败。精确测试时刻未记录，此处不是本轮新跑。", line: 92 },
      { scope: "test:agent", summary: "历史文档记载：npm run test:agent：11 通过 / 0 失败。精确测试时刻未记录，此处不是本轮新跑。", line: 93 },
      { scope: "tsc", summary: "历史文档记载：npx tsc --noEmit --incremental false：通过。精确测试时刻未记录，此处不是本轮新跑。", line: 94 },
      { scope: "next-build", summary: "历史文档记载：CLAWNOTE_DIST_DIR=.next-unified-devcycle npx next build：通过（Next 14.2.35，静态页 79）。精确测试时刻未记录，此处不是本轮新跑。", line: 95 },
    ],
    notRun: [
      { scope: "real-db-migrate", summary: "历史文档记载：未对真实业务库执行迁移或写入。不能记为通过。", line: 96 },
      { scope: "browser-preview", summary: "历史文档记载：未启动或切换 32182 / 4188，未做浏览器预览。不能记为通过。", line: 96 },
    ],
  },
];

function jsonSafe(value) {
  return JSON.parse(JSON.stringify(value, (_, item) => {
    if (item instanceof Date) return item.toISOString();
    return item;
  }));
}

function publicCycle(cycle) {
  const { createdByUserId, ...rest } = cycle;
  return {
    ...rest,
    events: (cycle.events ?? []).map(({ actorId, ...event }) => ({
      ...event,
      actorType: event.actorType,
      actorRole: "isolated-import-operator",
    })),
    verifications: (cycle.verifications ?? []).map(({ recordedByUserId, ...item }) => ({
      ...item,
      recordedByRole: "isolated-import-operator",
    })),
    acceptances: cycle.acceptances ?? [],
    createdByRole: "isolated-import-operator",
  };
}

const prisma = new PrismaClient({ datasources: { db: { url } } });

try {
  const operator = await prisma.user.create({
    data: {
      email: `dev-cycle-importer-${COLLECTED_AT.getTime()}@invalid.local`,
      name: "isolated-import-operator",
    },
  });
  const workspace = await prisma.workspace.create({
    data: {
      name: "dev-cycle-imported-history",
      ownerId: operator.id,
      members: { create: { userId: operator.id, role: "OWNER" } },
    },
  });

  const created = new Map();
  for (const item of CYCLES) {
    const parent = item.parentKey ? created.get(item.parentKey) : null;
    const cycle = await createDevCycle(workspace.id, operator.id, {
      title: item.title,
      requirementGoal: item.requirementGoal,
      requirementSourceKind: item.requirementSourceKind,
      requirementSourceRef: item.requirementSourceRef,
      parentCycleId: parent?.id ?? null,
      relationKind: item.relationKind,
    }, { prisma, sourceKind: SOURCE_KIND });

    await appendDevCycleEvent(workspace.id, operator.id, cycle.id, {
      idempotencyKey: `import-${item.key}-completed`,
      kind: "COMPLETED",
      summary: item.eventSummary,
      occurredAt: item.commitAt,
    }, { prisma, sourceKind: SOURCE_KIND, actorType: "IMPORTER" });

    const codeRef = await addDevCodeRef(workspace.id, cycle.id, {
      kind: "GIT_COMMIT",
      commitSha: item.commitSha,
      branch: item.branch,
      dirty: false,
      notes: `事后从 git log 导入。提交时间为 ${item.commitAt}。父提交 ${item.parentCommitSha}。observedAt 留空，因为不是当时现场观测。`,
    }, { prisma, sourceKind: SOURCE_KIND });

    let firstVerificationId = null;
    for (const check of item.passed) {
      const result = await addDevVerification(workspace.id, operator.id, cycle.id, {
        result: "PASSED_IN_SCOPE",
        scope: [check.scope],
        summary: check.summary,
        reportRef: `file:${item.evidence.path}#L${check.line}`,
        codeRefId: codeRef.id,
      }, { prisma, sourceKind: SOURCE_KIND });
      if (!firstVerificationId) firstVerificationId = result.verification.id;
    }

    await addDevArtifactRef(workspace.id, cycle.id, {
      kind: "REPORT",
      uri: `git:${item.evidence.atCommit}:${item.evidence.path}`,
      checksumSha256: item.evidence.sha256,
      environment: "historical-doc-in-repo",
      verificationId: firstVerificationId,
    }, { prisma, sourceKind: SOURCE_KIND });

    for (const check of item.notRun) {
      await addDevVerification(workspace.id, operator.id, cycle.id, {
        result: "NOT_RUN",
        scope: [check.scope],
        summary: check.summary,
        reportRef: `file:${item.evidence.path}#L${check.line}`,
        codeRefId: codeRef.id,
      }, { prisma, sourceKind: SOURCE_KIND });
    }

    created.set(item.key, { id: cycle.id, ...item });
  }

  await prisma.$disconnect();
  const reread = new PrismaClient({ datasources: { db: { url } } });
  try {
    const listed = await listDevCycles(workspace.id, { prisma: reread });
    const details = [];
    for (const item of CYCLES) {
      const cycle = created.get(item.key);
      details.push({
        importKey: item.key,
        changeSummary: item.changeSummary,
        commitSubject: item.subject,
        commitAt: item.commitAt,
        evidence: item.evidence,
        cycle: publicCycle(await getDevCycle(workspace.id, cycle.id, { prisma: reread })),
      });
    }

    const payload = {
      label: "IMPORTED_LOCAL_HISTORY",
      contractVersion: "1",
      collectedAt: COLLECTED_AT.toISOString(),
      collectionNote: "事后人工导入隔离库，再断开并重新连接后读回。不是实时采集，也不是对真实业务库的写入。",
      database: {
        host: "127.0.0.1",
        name: "clawnote_dev_cycle_iso",
        isolated: true,
      },
      workspace: {
        id: workspace.id,
        name: workspace.name,
      },
      operatorRole: "isolated-import-operator",
      sourceKind: SOURCE_KIND,
      acceptance: "NOT_SUBMITTED",
      delivery: "NOT_DEPLOYED",
      unrecordedFields: [
        "原始需求原文",
        "各测试命令的精确开始与结束时刻",
        "除检查点 next build 文档所写「约 63 秒」以外的耗时",
        "当时真实执行流水的事件序号与步骤历史",
        "人工验收决定",
        "部署或发布记录",
      ],
      list: listed.map((row) => ({
        id: row.id,
        title: row.title,
        implementationStatus: row.implementationStatus,
        verificationStatus: row.verificationStatus,
        acceptanceStatus: row.acceptanceStatus,
        deliveryStatus: row.deliveryStatus,
        sourceKind: row.sourceKind,
        requirementSourceKind: row.requirementSourceKind,
        requirementSourceRef: row.requirementSourceRef,
        updatedAt: row.updatedAt,
        counts: {
          events: row._count.events,
          codeRefs: row._count.codeRefs,
          verifications: row._count.verifications,
          artifacts: row._count.artifacts,
          acceptances: row._count.acceptances,
        },
      })),
      cycles: details,
      readback: {
        reconnected: true,
        cycleCount: listed.length,
        expected: CYCLES.length,
        allImported: listed.length === CYCLES.length && listed.every((row) => row.sourceKind === "IMPORTED"),
        allImplemented: listed.every((row) => row.implementationStatus === "IMPLEMENTED"),
        allVerificationUnknownDueToUnrun: listed.every((row) => row.verificationStatus === "UNKNOWN"),
        allPendingAcceptance: listed.every((row) => row.acceptanceStatus === "NOT_SUBMITTED"),
        allNotDeployed: listed.every((row) => row.deliveryStatus === "NOT_DEPLOYED"),
        noAcceptances: details.every((item) => (item.cycle.acceptances ?? []).length === 0),
        commitShas: details.map((item) => item.cycle.codeRefs?.[0]?.commitSha),
      },
    };

    writeFileSync(exportPath, JSON.stringify(payload, null, 2));
    console.log(JSON.stringify({
      ok: true,
      exportPath,
      cycleIds: details.map((item) => ({ key: item.importKey, id: item.cycle.id })),
      readback: payload.readback,
    }, null, 2));
  } finally {
    await reread.$disconnect();
  }
} catch (error) {
  await prisma.$disconnect().catch(() => {});
  throw error;
}
