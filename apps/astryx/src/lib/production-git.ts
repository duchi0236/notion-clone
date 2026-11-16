import { execFile } from "node:child_process";
import { realpath } from "node:fs/promises";
import { delimiter, isAbsolute } from "node:path";
import { promisify } from "node:util";
import { ProductionError } from "./production-records";

const exec = promisify(execFile);

export type ProductionGitBaseline = {
  commit: string | null;
  branch: string | null;
  linkedWorktree: boolean;
  observedAt: string;
};

export async function readProductionGitBaseline(root: string): Promise<ProductionGitBaseline> {
  const allowedRoots = (process.env.CLAWNOTE_PRODUCTION_GIT_ROOTS ?? "").split(delimiter).filter(isAbsolute);
  if (!isAbsolute(root) || /[\r\n\0]/.test(root)) {
    throw new ProductionError("项目需要绑定一个绝对 Git 工作区路径", 409, "GIT_ROOT_INVALID");
  }
  const resolved = await realpath(root).catch(() => null);
  const allowed = await Promise.all(allowedRoots.map((path) => realpath(path).catch(() => null)));
  if (!resolved || !allowed.includes(resolved)) {
    throw new ProductionError("项目目录不在本机 Git 读取范围内", 403, "GIT_ROOT_FORBIDDEN");
  }
  const directory = resolved;

  async function git(args: string[], missingAllowed = false) {
    try {
      const { stdout } = await exec("git", args, {
        cwd: directory,
        encoding: "utf8",
        env: {
          NODE_ENV: process.env.NODE_ENV,
          PATH: process.env.PATH,
          GIT_CONFIG_NOSYSTEM: "1",
          GIT_CONFIG_GLOBAL: "/dev/null",
          GIT_OPTIONAL_LOCKS: "0",
          GIT_TERMINAL_PROMPT: "0",
        },
        timeout: 3000,
        maxBuffer: 32 * 1024,
      });
      return stdout.replace(/\r?\n$/, "");
    } catch (error) {
      if (missingAllowed && (error as { code?: unknown }).code === 1) return null;
      throw new ProductionError("无法读取项目的 Git 元数据", 409, "GIT_UNAVAILABLE");
    }
  }

  const locations = await git(["rev-parse", "--path-format=absolute", "--show-toplevel", "--absolute-git-dir", "--git-common-dir"]);
  const [top, gitDir, commonDir] = locations?.split("\n") ?? [];
  if (top !== directory || !gitDir || !commonDir) {
    throw new ProductionError("项目目录须指向仓库或 worktree 的根目录", 409, "GIT_ROOT_MISMATCH");
  }

  async function readRef() {
    const branch = await git(["symbolic-ref", "--quiet", "HEAD"], true);
    const commit = await git(["rev-parse", "--verify", "--quiet", "HEAD^{commit}"], true);
    return { branch: branch?.replace(/^refs\/heads\//, "") ?? null, commit };
  }
  const first = await readRef();
  const current = await readRef();
  if (first.branch !== current.branch || first.commit !== current.commit) {
    throw new ProductionError("Git 分支或提交刚刚变化，请重新读取", 409, "GIT_HEAD_CHANGED");
  }
  return { ...current, linkedWorktree: gitDir !== commonDir, observedAt: new Date().toISOString() };
}
