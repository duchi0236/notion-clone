import assert from "node:assert/strict";
import test from "node:test";
import {
  AUTOSAVE_DELAY_MS,
  interpretPersistResult,
  localDraftSaveFeedback,
  shouldPreserveLocalDraftAfterReplay,
  shouldSkipPersist,
} from "../src/lib/document-save-policy.ts";
import { formatDocumentTimestamp } from "../src/lib/document-timestamp.ts";
import { BUILTIN_AGENT_TOOL_NAMES, isBuiltinAgentTool } from "../src/lib/agent/tool-policy.ts";

test("autosave uses a short debounce and skips bodies that are not loaded", () => {
  assert.equal(AUTOSAVE_DELAY_MS, 650);
  assert.equal(shouldSkipPersist({ contentLoaded: false }), true);
  assert.equal(shouldSkipPersist({}), false);
});

test("local draft retry keeps input when create has not started", () => {
  assert.deepEqual(localDraftSaveFeedback(true), { state: "saving", error: "" });
  const failed = localDraftSaveFeedback(false);
  assert.equal(failed.state, "error");
  assert.match(failed.error, /尚未创建成功/);
});

test("persist result requires a matching document id and updatedAt", () => {
  const ok = interpretPersistResult({ ok: true, document: { id: "doc-1", updatedAt: "2026-11-16T00:00:00.000Z" }, expectedId: "doc-1" });
  assert.equal(ok.ok, true);
  if (ok.ok) assert.equal(ok.updatedAt, "2026-11-16T00:00:00.000Z");
  const incomplete = interpretPersistResult({ ok: true, document: { id: "doc-1" }, expectedId: "doc-1" });
  assert.equal(incomplete.ok, false);
  if (!incomplete.ok) assert.match(incomplete.error, /不完整/);
  const mismatch = interpretPersistResult({ ok: true, document: { id: "other", updatedAt: "2026-11-16T00:00:00.000Z" }, expectedId: "doc-1" });
  assert.equal(mismatch.ok, false);
  const failed = interpretPersistResult({ ok: false, error: "网络中断", expectedId: "doc-1" });
  assert.equal(failed.ok, false);
  if (!failed.ok) assert.equal(failed.error, "网络中断");
});

test("replayed create with later server edits preserves both sides", () => {
  assert.equal(shouldPreserveLocalDraftAfterReplay(true, true, true), true);
  assert.equal(shouldPreserveLocalDraftAfterReplay(true, true, false), false);
  assert.equal(shouldPreserveLocalDraftAfterReplay(false, true, true), false);
});

test("document timestamps stay in Asia/Shanghai and draft tools stay allowlisted", () => {
  assert.equal(formatDocumentTimestamp(null), "尚未保存");
  assert.equal(formatDocumentTimestamp("not-a-date"), "时间不可用");
  assert.equal(formatDocumentTimestamp("2026-11-16T00:33:41+08:00"), "2026/11/16 00:33:41");
  assert.deepEqual([...BUILTIN_AGENT_TOOL_NAMES], ["search_workspace", "read_document", "create_document_draft"]);
  assert.equal(isBuiltinAgentTool("create_document_draft"), true);
  assert.equal(isBuiltinAgentTool("write_document"), false);
  assert.equal(isBuiltinAgentTool("delete_document"), false);
});
