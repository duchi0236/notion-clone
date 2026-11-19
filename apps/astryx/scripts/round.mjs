#!/usr/bin/env node
// 记录一轮开发。令牌放在本目录 .round-token，或环境变量 CLAWNOTE_ROUND_TOKEN。
// 断网时先记在 .round/outbox，下次调用会补发。不会新建令牌。
import { createHash } from "node:crypto";
import { spawn } from "node:child_process";
import { mkdir, readdir, readFile, rm, writeFile } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const dir = path.join(root, ".round");
const outbox = path.join(dir, "outbox");
const api = process.env.CLAWNOTE_API ?? "http://127.0.0.1:32182";
const shotsDir = path.join(dir, "shots");

function args() {
  const list = process.argv.slice(3);
  const cut = list.indexOf("--");
  const flags = cut >= 0 ? list.slice(0, cut) : list;
  const rest = cut >= 0 ? list.slice(cut + 1) : [];
  const option = (name, fallback = "") => {
    const index = flags.indexOf(`--${name}`);
    return index >= 0 ? flags[index + 1] ?? fallback : fallback;
  };
  const many = name => flags.flatMap((item, index) => item === `--${name}` ? [flags[index + 1]] : []).filter(Boolean);
  return { option, many, flag: name => flags.includes(`--${name}`), rest };
}

async function token() {
  if (process.env.CLAWNOTE_ROUND_TOKEN) return process.env.CLAWNOTE_ROUND_TOKEN.trim();
  try { return (await readFile(path.join(root, ".round-token"), "utf8")).trim(); } catch { /* 下面给出同一个说明 */ }
  throw new Error("缺少令牌。请把只绑定本项目的令牌放进 .round-token，或设置 CLAWNOTE_ROUND_TOKEN。脚本不会自己创建令牌。");
}

async function readState() {
  try { return JSON.parse(await readFile(path.join(dir, "current.json"), "utf8")); } catch { return null; }
}
async function writeState(state) {
  await mkdir(dir, { recursive: true });
  await writeFile(path.join(dir, "current.json"), JSON.stringify(state, null, 2));
}

function headerKey(key) {
  return /^[\u0020-\u007e]+$/.test(key) ? key : createHash("sha256").update(key).digest("hex");
}

async function send(url, body, key) {
  await mkdir(outbox, { recursive: true });
  const file = path.join(outbox, `${key.replace(/[^\w.-]+/g, "_").slice(0, 120)}.json`);
  await writeFile(file, JSON.stringify({ url, body, key }));
  let response;
  try {
    response = await fetch(api + url, {
      method: "POST",
      headers: { "Content-Type": "application/json", Authorization: `Bearer ${await token()}`, "Idempotency-Key": headerKey(key) },
      body: JSON.stringify(body),
    });
  } catch (error) {
    throw new Error(`后端没有连上，这次操作留在 ${file}，下次会补发。${error.message}`);
  }
  const value = await response.json().catch(() => ({}));
  if (!response.ok) {
    await rm(file, { force: true });
    throw new Error(value.error || `请求失败（${response.status}）`);
  }
  await rm(file, { force: true });
  return value;
}

async function flush() {
  let names = [];
  try { names = await readdir(outbox); } catch { return; }
  for (const name of names.sort()) {
    const file = path.join(outbox, name);
    const item = JSON.parse(await readFile(file, "utf8"));
    const response = await fetch(api + item.url, {
      method: "POST",
      headers: { "Content-Type": "application/json", Authorization: `Bearer ${await token()}`, "Idempotency-Key": headerKey(item.key) },
      body: JSON.stringify(item.body),
    });
    if (!response.ok && response.status >= 500) throw new Error(`补发失败：${name}`);
    await rm(file, { force: true });
  }
}

async function projects() {
  const response = await fetch(api + "/api/production/projects", { headers: { Authorization: `Bearer ${await token()}` } });
  const value = await response.json();
  if (!response.ok) throw new Error(value.error || "读不到项目");
  return value.projects;
}

async function projectId() {
  const { option } = args();
  const chosen = option("project") || process.env.CLAWNOTE_PROJECT_ID || (await readState())?.projectId;
  if (chosen) return chosen;
  const list = await projects();
  const match = list.find(item => item.name === "ClawNote");
  if (!match) throw new Error("没有找到名为 ClawNote 的项目。用 --project 指定。");
  return match.id;
}

async function refresh(roundId) {
  const response = await fetch(`${api}/api/production/projects/${await projectId()}/rounds/${roundId}`, { headers: { Authorization: `Bearer ${await token()}` } });
  const value = await response.json();
  if (!response.ok) throw new Error(value.error || "读不到这一轮");
  return value;
}

async function mutate(roundId, body) {
  const project = await projectId();
  let revision = (await readState())?.roundId === roundId ? (await readState()).revision : undefined;
  if (revision === undefined) revision = (await refresh(roundId)).round.revision;
  try {
    const result = await send(`/api/production/projects/${project}/rounds/${roundId}`, { ...body, expectedRevision: revision }, body.key);
    const round = result.round ?? (await refresh(roundId)).round;
    await writeState({ projectId: project, roundId: round.id, revision: round.revision, title: round.title });
    return { ...result, round };
  } catch (error) {
    if (!String(error.message).includes("已更新")) throw error;
    const latest = await refresh(roundId);
    const result = await send(`/api/production/projects/${project}/rounds/${roundId}`, { ...body, expectedRevision: latest.round.revision }, `${body.key}-retry`);
    const round = result.round ?? (await refresh(roundId)).round;
    await writeState({ projectId: project, roundId: round.id, revision: round.revision, title: round.title });
    return { ...result, round };
  }
}

async function shoot(url, viewport, theme) {
  const { chromium } = await import("playwright");
  const [width, height] = viewport.split("x").map(Number);
  const browser = await chromium.launch({ headless: true });
  try {
    const page = await browser.newPage({ viewport: { width, height }, deviceScaleFactor: 1 });
    if (theme === "dark") await page.addInitScript(() => localStorage.setItem("clawnote.theme", "dark"));
    await page.goto(url, { waitUntil: "domcontentloaded", timeout: 30000 });
    await page.waitForSelector(".cn-devtrail-stopbutton, body", { timeout: 15000 }).catch(() => undefined);
    await page.waitForTimeout(800);
    return await page.screenshot({ type: "png" });
  } finally {
    await browser.close();
  }
}

async function diff(before, after) {
  const { PNG } = await import("pngjs");
  const left = PNG.sync.read(before);
  const right = PNG.sync.read(after);
  if (left.width !== right.width || left.height !== right.height) return { regions: [], width: right.width, height: right.height };
  const cell = 24;
  const hot = [];
  for (let y = 0; y < left.height; y += cell) {
    for (let x = 0; x < left.width; x += cell) {
      let changed = 0;
      let seen = 0;
      for (let yy = y; yy < Math.min(left.height, y + cell); yy += 2) {
        for (let xx = x; xx < Math.min(left.width, x + cell); xx += 2) {
          const index = (yy * left.width + xx) * 4;
          const distance = Math.abs(left.data[index] - right.data[index]) + Math.abs(left.data[index + 1] - right.data[index + 1]) + Math.abs(left.data[index + 2] - right.data[index + 2]);
          seen += 1;
          if (distance > 48) changed += 1;
        }
      }
      if (seen && changed / seen > 0.08) hot.push([Math.floor(x / cell), Math.floor(y / cell)]);
    }
  }
  const used = new Set(hot.map(([x, y]) => `${x},${y}`));
  const pending = new Set(used);
  const regions = [];
  for (const key of pending) {
    if (!pending.has(key)) continue;
    const [startX, startY] = key.split(",").map(Number);
    const stack = [[startX, startY]];
    pending.delete(key);
    let minX = startX, maxX = startX, minY = startY, maxY = startY;
    while (stack.length) {
      const [x, y] = stack.pop();
      minX = Math.min(minX, x); maxX = Math.max(maxX, x); minY = Math.min(minY, y); maxY = Math.max(maxY, y);
      for (const [nx, ny] of [[x + 1, y], [x - 1, y], [x, y + 1], [x, y - 1]]) {
        const next = `${nx},${ny}`;
        if (pending.has(next)) { pending.delete(next); stack.push([nx, ny]); }
      }
    }
    regions.push({ x: minX * cell, y: minY * cell, width: (maxX - minX + 1) * cell, height: (maxY - minY + 1) * cell });
  }
  regions.sort((a, b) => b.width * b.height - a.width * a.height);
  return { regions: regions.slice(0, 12), width: right.width, height: right.height };
}

async function open() {
  const { option, flag } = args();
  const project = await projectId();
  const key = option("key") || `open-${Date.now()}`;
  const result = await send(`/api/production/projects/${project}/rounds`, {
    title: option("title"),
    summary: option("summary"),
    ask: { text: option("ask"), quoted: flag("quoted") },
    repoRoot: option("repo") || root,
    backfill: flag("backfill"),
    source: option("source"),
    externalId: option("external"),
    startedAt: option("started"),
  }, key);
  const round = result.round ?? (result.receipt?.roundId ? (await refresh(result.receipt.roundId)).round : null);
  if (!round) throw new Error("没有得到轮次编号");
  await writeState({ projectId: project, roundId: round.id, revision: round.revision, title: round.title });
  console.log(`已开一轮：${round.title}（${round.id}）`);
}

async function shot() {
  const { option, flag } = args();
  const state = await readState();
  if (!state?.roundId) throw new Error("还没有开一轮。先运行 round open。");
  const pageName = option("page");
  const url = option("url");
  if (!pageName || !url) throw new Error("需要 --page 和 --url");
  const side = flag("before") ? "before" : "after";
  const themes = option("theme") === "light" || option("theme") === "dark" ? [option("theme")] : ["light", "dark"];
  const viewports = ["1440x900", "390x844"];
  await mkdir(path.join(shotsDir, state.roundId), { recursive: true });
  for (const viewport of viewports) {
    for (const theme of themes) {
      const image = await shoot(url, viewport, theme);
      const file = path.join(shotsDir, state.roundId, `${pageName}-${viewport}-${theme}-${side}.png`);
      await writeFile(file, image);
      let regions = [];
      let imageWidth = null;
      let imageHeight = null;
      if (side === "after") {
        try {
          const before = await readFile(path.join(shotsDir, state.roundId, `${pageName}-${viewport}-${theme}-before.png`));
          const compared = await diff(before, image);
          regions = compared.regions;
          imageWidth = compared.width;
          imageHeight = compared.height;
        } catch { /* 没有改之前的图时，不标改动区域。 */ }
      }
      if (!imageWidth) {
        const { PNG } = await import("pngjs");
        const decoded = PNG.sync.read(image);
        imageWidth = decoded.width;
        imageHeight = decoded.height;
      }
      const imageKey = createHash("sha256").update(image).digest("hex").slice(0, 12);
      const key = option("key") || `shot-${state.roundId}-${viewport}-${theme}-${side}-${imageKey}`;
      await mutate(state.roundId, {
        key, action: "shot", page: pageName, side, viewport, theme,
        imageBase64: Buffer.from(image).toString("base64"), regions, imageWidth, imageHeight,
        note: option("note"), view: option("view"), capturedAt: option("captured"),
      });
      console.log(`已记录截图：${pageName} ${viewport} ${theme} ${side === "before" ? "改之前" : "改之后"}`);
    }
  }
}

async function check() {
  const { option, rest } = args();
  const state = await readState();
  if (!state?.roundId) throw new Error("还没有开一轮。先运行 round open。");
  if (!rest.length) throw new Error("用法：round check --kind build -- npm run build");
  const started = Date.now();
  const child = spawn(rest[0], rest.slice(1), { cwd: root, shell: false });
  let output = "";
  child.stdout.on("data", chunk => { output += chunk; process.stdout.write(chunk); });
  child.stderr.on("data", chunk => { output += chunk; process.stderr.write(chunk); });
  const exitCode = await new Promise(resolve => child.on("close", resolve));
  const key = option("key") || `check-${state.roundId}-${started}`;
  await mutate(state.roundId, {
    key, action: "check", kind: option("kind") || "build", result: exitCode === 0 ? "PASS" : "FAIL",
    command: rest.join(" "), exitCode, durationMs: Date.now() - started, log: output.slice(-8000), scope: option("scope"),
  });
  console.log(exitCode === 0 ? "检查通过，已记录。" : "检查失败，失败记录已保留。");
  process.exitCode = exitCode ?? 1;
}

async function commit() {
  const state = await readState();
  if (!state?.roundId) throw new Error("还没有开一轮。先运行 round open。");
  const git = (cmd) => new Promise(resolve => {
    const child = spawn("git", cmd, { cwd: root });
    let output = "";
    child.stdout.on("data", chunk => { output += chunk; });
    child.on("close", code => resolve({ code, output: output.trim() }));
  });
  const inside = await git(["rev-parse", "--is-inside-work-tree"]);
  const head = inside.code === 0 ? await git(["rev-parse", "HEAD"]) : { output: "" };
  const branch = inside.code === 0 ? await git(["rev-parse", "--abbrev-ref", "HEAD"]) : { output: "" };
  const status = inside.code === 0 ? await git(["status", "--porcelain"]) : { output: "" };
  await mutate(state.roundId, {
    key: `revision-${state.roundId}-${head.output || "none"}-${status.output ? "dirty" : "clean"}`,
    action: "revision", repo: root, commit: head.output || null, branch: branch.output || null, dirty: Boolean(status.output),
  });
  console.log(head.output ? `已关联 ${head.output.slice(0, 8)}${status.output ? "，还有未提交的改动" : ""}` : "这个目录还不是独立的 Git 仓库，已记为没有提交。");
}

async function close() {
  const { option, many } = args();
  const state = await readState();
  if (!state?.roundId) throw new Error("还没有开一轮。先运行 round open。");
  const result = await mutate(state.roundId, {
    key: option("key") || `close-${state.roundId}`,
    action: "close", changed: many("changed"), remaining: many("remaining"), summary: option("summary"), closedAt: option("closed"),
  });
  console.log(`这一轮已结束：${result.round?.title ?? state.title}`);
}

async function status() {
  const state = await readState();
  if (!state) return console.log("当前没有进行中的轮次。");
  const detail = await refresh(state.roundId);
  console.log(`${detail.round.title} · ${detail.round.status} · 修订 ${detail.round.revision} · 检查 ${detail.checks.length} · 截图 ${detail.shots.length}`);
}

async function importHistory() {
  const source = pathToFileURL(path.join(root, "src/components/clawnote/production/development-records.ts")).href;
  const child = spawn(process.execPath, ["--experimental-strip-types", "--input-type=module", "-e", `import { clawnoteDevelopment } from ${JSON.stringify(source)}; process.stdout.write(JSON.stringify(clawnoteDevelopment.rounds));`], { cwd: root });
  let raw = "";
  child.stdout.on("data", chunk => { raw += chunk; });
  const code = await new Promise(resolve => child.on("close", resolve));
  if (code !== 0 || !raw) throw new Error("读不到已有的 9 轮记录");
  const rounds = JSON.parse(raw);
  const project = await projectId();
  for (const round of rounds) {
    const opened = await send(`/api/production/projects/${project}/rounds`, {
      title: round.title, summary: round.summary, ask: round.ask, repoRoot: root, backfill: true,
      source: round.source, externalId: round.id, startedAt: `${round.date}T02:00:00.000Z`,
    }, `backfill-${round.id}-open`);
    const id = opened.round?.id ?? opened.receipt?.roundId;
    if (!id) throw new Error(`补录失败：${round.title}`);
    let revision = opened.round?.revision;
    if (!revision) revision = (await refresh(id)).round.revision;
    await writeState({ projectId: project, roundId: id, revision, title: round.title });
    for (const [shotIndex, item] of round.shots.entries()) {
      for (const side of ["before", "after"]) {
        if (!item[side]) continue;
        const file = path.join(root, "src/assets/development-rounds", `${item[side]}.png`);
        const image = await readFile(file);
        let regions = [];
        let imageWidth = null;
        let imageHeight = null;
        if (side === "after" && item.before) {
          const compared = await diff(await readFile(path.join(root, "src/assets/development-rounds", `${item.before}.png`)), image);
          regions = compared.regions;
          imageWidth = compared.width;
          imageHeight = compared.height;
        }
        await mutate(id, {
          key: `backfill-${round.id}-shot-${shotIndex}-${side}`,
          action: "shot", page: item.page, side, viewport: "1440x900", theme: "light",
          imageBase64: image.toString("base64"), regions, imageWidth, imageHeight,
          note: item.note ?? "", view: item.view ?? "", capturedAt: `${item.capturedOn}T02:00:00.000Z`,
        });
      }
    }
    for (const [index, note] of round.checked.entries()) {
      await mutate(id, {
        key: `backfill-${round.id}-check-${index}`, action: "check", kind: "manual", result: "PASS",
        origin: "backfill", note, command: "", scope: "补录",
      });
    }
    try {
      await mutate(id, {
        key: `backfill-${round.id}-close`, action: "close", changed: round.changed, remaining: round.remaining,
        summary: round.summary, closedAt: `${round.date}T10:00:00.000Z`,
      });
    } catch (error) {
      if (!String(error.message).includes("已经结束")) throw error;
    }
    console.log(`已补录：${round.title}`);
  }
  await rm(path.join(dir, "current.json"), { force: true });
  console.log("补录完成。当前没有进行中的轮次。");
}

const commands = { open, shot, check, commit, close, status, import: importHistory };
const name = process.argv[2];
if (!commands[name]) {
  console.log("用法：node scripts/round.mjs <open|shot|check|commit|close|status|import>");
  process.exit(1);
}
await flush();
await commands[name]();
