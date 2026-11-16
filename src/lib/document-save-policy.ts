/** Pure save-queue helpers used by the workspace editor. Safe to unit-test without a database. */
export const AUTOSAVE_DELAY_MS = 650;

export function shouldSkipPersist(doc: { contentLoaded?: boolean }): boolean {
  return doc.contentLoaded === false;
}

export function localDraftSaveFeedback(hasPendingCreate: boolean): { state: "saving" | "error"; error: string } {
  if (hasPendingCreate) return { state: "saving", error: "" };
  return { state: "error", error: "新文档尚未创建成功，输入已保留，请重试创建。" };
}

export function interpretPersistResult(args: {
  ok: boolean;
  error?: string;
  document?: { id?: string; updatedAt?: string } | null;
  expectedId: string;
}): { ok: true; updatedAt: string } | { ok: false; error: string } {
  const document = args.document;
  const valid = args.ok && document?.id === args.expectedId && typeof document?.updatedAt === "string";
  if (valid && document?.updatedAt) return { ok: true, updatedAt: document.updatedAt };
  return {
    ok: false,
    error: args.ok ? "保存响应不完整，未确认保存；输入已保留。" : (args.error || "保存失败，输入已保留，请重试。"),
  };
}

export function shouldPreserveLocalDraftAfterReplay(replayed?: boolean, modifiedSinceCreate?: boolean, dirty?: boolean): boolean {
  return Boolean(replayed && modifiedSinceCreate && dirty);
}
