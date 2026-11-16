-- Development-cycle storage (contract v1)
-- Additive tables only. Apply solely to an isolated database.
-- Do not run against a real business, candidate, or preview database.

CREATE TABLE "DevCycle" (
    "id" TEXT NOT NULL,
    "contractVersion" TEXT NOT NULL,
    "workspaceId" TEXT NOT NULL,
    "productionProjectId" TEXT,
    "title" TEXT NOT NULL,
    "requirementGoal" TEXT NOT NULL,
    "requirementSourceKind" TEXT NOT NULL,
    "requirementSourceRef" TEXT,
    "parentCycleId" TEXT,
    "relationKind" TEXT,
    "implementationStatus" TEXT NOT NULL,
    "verificationStatus" TEXT NOT NULL,
    "acceptanceStatus" TEXT NOT NULL,
    "deliveryStatus" TEXT NOT NULL,
    "sourceKind" TEXT NOT NULL,
    "createdByUserId" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "DevCycle_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "DevCycleEvent" (
    "id" TEXT NOT NULL,
    "workspaceId" TEXT NOT NULL,
    "cycleId" TEXT NOT NULL,
    "idempotencyKey" TEXT NOT NULL,
    "payloadHash" TEXT NOT NULL,
    "sequence" INTEGER NOT NULL,
    "occurredAt" TIMESTAMP(3) NOT NULL,
    "receivedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "kind" TEXT NOT NULL,
    "status" TEXT,
    "summary" TEXT NOT NULL,
    "actorType" TEXT NOT NULL,
    "actorId" TEXT NOT NULL,
    "sourceKind" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "DevCycleEvent_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "DevCodeRef" (
    "id" TEXT NOT NULL,
    "workspaceId" TEXT NOT NULL,
    "cycleId" TEXT NOT NULL,
    "kind" TEXT NOT NULL,
    "sourceKind" TEXT NOT NULL,
    "branch" TEXT,
    "commitSha" TEXT,
    "dirty" BOOLEAN NOT NULL DEFAULT false,
    "detached" BOOLEAN NOT NULL DEFAULT false,
    "worktreeRoot" TEXT,
    "snapshotHash" TEXT,
    "observedAt" TIMESTAMP(3),
    "notes" TEXT,
    "recordedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "DevCodeRef_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "DevVerification" (
    "id" TEXT NOT NULL,
    "workspaceId" TEXT NOT NULL,
    "cycleId" TEXT NOT NULL,
    "codeRefId" TEXT,
    "sourceKind" TEXT NOT NULL,
    "result" TEXT NOT NULL,
    "scope" JSONB NOT NULL,
    "summary" TEXT NOT NULL,
    "reportRef" TEXT,
    "recordedByUserId" TEXT NOT NULL,
    "recordedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "DevVerification_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "DevArtifactRef" (
    "id" TEXT NOT NULL,
    "workspaceId" TEXT NOT NULL,
    "cycleId" TEXT NOT NULL,
    "verificationId" TEXT,
    "kind" TEXT NOT NULL,
    "uri" TEXT NOT NULL,
    "checksumSha256" TEXT,
    "contentType" TEXT,
    "capturedAt" TIMESTAMP(3),
    "environment" TEXT,
    "sourceKind" TEXT NOT NULL,
    "recordedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "DevArtifactRef_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "DevAcceptance" (
    "id" TEXT NOT NULL,
    "workspaceId" TEXT NOT NULL,
    "cycleId" TEXT NOT NULL,
    "decision" TEXT NOT NULL,
    "reason" TEXT NOT NULL,
    "decidedByUserId" TEXT NOT NULL,
    "decidedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "sourceKind" TEXT NOT NULL,

    CONSTRAINT "DevAcceptance_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX "DevCycleEvent_workspaceId_idempotencyKey_key" ON "DevCycleEvent"("workspaceId", "idempotencyKey");
CREATE UNIQUE INDEX "DevCycleEvent_cycleId_sequence_key" ON "DevCycleEvent"("cycleId", "sequence");
CREATE INDEX "DevCycle_workspaceId_updatedAt_idx" ON "DevCycle"("workspaceId", "updatedAt");
CREATE INDEX "DevCycle_workspaceId_productionProjectId_idx" ON "DevCycle"("workspaceId", "productionProjectId");
CREATE INDEX "DevCycle_parentCycleId_idx" ON "DevCycle"("parentCycleId");
CREATE INDEX "DevCycleEvent_workspaceId_cycleId_idx" ON "DevCycleEvent"("workspaceId", "cycleId");
CREATE INDEX "DevCodeRef_workspaceId_cycleId_idx" ON "DevCodeRef"("workspaceId", "cycleId");
CREATE INDEX "DevVerification_workspaceId_cycleId_idx" ON "DevVerification"("workspaceId", "cycleId");
CREATE INDEX "DevArtifactRef_workspaceId_cycleId_idx" ON "DevArtifactRef"("workspaceId", "cycleId");
CREATE INDEX "DevAcceptance_workspaceId_cycleId_idx" ON "DevAcceptance"("workspaceId", "cycleId");

ALTER TABLE "DevCycle" ADD CONSTRAINT "DevCycle_workspaceId_fkey" FOREIGN KEY ("workspaceId") REFERENCES "Workspace"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "DevCycle" ADD CONSTRAINT "DevCycle_parentCycleId_fkey" FOREIGN KEY ("parentCycleId") REFERENCES "DevCycle"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "DevCycleEvent" ADD CONSTRAINT "DevCycleEvent_workspaceId_fkey" FOREIGN KEY ("workspaceId") REFERENCES "Workspace"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "DevCycleEvent" ADD CONSTRAINT "DevCycleEvent_cycleId_fkey" FOREIGN KEY ("cycleId") REFERENCES "DevCycle"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "DevCodeRef" ADD CONSTRAINT "DevCodeRef_workspaceId_fkey" FOREIGN KEY ("workspaceId") REFERENCES "Workspace"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "DevCodeRef" ADD CONSTRAINT "DevCodeRef_cycleId_fkey" FOREIGN KEY ("cycleId") REFERENCES "DevCycle"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "DevVerification" ADD CONSTRAINT "DevVerification_workspaceId_fkey" FOREIGN KEY ("workspaceId") REFERENCES "Workspace"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "DevVerification" ADD CONSTRAINT "DevVerification_cycleId_fkey" FOREIGN KEY ("cycleId") REFERENCES "DevCycle"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "DevVerification" ADD CONSTRAINT "DevVerification_codeRefId_fkey" FOREIGN KEY ("codeRefId") REFERENCES "DevCodeRef"("id") ON DELETE SET NULL ON UPDATE CASCADE;
ALTER TABLE "DevArtifactRef" ADD CONSTRAINT "DevArtifactRef_workspaceId_fkey" FOREIGN KEY ("workspaceId") REFERENCES "Workspace"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "DevArtifactRef" ADD CONSTRAINT "DevArtifactRef_cycleId_fkey" FOREIGN KEY ("cycleId") REFERENCES "DevCycle"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "DevArtifactRef" ADD CONSTRAINT "DevArtifactRef_verificationId_fkey" FOREIGN KEY ("verificationId") REFERENCES "DevVerification"("id") ON DELETE SET NULL ON UPDATE CASCADE;
ALTER TABLE "DevAcceptance" ADD CONSTRAINT "DevAcceptance_workspaceId_fkey" FOREIGN KEY ("workspaceId") REFERENCES "Workspace"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "DevAcceptance" ADD CONSTRAINT "DevAcceptance_cycleId_fkey" FOREIGN KEY ("cycleId") REFERENCES "DevCycle"("id") ON DELETE CASCADE ON UPDATE CASCADE;
