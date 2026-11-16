import { DEV_SUMMARY_MAX, requireText } from "./contract.ts";

const FORBIDDEN_KEYS = new Set([
  "password", "passwd", "secret", "token", "accessToken", "refreshToken",
  "authorization", "cookie", "setCookie", "env", "environmentVariables",
  "commandOutput", "stdout", "stderr", "rawOutput", "privateKey", "apiKey",
  "databaseUrl", "DATABASE_URL", "content", "blob", "bytes", "fileBase64",
]);

const REDACT_RE = [
  /-----BEGIN [A-Z ]*PRIVATE KEY-----[\s\S]*?-----END [A-Z ]*PRIVATE KEY-----/g,
  /\b(eyJ[A-Za-z0-9_-]{10,}\.[A-Za-z0-9_-]{10,}\.[A-Za-z0-9_-]{10,})\b/g,
  /\b(ghp|github_pat|sk-[A-Za-z0-9_-]{8,})\b/gi,
  /(?:password|passwd|secret|api[_-]?key|(?:access|refresh)[_-]?token|\btoken|authorization|bearer|database_url|postgres(?:ql)?):[^\s"'`]+/gi,
];

export function assertNoForbiddenKeys(body: Record<string, unknown>): void {
  for (const key of Object.keys(body)) {
    if (FORBIDDEN_KEYS.has(key) || FORBIDDEN_KEYS.has(key.toLowerCase())) {
      throw new Error("事件和产物不得提交密钥、完整命令输出或文件正文");
    }
  }
}

export function redactSecrets(value: string): string {
  let text = value;
  for (const pattern of REDACT_RE) {
    text = text.replace(pattern, "[REDACTED]");
  }
  return text;
}

export function sanitizeSummary(value: unknown, name = "summary"): string {
  return redactSecrets(requireText(value, name, DEV_SUMMARY_MAX));
}

/** Log only identifiers and kinds. Never log summaries, URIs, or command text. */
export function devCycleLog(
  event: string,
  fields: {
    workspaceId?: string;
    cycleId?: string;
    id?: string;
    kind?: string;
    sourceKind?: string;
    result?: string;
    replayed?: boolean;
  },
): void {
  console.info(JSON.stringify({ scope: "dev-cycle", event, ...fields }));
}
