import crypto from "node:crypto";

// Workspace AI keys are stored encrypted at rest. The key is derived from an
// explicit deployment secret when present, otherwise from NEXTAUTH_SECRET so a
// local install works without extra configuration.
//
// NOTE: the worker and the web process must share the same secret, otherwise a
// key written by the web process cannot be decrypted by the agent worker.
const PREFIX = "enc:v1:";
const KDF_SALT = "clawnote-ai-secret-v1";

let cachedKey: Buffer | null = null;

function getEncryptionKey(): Buffer {
  if (cachedKey) return cachedKey;
  const secret =
    process.env.CLAWNOTE_AI_ENCRYPTION_KEY ||
    process.env.NEXTAUTH_SECRET ||
    "clawnote-local-development-only";
  cachedKey = crypto.scryptSync(secret, KDF_SALT, 32);
  return cachedKey;
}

export function isEncryptedSecret(value: string | null | undefined): boolean {
  return typeof value === "string" && value.startsWith(PREFIX);
}

export function encryptSecret(plain: string): string {
  if (!plain) return "";
  if (isEncryptedSecret(plain)) return plain; // idempotent
  const iv = crypto.randomBytes(12);
  const cipher = crypto.createCipheriv("aes-256-gcm", getEncryptionKey(), iv);
  const encrypted = Buffer.concat([cipher.update(plain, "utf8"), cipher.final()]);
  const tag = cipher.getAuthTag();
  return `${PREFIX}${iv.toString("base64url")}:${tag.toString("base64url")}:${encrypted.toString("base64url")}`;
}

export function decryptSecret(value: string | null | undefined): string {
  if (!value) return "";
  // Legacy rows may still hold plaintext; keep them readable so installing the
  // runtime does not invalidate an already-configured provider.
  if (!isEncryptedSecret(value)) return value;
  try {
    const [ivB64, tagB64, dataB64] = value.slice(PREFIX.length).split(":");
    if (!ivB64 || !tagB64 || !dataB64) return "";
    const decipher = crypto.createDecipheriv(
      "aes-256-gcm",
      getEncryptionKey(),
      Buffer.from(ivB64, "base64url"),
    );
    decipher.setAuthTag(Buffer.from(tagB64, "base64url"));
    return Buffer.concat([
      decipher.update(Buffer.from(dataB64, "base64url")),
      decipher.final(),
    ]).toString("utf8");
  } catch {
    console.warn(
      "[secrets] unable to decrypt stored AI key; check CLAWNOTE_AI_ENCRYPTION_KEY / NEXTAUTH_SECRET",
    );
    return "";
  }
}

// Exposed for tests and diagnostics only: never log the returned value.
export function resetEncryptionKeyCache() {
  cachedKey = null;
}
