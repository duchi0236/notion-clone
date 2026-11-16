import assert from "node:assert/strict";
import test from "node:test";
import {
  parseAcceptanceInput,
  parseAppendEventInput,
  parseArtifactInput,
  parseCodeRefInput,
  parseCreateCycleInput,
  parseSourceKind,
  parseVerificationInput,
} from "../src/lib/dev-cycle/contract.ts";
import { assertNoForbiddenKeys, redactSecrets, sanitizeSummary } from "../src/lib/dev-cycle/sanitize.ts";
import {
  deriveVerificationStatus,
  implementationAfterAcceptance,
  implementationAfterEvent,
} from "../src/lib/dev-cycle/state.ts";

test("create cycle requires a goal and rejects observed source camouflage", () => {
  const input = parseCreateCycleInput({
    title: "侧栏返回时保留筛选",
    requirementGoal: "进入文档后返回上一层并保留筛选",
    requirementSourceKind: "USER_REQUEST",
  }, "DECLARED");
  assert.equal(input.sourceKind, "DECLARED");
  assert.equal(input.parentCycleId, null);
  assert.throws(
    () => parseCreateCycleInput({ title: "x", requirementGoal: "y", sourceKind: "OBSERVED" }, "DECLARED"),
    /不能把来源标记为已观测/,
  );
  assert.throws(
    () => parseCreateCycleInput({ title: "x", requirementGoal: "y", parentCycleId: "clxxxxxxxxxx" }, "DECLARED"),
    /必须说明关系/,
  );
});

test("git references cannot be faked with free text", () => {
  assert.throws(
    () => parseCodeRefInput({ kind: "GIT_COMMIT", commitSha: "latest-main" }, "DECLARED"),
    /40或64位/,
  );
  const sha = "b57d2da160847787aba01deb22de2183916940d0";
  const commit = parseCodeRefInput({ kind: "GIT_COMMIT", commitSha: sha }, "DECLARED");
  assert.equal(commit.commitSha, sha);
  assert.equal(commit.dirty, false);
  assert.throws(
    () => parseCodeRefInput({ kind: "GIT_COMMIT", commitSha: sha, dirty: true }, "DECLARED"),
    /GIT_WORKTREE/,
  );
  assert.throws(
    () => parseCodeRefInput({ kind: "GIT_WORKTREE", commitSha: sha }, "DECLARED"),
    /必须显式提供dirty/,
  );
  const dirty = parseCodeRefInput({ kind: "GIT_WORKTREE", commitSha: sha, branch: "dev/clawnote-unified-20261116", dirty: true }, "DECLARED");
  assert.equal(dirty.dirty, true);
  assert.throws(
    () => parseCodeRefInput({ kind: "WORKSPACE_SNAPSHOT", snapshotHash: "ab".repeat(32), commitSha: sha }, "DECLARED"),
    /不能附带Git提交/,
  );
  assert.throws(
    () => parseCodeRefInput({ kind: "NONE_RECORDED", branch: "main" }, "DECLARED"),
    /不能同时填写/,
  );
});

test("missing verification scope or unknown results do not count as a pass", () => {
  assert.throws(
    () => parseVerificationInput({ result: "PASSED_IN_SCOPE", summary: "ok" }, "DECLARED"),
    /缺失范围不能当作通过/,
  );
  assert.equal(deriveVerificationStatus([]), "NOT_RUN");
  assert.equal(deriveVerificationStatus([{ result: "UNKNOWN" }]), "UNKNOWN");
  assert.equal(deriveVerificationStatus([{ result: "NOT_RUN" }]), "NOT_RUN");
  assert.equal(
    deriveVerificationStatus([{ result: "PASSED_IN_SCOPE" }, { result: "UNKNOWN" }]),
    "UNKNOWN",
  );
  assert.equal(
    deriveVerificationStatus([{ result: "PASSED_IN_SCOPE", }, { result: "FAILED" }]),
    "FAILED",
  );
  assert.equal(deriveVerificationStatus([{ result: "PASSED_IN_SCOPE" }]), "PASSED_IN_SCOPE");
});

test("test pass does not become human acceptance", () => {
  assert.equal(implementationAfterEvent("NOT_STARTED", "STARTED"), "IN_PROGRESS");
  assert.equal(implementationAfterEvent("IN_PROGRESS", "COMPLETED"), "IMPLEMENTED");
  assert.equal(implementationAfterAcceptance("IMPLEMENTED", "REJECTED"), "REWORK");
  assert.equal(implementationAfterAcceptance("IMPLEMENTED", "ACCEPTED"), "IMPLEMENTED");
  const accepted = parseAcceptanceInput({ decision: "ACCEPTED", reason: "符合返回后保留筛选的要求" });
  assert.equal(accepted.decision, "ACCEPTED");
  assert.throws(
    () => parseAcceptanceInput({ decision: "ACCEPTED", reason: "ok", decidedBy: "someone-else" }),
    /不能由客户端指定/,
  );
});

test("events and artifacts reject secrets, command output, and blobs", () => {
  assert.throws(() => assertNoForbiddenKeys({ stdout: "secret dump" }), /不得提交密钥/);
  assert.throws(() => parseArtifactInput({ kind: "LOG", uri: "data:text/plain;base64,aaaa" }, "DECLARED"), /data URL/);
  assert.throws(
    () => parseArtifactInput({ kind: "SCREENSHOT", uri: "file://shot.png", content: "abc" }, "DECLARED"),
    /文件正文/,
  );
  const event = parseAppendEventInput({
    idempotencyKey: "evt-1",
    kind: "STEP",
    summary: "ran tool",
  }, "DECLARED");
  assert.equal(event.kind, "STEP");
  assert.match(redactSecrets("password:hunter2 and bearer abcdef"), /REDACTED/);
  assert.match(sanitizeSummary("token:secret-value"), /REDACTED/);
});

test("source kinds stay explicit", () => {
  assert.equal(parseSourceKind(undefined, "EXAMPLE"), "EXAMPLE");
  assert.equal(parseSourceKind("IMPORTED", "DECLARED"), "IMPORTED");
  assert.throws(() => parseSourceKind("OBSERVED", "DECLARED"), /不得伪装OBSERVED/);
  assert.throws(() => parseSourceKind("REAL", "DECLARED"), /来源类型无效/);
});
