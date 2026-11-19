const { spawn } = require("node:child_process");
const { createServer } = require("node:http");
const { join, resolve } = require("node:path");

const app = resolve(__dirname, "../apps/astryx");
const host = "127.0.0.1";
const port = 4190;
const previousPort = 4188;
const preview = `http://${host}:${port}`;
const modules = new Set(["home", "docs", "bitable", "production", "calendar", "ai", "settings"]);
const linkedPages = new Set(["/account", "/login", "/tokens", "/files", "/settings"]);

// Links from the previous preview use a different database. Carry over the
// module, leaving the current instance to resolve its own workspace and records.
const redirects = createServer((req, res) => {
  const previous = new URL(preview + (req.url?.startsWith("/") ? req.url : "/"));
  if (!["GET", "HEAD"].includes(req.method) || /^\/api(?:\/|$)/.test(previous.pathname)) {
    res.writeHead(410, { "Cache-Control": "no-store", "Content-Type": "text/plain; charset=utf-8" });
    res.end(`请使用 ClawNote 当前入口 ${preview}/clawnote\n`);
    return;
  }

  const destination = new URL(linkedPages.has(previous.pathname) ? previous.pathname : "/clawnote", preview);
  const view = previous.searchParams.get("view");
  if (previous.pathname === "/clawnote" && modules.has(view)) {
    destination.searchParams.set("view", view);
  }
  res.writeHead(302, { Location: destination.href, "Cache-Control": "no-store" });
  res.end();
});

let vite;
function stop() {
  redirects.close();
  vite?.kill("SIGTERM");
}

redirects.once("error", error => {
  console.error(`无法监听兼容入口 ${previousPort}：${error.message}`);
  process.exitCode = 1;
  stop();
});
process.once("SIGINT", stop);
process.once("SIGTERM", stop);

redirects.listen(previousPort, host, () => {
  console.log(`ClawNote 当前入口 ${preview}/clawnote（${previousPort} 自动跳转）`);
  if (process.argv.includes("--redirect-only")) return;
  vite = spawn(process.execPath, [
    join(app, "node_modules/vite/bin/vite.js"), "--host", host, "--port", String(port), "--strictPort",
  ], { cwd: app, stdio: "inherit" });
  vite.once("exit", code => {
    if (code) {
      console.error("请先在 apps/astryx 安装依赖，并检查 4190 是否已被占用。");
      process.exitCode = code;
    }
    redirects.close();
  });
  vite.once("error", error => {
    console.error(`无法启动 ClawNote：${error.message}`);
    process.exitCode = 1;
    redirects.close();
  });
});
