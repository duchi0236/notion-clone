// Unified local launcher: runs BOTH Next.js backend (32182) and Astryx frontend (4190 + 4188 redirect)
// from this single codebase, pointing at the preserved local clawnote_trial database and uploads directory.
const fs = require("node:fs");
const path = require("node:path");
const { spawn } = require("node:child_process");

const root = path.resolve(__dirname, "..");
const defaultPgSocket = "/Users/duchi/Documents/Codex/2026-10-24/task-6/trial/postgres/socket";
const defaultUploads =
  "/Users/duchi/Documents/Codex/2026-10-24/task-6/upgrade-release-runtime/Users/duchi/Documents/Codex/2026-10-24/task-6/trial/uploads";

const user = process.env.USER || "duchi";
const defaultDbUrl = `postgresql://${encodeURIComponent(user)}@localhost:55486/clawnote_trial?host=${encodeURIComponent(defaultPgSocket)}&schema=public`;

const backendEnv = {
  ...process.env,
  NODE_ENV: "development",
  DATABASE_URL: process.env.DATABASE_URL || defaultDbUrl,
  NEXTAUTH_URL: process.env.NEXTAUTH_URL || "http://127.0.0.1:4190",
  NEXT_PUBLIC_APP_URL: process.env.NEXT_PUBLIC_APP_URL || "http://127.0.0.1:4190",
  NEXTAUTH_SECRET: process.env.NEXTAUTH_SECRET || "clawnote-local-unified-dev-secret-change-in-prod",
  OTP_SECRET: process.env.OTP_SECRET || "clawnote-local-unified-otp-secret-change-in-prod",
  NEXT_PUBLIC_COLLAB: process.env.NEXT_PUBLIC_COLLAB || "0",
  CLAWNOTE_LOCAL_MODE: process.env.CLAWNOTE_LOCAL_MODE || "1",
  CLAWNOTE_PRODUCTION_GIT_ROOTS:
    process.env.CLAWNOTE_PRODUCTION_GIT_ROOTS ||
    `${root},/Users/duchi/Desktop/code/notion-clone`,
  CLAWNOTE_DIST_DIR: process.env.CLAWNOTE_DIST_DIR || ".next-user-live",
  CLAWNOTE_USER_PREVIEW: process.env.CLAWNOTE_USER_PREVIEW || "1",
  CLAWNOTE_INSTANCE_LABEL: process.env.CLAWNOTE_INSTANCE_LABEL || "本机工作区 · 统一代码",
  UPLOAD_DIR: process.env.UPLOAD_DIR || (fs.existsSync(defaultUploads) ? defaultUploads : path.join(root, "public/uploads")),
  OPENCLAW_GATEWAY_URL: process.env.OPENCLAW_GATEWAY_URL || "http://127.0.0.1:65439",
  REDIS_URL: process.env.REDIS_URL || "redis://127.0.0.1:65438",
};

const children = [];
function shutdown() {
  for (const child of children) {
    try {
      child.kill("SIGTERM");
    } catch {}
  }
}
process.once("SIGINT", shutdown);
process.once("SIGTERM", shutdown);

const backendOnly = process.argv.includes("--backend-only");

const nextBin = path.join(root, "node_modules/next/dist/bin/next");
const backend = spawn(process.execPath, [nextBin, "dev", "--hostname", "127.0.0.1", "--port", "32182"], {
  cwd: root,
  env: backendEnv,
  stdio: "inherit",
});
children.push(backend);

if (!backendOnly) {
  const frontend = spawn(process.execPath, [path.join(root, "scripts/local-preview.cjs")], {
    cwd: root,
    env: process.env,
    stdio: "inherit",
  });
  children.push(frontend);
  frontend.once("exit", (code) => {
    if (code) process.exitCode = code;
    shutdown();
  });
}

backend.once("exit", (code) => {
  if (code) process.exitCode = code;
  shutdown();
});
