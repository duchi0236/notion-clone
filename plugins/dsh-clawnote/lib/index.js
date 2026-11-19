// DeepSeek Harness tool plugin for ClawNote.
//
// Registers a small, review-oriented tool set on ctx.tools. All calls go through
// ClawNote's existing Agent API (/api/agent/v1/*) with a scoped Agent Token, so
// permissions, workspace isolation and the draft-first workflow stay owned by
// ClawNote rather than being re-implemented here.
import { readFileSync } from "node:fs";
import { homedir } from "node:os";
import { join } from "node:path";

export const name = "clawnote";
export const inject = ["tools"];

const DEFAULT_BASE_URL = "http://127.0.0.1:32182";
const DEFAULT_TOKEN_FILE = "~/.clawnote/agent-token";
const PRODUCTION_BASE_URL = "https://clawnote.ink";
const PRODUCTION_TOKEN_FILE = "~/.clawnote/agent-token-production";
const DEFAULT_TIMEOUT_MS = 15_000;
const ENVIRONMENTS = ["development", "production"];

function expandHome(path) {
  if (path === "~") return homedir();
  if (path.startsWith("~/")) return join(homedir(), path.slice(2));
  return path;
}

function resolveConfig(config, environment) {
  const production = environment === "production";
  const baseUrl = String(production
    ? config.productionBaseUrl || process.env.CLAWNOTE_PRODUCTION_BASE_URL || PRODUCTION_BASE_URL
    : config.baseUrl || process.env.CLAWNOTE_BASE_URL || DEFAULT_BASE_URL)
    .trim()
    .replace(/\/+$/, "");
  const token = production ? config.productionToken : config.token;
  const tokenFile = production
    ? config.productionTokenFile || process.env.CLAWNOTE_PRODUCTION_AGENT_TOKEN_FILE || PRODUCTION_TOKEN_FILE
    : config.tokenFile || process.env.CLAWNOTE_AGENT_TOKEN_FILE || DEFAULT_TOKEN_FILE;
  const workflowTokenFile = production
    ? config.productionWorkflowTokenFile || process.env.CLAWNOTE_PRODUCTION_WORKFLOW_TOKEN_FILE || "~/.clawnote/workflow-token-production"
    : config.workflowTokenFile || process.env.CLAWNOTE_WORKFLOW_TOKEN_FILE || "~/.clawnote/workflow-token";
  const timeoutMs = Number(config.timeoutMs);
  return {
    environment,
    baseUrl,
    token: typeof token === "string" ? token.trim() : "",
    tokenFile: String(tokenFile).trim() || (production ? PRODUCTION_TOKEN_FILE : DEFAULT_TOKEN_FILE),
    workflowTokenFile: String(workflowTokenFile),
    timeoutMs: Number.isFinite(timeoutMs) && timeoutMs > 0 ? timeoutMs : DEFAULT_TIMEOUT_MS,
  };
}

function resolveToken(config) {
  if (config.token) return config.token;
  const fromEnv = config.environment === "production"
    ? process.env.CLAWNOTE_PRODUCTION_AGENT_TOKEN
    : process.env.CLAWNOTE_AGENT_TOKEN;
  if (fromEnv && fromEnv.trim()) return fromEnv.trim();
  try {
    return readFileSync(expandHome(config.tokenFile), "utf8").trim();
  } catch {
    return "";
  }
}

function requireString(args, key) {
  const value = args?.[key];
  if (typeof value !== "string" || !value.trim()) {
    throw new Error(`参数 ${key} 必须是非空字符串`);
  }
  return value.trim();
}

function optionalString(args, key) {
  const value = args?.[key];
  return typeof value === "string" && value.trim() ? value.trim() : undefined;
}

function clampInt(value, fallback, min, max) {
  const parsed = Number(value);
  if (!Number.isFinite(parsed)) return fallback;
  return Math.min(max, Math.max(min, Math.round(parsed)));
}

async function clawnoteRequest(config, path, { method = "GET", body, signal } = {}) {
  const token = config.workflowOnly ? readWorkflowToken(config.workflowTokenFile) : resolveToken(config);
  if (!token && config.workflowOnly) {
    const error = new Error("请在 ClawNote 的访问密钥中选择对应生产项目，然后把工作流密钥保存到 " + config.workflowTokenFile);
    error.status = 401;
    throw error;
  }
  if (!token) throw new Error(`未找到 ClawNote Agent Token（${config.environment === "production" ? "线上" : "开发"}）。请在对应环境的「设置 → API Token」创建，并保存到 ${config.tokenFile}。`);

  const timeout = AbortSignal.timeout(config.timeoutMs);
  const combined = signal ? AbortSignal.any([signal, timeout]) : timeout;

  let response;
  try {
    response = await fetch(`${config.baseUrl}${path}`, {
      method,
      redirect: "error",
      headers: {
        authorization: `Bearer ${token}`,
        ...(body !== undefined ? { "content-type": "application/json" } : {}),
      },
      ...(body !== undefined ? { body: JSON.stringify(body) } : {}),
      signal: combined,
    });
  } catch (error) {
    if (error?.name === "TimeoutError" || error?.name === "AbortError") {
      throw new Error(`ClawNote 请求超时（${config.timeoutMs}ms，${config.baseUrl}）`);
    }
    throw new Error(`无法连接 ClawNote（${config.baseUrl}）：${error?.message ?? error}`);
  }

  const text = await response.text();
  let payload;
  try {
    payload = text ? JSON.parse(text) : {};
  } catch {
    payload = { raw: text.slice(0, 500) };
  }

  if (!response.ok) {
    const detail = payload?.error || payload?.raw || text.slice(0, 300) || response.statusText;
    const error = new Error(`ClawNote ${response.status}：${detail}`);
    error.status = response.status;
    throw error;
  }
  return payload;
}

function text(text) {
  return [{ type: "text", text }];
}

function renderSearch(value) {
  const results = Array.isArray(value?.results) ? value.results : [];
  const source = value?.environment === "production" ? "ClawNote 线上环境" : "ClawNote 开发环境";
  if (!results.length) return `${source}没有找到与「${value?.query ?? ""}」相关的内容。`;
  const lines = [`${source}找到 ${results.length} 条与「${value.query}」相关的内容：`];
  results.forEach((item, index) => {
    const snippet = String(item?.snippet ?? "").replace(/\s+/g, " ").trim();
    lines.push(`${index + 1}. [${item?.type ?? "unknown"}] ${item?.title ?? "(untitled)"}`);
    lines.push(`   id: ${item?.id ?? ""}${snippet ? `\n   ${snippet}` : ""}`);
  });
  return lines.join("\n");
}

function renderDocument(value) {
  const document = value?.document ?? {};
  const content = String(document.content ?? document.contentText ?? "");
  const clipped = content.length > 12_000 ? `${content.slice(0, 12_000)}\n\n…（已截断，原文 ${content.length} 字）` : content;
  return [
    `《${document.title ?? "(untitled)"}》`,
    `id: ${document.id ?? ""}`,
    document.tags?.length ? `tags: ${document.tags.join(", ")}` : "",
    "",
    clipped || "（空文档）",
  ]
    .filter((line, index) => line !== "" || index === 3)
    .join("\n");
}

function renderRecords(value) {
  const rows = Array.isArray(value?.rows) ? value.rows : [];
  const name = value?.table?.name ?? value?.table?.id ?? "ClawNote 表格";
  if (!rows.length) return `${name} 没有记录。`;
  const compact = rows.slice(0, 20).map((row) => JSON.stringify(row.data ?? row));
  return [`${name} 共 ${rows.length} 行（最多展示 20 行）：`, ...compact].join("\n");
}

function renderDraft(value) {
  return [
    `已创建 ClawNote 文档草稿《${value?.title ?? "(untitled)"}》。`,
    `draftId: ${value?.draftId ?? ""}`,
    value?.changeSetId ? `changeSetId: ${value.changeSetId}` : "",
    "草稿不会直接修改正式文档；请在 ClawNote 的 AI 草稿页确认后再合并。",
  ]
    .filter(Boolean)
    .join("\n");
}

function createTools(config) {
  return [
    {
      name: "clawnote_search",
      description:
        "在选定的 ClawNote 环境搜索工作区文档、任务、表格记录和日历事件。回答或创建草稿前先用它读取上下文；" +
        "读取搜索结果时向 clawnote_read_document 传入结果的 id 和环境。query 传 * 可列出最近内容。",
      parameters: {
        type: "object",
        properties: {
          query: { type: "string", description: "搜索关键词；* 表示列出最近内容" },
          limit: { type: "integer", minimum: 1, maximum: 20, description: "最多返回条数，默认 8" },
          types: {
            type: "array",
            items: {
              type: "string",
              enum: ["document", "work-item", "record", "calendar-event"],
            },
            description: "限定资源类型；省略时搜索全部",
          },
        },
        required: ["query"],
        additionalProperties: false,
      },
      output: {
        schema: { type: "object" },
        render: (_args, value) => text(renderSearch(value)),
      },
      async execute(args, exec) {
        const query = requireString(args, "query");
        const limit = clampInt(args.limit, 8, 1, 20);
        const body = { query, limit };
        if (Array.isArray(args.types) && args.types.length) {
          body.resourceTypes = args.types.map(String);
        }
        const data = await clawnoteRequest(config, "/api/agent/v1/context/search", {
          method: "POST",
          body,
          signal: exec?.signal,
        });
        const results = Array.isArray(data.results) ? data.results : [];
        return { query, count: results.length, results };
      },
    },
    {
      name: "clawnote_read_document",
      description:
        "读取一篇 ClawNote 文档的正文（最多展示 12000 字）。只读取当前工作区中开启 AI 可读且未归档的文档。",
      parameters: {
        type: "object",
        properties: {
          id: { type: "string", description: "文档 id，来自 clawnote_search 的结果" },
        },
        required: ["id"],
        additionalProperties: false,
      },
      output: {
        schema: { type: "object" },
        render: (_args, value) => text(renderDocument(value)),
      },
      async execute(args, exec) {
        const id = requireString(args, "id");
        const data = await clawnoteRequest(config, `/api/agent/v1/documents/${encodeURIComponent(id)}`, {
          signal: exec?.signal,
        });
        return { document: data.document ?? data };
      },
    },
    {
      name: "clawnote_query_records",
      description:
        "查询 ClawNote 表格（Collection）中的记录，支持 limit 与 cursor 分页。只读取当前工作区。",
      parameters: {
        type: "object",
        properties: {
          tableId: { type: "string", description: "表格 id（Collection id）" },
          limit: { type: "integer", minimum: 1, maximum: 200, description: "最多返回行数，默认 50" },
          cursor: { type: "string", description: "上一页返回的 nextCursor" },
        },
        required: ["tableId"],
        additionalProperties: false,
      },
      output: {
        schema: { type: "object" },
        render: (_args, value) => text(renderRecords(value)),
      },
      async execute(args, exec) {
        const tableId = requireString(args, "tableId");
        const body = {
          tableId,
          limit: clampInt(args.limit, 50, 1, 200),
          ...(optionalString(args, "cursor") ? { cursor: optionalString(args, "cursor") } : {}),
        };
        const data = await clawnoteRequest(config, "/api/agent/v1/records/query", {
          method: "POST",
          body,
          signal: exec?.signal,
        });
        return {
          table: data.table ?? { id: tableId },
          rows: Array.isArray(data.rows) ? data.rows : [],
          nextCursor: data.nextCursor ?? null,
        };
      },
    },
    {
      name: "clawnote_create_draft",
      description:
        "把生成的内容保存为 ClawNote 待审阅的文档草稿。它不会直接创建或修改正式文档；用户确认草稿后才落成文档。" +
        "写之前建议先用 clawnote_search / clawnote_read_document 读取上下文。",
      parameters: {
        type: "object",
        properties: {
          title: { type: "string", description: "草稿标题，省略时由正文自动生成" },
          content: { type: "string", description: "草稿正文，纯文本或 Markdown" },
          idempotencyKey: {
            type: "string",
            minLength: 8,
            description: "可选：幂等键；同一键重复调用只创建一份草稿",
          },
        },
        required: ["content"],
        additionalProperties: false,
      },
      output: {
        schema: { type: "object" },
        render: (_args, value) => text(renderDraft(value)),
      },
      async execute(args, exec) {
        const content = requireString(args, "content");
        const body = {
          content,
          prompt: "dsh-clawnote-plugin",
          ...(optionalString(args, "title") ? { title: optionalString(args, "title") } : {}),
          ...(optionalString(args, "idempotencyKey")
            ? { idempotencyKey: optionalString(args, "idempotencyKey") }
            : {}),
        };
        const data = await clawnoteRequest(config, "/api/agent/v1/drafts", {
          method: "POST",
          body,
          signal: exec?.signal,
        });
        const draft = data.draft ?? data;
        return {
          draftId: draft?.id,
          title: draft?.title,
          status: draft?.properties?.status ?? "pending",
          changeSetId: data.changeSetId ?? null,
          note: "草稿需在 ClawNote 的 AI 草稿页确认后才会生成正式文档。",
        };
      },
    },
  ];
}

export async function apply(ctx, config) {
  const settings = config ?? {};
  const defaultEnvironment = settings.defaultEnvironment ?? "development";
  const environments = Object.fromEntries(ENVIRONMENTS.map((id) => [id, resolveConfig(settings, id)]));
  function configFor(environment = defaultEnvironment) {
    if (!ENVIRONMENTS.includes(environment)) throw new Error("未知的 ClawNote 环境");
    return environments[environment];
  }
  const tools = new Map(ENVIRONMENTS.map((id) => [id, createTools(configFor(id))]));
  for (const [index, tool] of tools.get(configFor().environment).entries()) {
    ctx.tools.register({
      ...tool,
      parameters: {
        ...tool.parameters,
        properties: {
          ...tool.parameters.properties,
          environment: { type: "string", enum: ENVIRONMENTS, description: "ClawNote 环境。development 为开发，production 为线上。继续读取搜索结果时请使用同一环境。" },
        },
      },
      async execute(args, exec) {
        const { environment, ...toolArgs } = args ?? {};
        const selected = configFor(environment).environment;
        const result = await tools.get(selected)[index].execute(toolArgs, exec);
        return { ...result, environment: selected };
      },
    });
  }

  // The browser panel cannot call ClawNote directly (different origin and the
  // token must stay on the host), so the plugin exposes a tiny same-origin
  // proxy on DSH's own web server.
  if (typeof ctx.inject !== "function") return;
  ctx.inject(["webServer", "connection"], (hostCtx) => {
    hostCtx.effect(() => {
      const disposers = Object.entries({ status: handleStatus, search: handleSearch, document: handleDocument, workflows: handleWorkflows })
        .map(([endpoint, handle]) => hostCtx.webServer.register({
          kind: "exact",
          path: `/clawnote/api/${endpoint}`,
          handler(request, response) {
            const rejection = hostCtx.connection.requestRejection(request);
            if (rejection !== undefined) {
              sendJson(response, rejection, { error: "请通过 DSH Web 打开 ClawNote 面板。" });
              return;
            }
            let selected;
            try {
              const url = new URL(request.url ?? "/", "http://localhost");
              selected = configFor(url.searchParams.get("environment") ?? undefined);
            } catch {
              sendJson(response, 400, { error: "未知的 ClawNote 环境" });
              return;
            }
            return handle(request, response, selected);
          },
        }));
      return () => {
        for (const dispose of disposers.reverse()) dispose();
      };
    }, "clawnote: browser proxy routes");
  });
}

function sendJson(response, status, payload) {
  const body = JSON.stringify(payload);
  response.writeHead(status, {
    "content-type": "application/json; charset=utf-8",
    "cache-control": "no-store",
  });
  response.end(body);
}

function readJsonBody(request, limit = 1_000_000) {
  return new Promise((resolve, reject) => {
    let raw = "";
    request.on("data", (chunk) => {
      raw += chunk;
      if (raw.length > limit) {
        reject(new Error("request body too large"));
        request.destroy();
      }
    });
    request.on("end", () => {
      try {
        resolve(raw ? JSON.parse(raw) : {});
      } catch {
        reject(new Error("invalid JSON body"));
      }
    });
    request.on("error", reject);
  });
}

function readWorkflowToken(path) {
  try { return readFileSync(expandHome(path), "utf8").trim(); }
  catch { return ""; }
}

async function handleWorkflows(request, response, config) {
  const url = new URL(request.url ?? "/", "http://localhost");
  const path = "/api/agent/v1/production/workflows";
  try {
    if (request.method === "GET") {
      const params = new URLSearchParams();
      for (const key of ["projectId", "runId"]) {
        if (url.searchParams.has(key)) params.set(key, url.searchParams.get(key));
      }
      const result = await clawnoteRequest({ ...config, workflowOnly:true }, path + (params.size ? "?" + params : ""));
      sendJson(response, 200, result);
      return;
    }
    if (request.method !== "POST" || !request.headers["content-type"]?.toLowerCase().startsWith("application/json")) {
      sendJson(response, 405, { error:"请选择一条变更和一个需求开发模式。" });
      return;
    }
    const body = await readJsonBody(request, 8_000);
    const result = await clawnoteRequest({ ...config, workflowOnly:true }, path, {
      method:"POST", body:{ projectId:body?.projectId, changeId:body?.changeId, mode:body?.mode, requestId:body?.requestId },
    });
    sendJson(response, 202, result);
  } catch (failure) {
    sendJson(response, failure?.status ?? 502, { error:failure?.message ?? String(failure) });
  }
}

async function handleStatus(request, response, config) {
  if (request.method !== "GET") {
    sendJson(response, 405, { error: "method not allowed" });
    return;
  }
  const tokenConfigured = Boolean(resolveToken(config));
  const started = Date.now();
  let reachable = false;
  let error;
  try {
    // Production restricts the infrastructure health route to the server.
    const probe = config.environment === "production" ? "/login" : "/api/health";
    const health = await fetch(`${config.baseUrl}${probe}`, {
      signal: AbortSignal.timeout(3_000),
    });
    reachable = health.ok;
    if (!health.ok) error = `HTTP ${health.status}`;
  } catch (failure) {
    error = failure?.name === "TimeoutError" ? "连接超时" : failure?.message ?? String(failure);
  }
  sendJson(response, 200, {
    environment: config.environment,
    baseUrl: config.baseUrl,
    tokenConfigured,
    reachable,
    latencyMs: Date.now() - started,
    ...(error ? { error } : {}),
  });
}

async function handleSearch(request, response, config) {
  if (request.method !== "POST") {
    sendJson(response, 405, { error: "method not allowed" });
    return;
  }
  try {
    const body = await readJsonBody(request);
    const query = typeof body.query === "string" ? body.query.trim() : "";
    if (!query) {
      sendJson(response, 400, { error: "query is required" });
      return;
    }
    const payload = { query, limit: clampInt(body.limit, 20, 1, 20) };
    if (Array.isArray(body.types) && body.types.length) {
      payload.resourceTypes = body.types.map(String);
    }
    const data = await clawnoteRequest(config, "/api/agent/v1/context/search", {
      method: "POST",
      body: payload,
    });
    const results = Array.isArray(data.results) ? data.results : [];
    sendJson(response, 200, { query, results });
  } catch (failure) {
    sendJson(response, 502, { error: failure?.message ?? String(failure) });
  }
}

async function handleDocument(request, response, config) {
  if (request.method !== "GET") {
    sendJson(response, 405, { error: "method not allowed" });
    return;
  }
  try {
    const url = new URL(request.url ?? "/", "http://localhost");
    const id = url.searchParams.get("id");
    if (!id) {
      sendJson(response, 400, { error: "id is required" });
      return;
    }
    const data = await clawnoteRequest(config, `/api/agent/v1/documents/${encodeURIComponent(id)}`);
    const document = data.document ?? data;

    // The agent API only exposes contentText, which is a placeholder for
    // HTML-rendered documents. In ClawNote's local mode the regular document
    // API is reachable without a session, so use it to restore the real body.
    // A deployment that requires a session simply answers 401 here and the
    // caller keeps the agent-API text.
    let contentHtml = "";
    try {
      const fullResponse = await fetch(
        `${config.baseUrl}/api/documents/${encodeURIComponent(id)}`,
        { signal: AbortSignal.timeout(8_000), headers: { accept: "application/json" } },
      );
      if (fullResponse.ok) {
        const payload = await fullResponse.json();
        const full = payload?.document;
        if (full && typeof full.contentHtml === "string" && full.contentHtml.length <= 8_000_000) {
          contentHtml = full.contentHtml;
        }
      }
    } catch {
      /* keep the agent-API text when the full document is unavailable */
    }

    sendJson(response, 200, {
      document,
      ...(contentHtml ? { contentHtml } : {}),
    });
  } catch (failure) {
    sendJson(response, 502, { error: failure?.message ?? String(failure) });
  }
}
