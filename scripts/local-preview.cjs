const { createServer, request } = require("node:http");
const { spawn, execFile } = require("node:child_process");
const { readFile } = require("node:fs/promises");
const { resolve, join } = require("node:path");
const { promisify } = require("node:util");

const git = promisify(execFile);
const root = resolve(__dirname, "..");
const host = "127.0.0.1";
const previewPort = 4188;
const devPort = 32194;
const relayOnly = process.argv.includes("--relay-only");
const previewUrl = `http://localhost:${previewPort}`;
const comparison = join(root, "evidence/workflows/dsh-direction-comparison.html");
const sockets = new Set();
let dev;

function send(res, status, type, body) {
  res.writeHead(status, { "Content-Type": type, "Cache-Control": "no-store" });
  res.end(body);
}

async function revision(res) {
  try {
    const { stdout } = await git("git", ["rev-parse", "HEAD"], { cwd: root });
    send(res, 200, "application/json; charset=utf-8", JSON.stringify({ revision: stdout.trim() }));
  } catch {
    send(res, 503, "text/plain; charset=utf-8", "无法读取本机预览的 Git 版本。");
  }
}

function forward(req, res) {
  const upstream = request({
    hostname: host,
    port: devPort,
    method: req.method,
    path: req.url,
    headers: { ...req.headers, "x-forwarded-host": req.headers.host, "x-forwarded-proto": "http" },
  }, incoming => {
    res.writeHead(incoming.statusCode, incoming.headers);
    incoming.on("error", () => res.destroy());
    incoming.pipe(res);
  });
  upstream.on("error", () => {
    if (res.headersSent) {
      res.destroy();
      return;
    }
    send(res, 502, "text/plain; charset=utf-8", "ClawNote 开发服务正在启动或暂不可用。");
  });
  res.on("close", () => {
    if (!res.writableFinished) upstream.destroy();
  });
  req.pipe(upstream);
}

const server = createServer(async (req, res) => {
  const pathname = (req.url ?? "/").split("?")[0];
  if (req.method === "GET" && pathname === "/__clawnote-preview") {
    await revision(res);
    return;
  }
  if (req.method === "GET" && pathname === "/dsh-direction-comparison") {
    try {
      const html = await readFile(comparison, "utf8");
      send(res, 200, "text/html; charset=utf-8", html.replaceAll("http://localhost:32194", previewUrl));
    } catch (error) {
      send(res, error.code === "ENOENT" ? 404 : 500, "text/plain; charset=utf-8", "样式对比文件暂不可用。");
    }
    return;
  }
  forward(req, res);
});

// Forward the Next.js Fast Refresh connection along with normal page requests.
server.on("upgrade", (req, socket, head) => {
  const upstream = request({ hostname: host, port: devPort, path: req.url, method: req.method, headers: req.headers });
  socket.once("error", () => upstream.destroy());
  socket.once("close", () => upstream.destroy());
  upstream.once("response", () => socket.destroy());
  upstream.once("error", () => socket.destroy());
  upstream.once("upgrade", (incoming, devSocket, devHead) => {
    const headers = [];
    for (let i = 0; i < incoming.rawHeaders.length; i += 2) {
      headers.push(`${incoming.rawHeaders[i]}: ${incoming.rawHeaders[i + 1]}`);
    }
    socket.write([`HTTP/1.1 ${incoming.statusCode} ${incoming.statusMessage}`, ...headers, "", ""].join("\r\n"));
    if (devHead.length) socket.write(devHead);
    if (head.length) devSocket.write(head);
    devSocket.once("error", () => socket.destroy());
    devSocket.once("close", () => socket.destroy());
    socket.once("close", () => devSocket.destroy());
    socket.pipe(devSocket).pipe(socket);
  });
  upstream.end();
});

server.on("connection", socket => {
  sockets.add(socket);
  socket.once("close", () => sockets.delete(socket));
});

function stop() {
  server.close();
  for (const socket of sockets) socket.destroy();
  if (dev?.exitCode === null) dev.kill("SIGTERM");
}

server.once("error", error => {
  console.error(`无法监听 ${previewUrl}：${error.message}`);
  process.exitCode = 1;
  stop();
});
process.on("SIGINT", stop);
process.on("SIGTERM", stop);

server.listen(previewPort, host, () => {
  console.log(`ClawNote 本地预览 ${previewUrl}/clawnote`);
  if (relayOnly) return;
  dev = spawn(process.execPath, [
    require.resolve("next/dist/bin/next"), "dev", "--hostname", host, "--port", String(devPort),
  ], { cwd: root, stdio: "inherit", env: { ...process.env, CLAWNOTE_USER_PREVIEW: "1" } });
  dev.once("exit", code => {
    if (code !== null && code !== 0) process.exitCode = code;
    stop();
  });
  dev.once("error", error => {
    console.error(`无法启动 ClawNote：${error.message}`);
    process.exitCode = 1;
    stop();
  });
});
