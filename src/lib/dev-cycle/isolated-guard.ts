import { DevCycleError } from "./errors.ts";

const ALLOWED_HOSTS = new Set(["127.0.0.1", "localhost", "::1"]);
const ALLOWED_DB = "/clawnote_dev_cycle_iso";
const ALLOWED_USER = "clawnote_iso";
const BLOCKED_PORTS = new Set(["5432", "55486", "55487", "55488", "32182"]);

export function assertIsolatedDevCycleDatabaseUrl(url: string | undefined): URL {
  if (process.env.CLAWNOTE_DEV_CYCLE_ISOLATED_DB !== "1") {
    throw new DevCycleError("隔离库测试未开启，拒绝连接数据库", 500, "ISOLATED_DB_REQUIRED");
  }
  if (!url) throw new DevCycleError("缺少隔离数据库地址", 500, "ISOLATED_DB_REQUIRED");
  if (/candidate|user-live|trial|production|clawnote-live|32182/i.test(url)) {
    throw new DevCycleError("数据库地址看起来像真实或业务库，已拒绝连接", 500, "REAL_DB_BLOCKED");
  }
  let parsed: URL;
  try {
    parsed = new URL(url);
  } catch {
    throw new DevCycleError("隔离数据库地址无效", 500, "ISOLATED_DB_REQUIRED");
  }
  if (!/^postgres(ql)?:$/.test(parsed.protocol)) {
    throw new DevCycleError("隔离数据库必须是PostgreSQL", 500, "ISOLATED_DB_REQUIRED");
  }
  if (!ALLOWED_HOSTS.has(parsed.hostname)) {
    throw new DevCycleError("隔离数据库只能连本机回环地址", 500, "REAL_DB_BLOCKED");
  }
  if (parsed.pathname !== ALLOWED_DB || parsed.username !== ALLOWED_USER) {
    throw new DevCycleError("隔离数据库名称或用户不匹配", 500, "REAL_DB_BLOCKED");
  }
  if (!parsed.port || BLOCKED_PORTS.has(parsed.port)) {
    throw new DevCycleError("隔离数据库端口不安全或与已知业务库端口冲突", 500, "REAL_DB_BLOCKED");
  }
  return parsed;
}
