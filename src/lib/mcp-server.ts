import { prisma } from "@/lib/prisma";
import { getAuthCore } from "@/lib/auth-core";
import { authenticateAgentRequest, AgentAuthError, type AgentScope } from "@/lib/agent-auth";
import { createDocument, updateDocument, DocumentWriteError } from "@/lib/document-history";
import { markdownToHtml } from "@/lib/markdown";
import { issuerUrl } from "@/lib/oidc";
import { CLAWNOTE_WIDGET_URI, renderClawNoteWidgetHtml } from "@/lib/mcp-widget";

export type McpPrincipal = {
  authKind: "oauth" | "agent_token";
  userId: string;
  userName: string;
  workspaceId: string;
  workspaceName: string;
  scopes: string[] | null; // null => full OAuth user session
};

export class McpUnauthorizedError extends Error {
  constructor(message = "Authentication required") {
    super(message);
  }
}

export class McpForbiddenError extends Error {
  constructor(message: string) {
    super(message);
  }
}

function extractBearer(req: Request): string {
  const auth = req.headers.get("authorization") ?? "";
  if (auth.startsWith("Bearer ")) return auth.slice(7).trim();
  const apiKey = req.headers.get("x-api-key") ?? "";
  return apiKey.trim();
}

export async function resolveMcpPrincipal(req: Request): Promise<McpPrincipal> {
  const token = extractBearer(req);
  if (!token) throw new McpUnauthorizedError("Missing Bearer token");

  if (token.startsWith("cln_")) {
    try {
      const agent = await authenticateAgentRequest(req, []);
      const [user, workspace] = await Promise.all([
        prisma.user.findUnique({ where: { id: agent.userId }, select: { id: true, name: true, email: true } }),
        prisma.workspace.findUnique({ where: { id: agent.workspaceId }, select: { id: true, name: true } }),
      ]);
      if (!user || !workspace) throw new McpUnauthorizedError("Workspace or user not found");
      return {
        authKind: "agent_token",
        userId: user.id,
        userName: user.name || user.email?.split("@")[0] || "你",
        workspaceId: workspace.id,
        workspaceName: workspace.name,
        scopes: agent.scopes,
      };
    } catch (err) {
      if (err instanceof AgentAuthError) {
        if (err.status === 403) throw new McpForbiddenError(err.message);
        throw new McpUnauthorizedError(err.message);
      }
      throw new McpUnauthorizedError();
    }
  }

  try {
    const core = await getAuthCore();
    const claims = await core.verify(token);
    const user = await prisma.user.findUnique({
      where: { id: claims.sub },
      select: { id: true, name: true, email: true, tokenVersion: true },
    });
    if (!user || user.tokenVersion !== claims.tv) {
      throw new McpUnauthorizedError("Token revoked or user not found");
    }
    let workspace = await prisma.workspace.findFirst({
      where: { ownerId: user.id },
      orderBy: { createdAt: "asc" },
      select: { id: true, name: true },
    });
    if (!workspace) {
      const member = await prisma.workspaceMember.findFirst({
        where: { userId: user.id },
        orderBy: { createdAt: "asc" },
        select: { workspace: { select: { id: true, name: true } } },
      });
      workspace = member?.workspace ?? null;
    }
    if (!workspace) {
      workspace = await prisma.workspace.create({
        data: {
          name: `${user.name || user.email?.split("@")[0] || "我的"} 的知识库`,
          icon: "📄",
          description: "个人文档与知识库",
          ownerId: user.id,
          members: { create: { userId: user.id, role: "OWNER" } },
        },
        select: { id: true, name: true },
      });
    }
    return {
      authKind: "oauth",
      userId: user.id,
      userName: user.name || user.email?.split("@")[0] || "你",
      workspaceId: workspace.id,
      workspaceName: workspace.name,
      scopes: null,
    };
  } catch (err) {
    if (err instanceof McpUnauthorizedError || err instanceof McpForbiddenError) throw err;
    throw new McpUnauthorizedError("Invalid or expired access token");
  }
}

function requireScope(principal: McpPrincipal, scope: AgentScope) {
  if (principal.scopes !== null && !principal.scopes.includes(scope)) {
    throw new McpForbiddenError(`API Key 缺少 ${scope} 权限，请在 ClawNote /tokens 中补充授权或改用 OAuth 登录。`);
  }
}

function greetingText(userName: string): string {
  const hour = (new Date().getUTCHours() + 8) % 24;
  const period = hour < 6 ? "夜深了" : hour < 12 ? "早上好" : hour < 14 ? "中午好" : hour < 18 ? "下午好" : "晚上好";
  return `${period}，${userName}`;
}

function docUrl(workspaceId: string, docId?: string): string {
  const base = `${issuerUrl()}/clawnote?workspace=${encodeURIComponent(workspaceId)}`;
  return docId ? `${base}&doc=${encodeURIComponent(docId)}` : base;
}

function contentToHtml(content: string, format?: string): string {
  if (format === "html") return content || "<p></p>";
  return markdownToHtml(content);
}

const WIDGET_META = {
  "openai/outputTemplate": CLAWNOTE_WIDGET_URI,
  "openai/widgetAccessible": true,
  "openai/toolInvocation/invoking": "正在连接 ClawNote…",
  "openai/toolInvocation/invoked": "已同步 ClawNote",
};

export const MCP_TOOLS = [
  {
    name: "clawnote_home",
    description: "打开 ClawNote 工作区主页，查看最近更新的文章与快速搜索/新建卡片。",
    inputSchema: {
      type: "object",
      properties: {
        limit: { type: "integer", minimum: 1, maximum: 20, description: "返回的最近文档数量，默认 10" },
      },
    },
    annotations: { readOnlyHint: true, openWorldHint: false, destructiveHint: false },
    _meta: WIDGET_META,
  },
  {
    name: "clawnote_search_pages",
    description: "在 ClawNote 工作区中按关键词搜索文章标题或正文，传 * 可列出最近文档。",
    inputSchema: {
      type: "object",
      properties: {
        query: { type: "string", description: "搜索关键词，或 * 查看最近文档" },
        limit: { type: "integer", minimum: 1, maximum: 20, description: "最大返回条数，默认 10" },
      },
      required: ["query"],
    },
    annotations: { readOnlyHint: true, openWorldHint: false, destructiveHint: false },
    _meta: WIDGET_META,
  },
  {
    name: "clawnote_read_page",
    description: "读取 ClawNote 中单篇文章的完整正文、标签和直达链接。支持按 documentId 或精确标题查找。",
    inputSchema: {
      type: "object",
      properties: {
        documentId: { type: "string", description: "文档 ID（优先）" },
        title: { type: "string", description: "若不知道 ID，可按文档标题匹配" },
      },
    },
    annotations: { readOnlyHint: true, openWorldHint: false, destructiveHint: false },
    _meta: WIDGET_META,
  },
  {
    name: "clawnote_create_page",
    description: "像写入 Notion 一样，在 ClawNote 工作区直接创建一篇新的正式文章（支持 Markdown 排版），并生成版本快照与搜索索引。",
    inputSchema: {
      type: "object",
      properties: {
        title: { type: "string", description: "文章标题" },
        content: { type: "string", description: "文章正文（推荐使用标准 Markdown，也支持纯文本或 HTML）" },
        format: { type: "string", enum: ["markdown", "html"], description: "正文格式，默认 markdown" },
        icon: { type: "string", description: "可选 emoji 图标，例如 📝" },
        tags: { type: "array", items: { type: "string" }, description: "可选标签列表" },
        parentId: { type: "string", description: "可选父文档 ID（作为子页面挂载到指定目录下）" },
        idempotencyKey: { type: "string", description: "可选幂等键，避免网络重试时重复建页" },
      },
      required: ["title", "content"],
    },
    annotations: { readOnlyHint: false, openWorldHint: false, destructiveHint: false },
    _meta: {
      ...WIDGET_META,
      "openai/toolInvocation/invoking": "正在将文章写入 ClawNote…",
      "openai/toolInvocation/invoked": "文章已写入 ClawNote",
    },
  },
  {
    name: "clawnote_update_page",
    description: "向 ClawNote 已有文章追加内容或替换正文，自动保留历史版本快照以便随时回滚。",
    inputSchema: {
      type: "object",
      properties: {
        documentId: { type: "string", description: "目标文档 ID" },
        title: { type: "string", description: "若未传 documentId，可按精确标题查找" },
        content: { type: "string", description: "要追加或替换的正文内容（支持 Markdown）" },
        mode: { type: "string", enum: ["append", "replace"], description: "append 追加到末尾（默认），replace 整篇替换" },
        format: { type: "string", enum: ["markdown", "html"], description: "正文格式，默认 markdown" },
        newTitle: { type: "string", description: "可选修改标题" },
        tags: { type: "array", items: { type: "string" }, description: "可选覆盖标签列表" },
      },
      required: ["content"],
    },
    annotations: { readOnlyHint: false, openWorldHint: false, destructiveHint: false },
    _meta: {
      ...WIDGET_META,
      "openai/toolInvocation/invoking": "正在更新 ClawNote 文档…",
      "openai/toolInvocation/invoked": "ClawNote 文档已更新",
    },
  },
];

function toolResult(text: string, structuredContent: Record<string, unknown>) {
  return {
    content: [{ type: "text", text }],
    structuredContent,
    _meta: WIDGET_META,
  };
}

export async function handleMcpJsonRpc(principal: McpPrincipal, msg: Record<string, unknown>) {
  const id = msg.id ?? null;
  const method = String(msg.method ?? "");
  const params = (msg.params && typeof msg.params === "object" ? msg.params : {}) as Record<string, unknown>;

  if (method === "initialize") {
    const requestedVersion = typeof params.protocolVersion === "string" ? params.protocolVersion : "2025-03-26";
    return {
      jsonrpc: "2.0",
      id,
      result: {
        protocolVersion: requestedVersion,
        capabilities: {
          tools: { listChanged: false },
          resources: { listChanged: false },
        },
        serverInfo: { name: "clawnote-mcp", version: "1.0.0" },
        instructions:
          "ClawNote 是用户的个人知识库与文档工作台。可用 clawnote_home / clawnote_search_pages 查找文档，clawnote_read_page 读全文，clawnote_create_page 直接把文章写入 ClawNote，clawnote_update_page 追加或修改已有文章。",
      },
    };
  }

  if (method === "ping") {
    return { jsonrpc: "2.0", id, result: {} };
  }

  if (method === "tools/list") {
    return { jsonrpc: "2.0", id, result: { tools: MCP_TOOLS } };
  }

  if (method === "resources/list") {
    return {
      jsonrpc: "2.0",
      id,
      result: {
        resources: [
          {
            uri: CLAWNOTE_WIDGET_URI,
            name: "ClawNote 工作台视图",
            description: "在 ChatGPT 内嵌渲染 ClawNote 首页、搜索与文章卡片",
            mimeType: "text/html+skybridge",
          },
        ],
      },
    };
  }

  if (method === "resources/read") {
    const uri = String(params.uri ?? "");
    if (uri !== CLAWNOTE_WIDGET_URI) {
      return { jsonrpc: "2.0", id, error: { code: -32602, message: `Unknown resource URI: ${uri}` } };
    }
    return {
      jsonrpc: "2.0",
      id,
      result: {
        contents: [
          {
            uri: CLAWNOTE_WIDGET_URI,
            mimeType: "text/html+skybridge",
            text: renderClawNoteWidgetHtml(),
            _meta: {
              "openai/widgetPrefersBorder": false,
              "openai/widgetDomain": issuerUrl(),
              "openai/widgetCSP": { connect_domains: [], resource_domains: [] },
            },
          },
        ],
      },
    };
  }

  if (method === "tools/call") {
    const name = String(params.name ?? "");
    const args = (params.arguments && typeof params.arguments === "object" ? params.arguments : {}) as Record<string, unknown>;

    try {
      const result = await executeTool(principal, name, args);
      return { jsonrpc: "2.0", id, result };
    } catch (err) {
      if (err instanceof McpForbiddenError || err instanceof DocumentWriteError) {
        return { jsonrpc: "2.0", id, result: { isError: true, content: [{ type: "text", text: err.message }] } };
      }
      const message = err instanceof Error ? err.message : "Tool execution failed";
      return { jsonrpc: "2.0", id, result: { isError: true, content: [{ type: "text", text: message }] } };
    }
  }

  return { jsonrpc: "2.0", id, error: { code: -32601, message: `Method not found: ${method}` } };
}

async function executeTool(principal: McpPrincipal, name: string, args: Record<string, unknown>) {
  const workspaceUrl = docUrl(principal.workspaceId);

  if (name === "clawnote_home" || name === "clawnote_search_pages") {
    requireScope(principal, "knowledge:read");
    const rawQuery = name === "clawnote_home" ? "*" : String(args.query ?? "*").trim() || "*";
    const wildcard = rawQuery === "*";
    const limit = Math.min(20, Math.max(1, Number(args.limit ?? 10) || 10));
    const docs = await prisma.document.findMany({
      where: {
        workspaceId: principal.workspaceId,
        isArchived: false,
        ...(principal.authKind === "agent_token" ? { agentReadable: true } : {}),
        ...(wildcard
          ? {}
          : {
              OR: [
                { title: { contains: rawQuery, mode: "insensitive" } },
                { contentText: { contains: rawQuery, mode: "insensitive" } },
                { summary: { contains: rawQuery, mode: "insensitive" } },
              ],
            }),
      },
      orderBy: { updatedAt: "desc" },
      take: limit,
      select: { id: true, title: true, icon: true, summary: true, tags: true, updatedAt: true, contentText: true },
    });

    const mapped = docs.map((d) => ({
      id: d.id,
      title: d.title,
      icon: d.icon || "📄",
      summary: d.summary || d.contentText.slice(0, 140),
      tags: d.tags,
      updatedAt: d.updatedAt.toISOString(),
      url: docUrl(principal.workspaceId, d.id),
    }));

    const text =
      mapped.length === 0
        ? `在 ClawNote「${principal.workspaceName}」中没有找到匹配的文档。`
        : mapped.map((d, i) => `${i + 1}. ${d.icon} **${d.title}**（${d.url}）`).join("\n");

    return toolResult(text, {
      view: "home",
      userName: principal.userName,
      workspaceName: principal.workspaceName,
      workspaceUrl,
      greeting: greetingText(principal.userName),
      query: wildcard ? "" : rawQuery,
      documents: mapped,
    });
  }

  if (name === "clawnote_read_page") {
    requireScope(principal, "documents:read");
    const documentId = typeof args.documentId === "string" ? args.documentId.trim() : "";
    const title = typeof args.title === "string" ? args.title.trim() : "";
    if (!documentId && !title) {
      throw new Error("请提供 documentId 或 title");
    }
    const doc = await prisma.document.findFirst({
      where: {
        workspaceId: principal.workspaceId,
        isArchived: false,
        ...(principal.authKind === "agent_token" ? { agentReadable: true } : {}),
        ...(documentId ? { id: documentId } : { title: { contains: title, mode: "insensitive" } }),
      },
      orderBy: { updatedAt: "desc" },
      select: { id: true, title: true, icon: true, tags: true, summary: true, contentText: true, updatedAt: true },
    });
    if (!doc) {
      throw new Error("在当前 ClawNote 工作区未找到该文档");
    }
    const url = docUrl(principal.workspaceId, doc.id);
    return toolResult(`# ${doc.title}\n\n${doc.contentText.slice(0, 12000)}\n\n直达链接：${url}`, {
      view: "page",
      statusText: "已从 ClawNote 读取",
      userName: principal.userName,
      workspaceName: principal.workspaceName,
      workspaceUrl,
      document: {
        id: doc.id,
        title: doc.title,
        icon: doc.icon || "📄",
        tags: doc.tags,
        summary: doc.summary,
        contentText: doc.contentText.slice(0, 12000),
        updatedAt: doc.updatedAt.toISOString(),
        url,
      },
    });
  }

  if (name === "clawnote_create_page") {
    requireScope(principal, "documents:merge");
    const title = String(args.title ?? "").trim() || "未命名文档";
    const rawContent = String(args.content ?? "").trim();
    if (!rawContent) throw new Error("content 不能为空");
    const format = args.format === "html" ? "html" : "markdown";
    const contentHtml = contentToHtml(rawContent, format);
    const parentId = typeof args.parentId === "string" && args.parentId.trim() ? args.parentId.trim() : null;
    if (parentId) {
      const parent = await prisma.document.findFirst({
        where: { id: parentId, workspaceId: principal.workspaceId, isArchived: false },
        select: { id: true },
      });
      if (!parent) throw new Error("指定的 parentId 父文档不存在");
    }

    const requestKey = typeof args.idempotencyKey === "string" && args.idempotencyKey.trim()
      ? `mcp:${args.idempotencyKey.trim()}`
      : undefined;

    const { document, replayed } = await createDocument(
      principal.workspaceId,
      principal.userId,
      {
        title,
        icon: typeof args.icon === "string" && args.icon.trim() ? args.icon.trim() : "📝",
        parentId,
        type: "DOC",
        tags: Array.isArray(args.tags) ? args.tags.map(String) : ["ChatGPT"],
        contentHtml,
        agentReadable: true,
        agentWritable: true,
      },
      requestKey,
    );

    const url = docUrl(principal.workspaceId, document.id);
    const actionLabel = replayed ? "已命中幂等记录" : "已新建并保存至 ClawNote";
    return toolResult(`${actionLabel}：**${document.title}**\n\n直达链接：${url}`, {
      view: "page",
      statusText: actionLabel,
      userName: principal.userName,
      workspaceName: principal.workspaceName,
      workspaceUrl,
      document: {
        id: document.id,
        title: document.title,
        icon: document.icon || "📝",
        tags: document.tags,
        summary: document.summary,
        contentText: document.contentText,
        updatedAt: document.updatedAt.toISOString(),
        url,
      },
    });
  }

  if (name === "clawnote_update_page") {
    requireScope(principal, "documents:merge");
    const documentId = typeof args.documentId === "string" ? args.documentId.trim() : "";
    const titleQuery = typeof args.title === "string" ? args.title.trim() : "";
    const rawContent = String(args.content ?? "").trim();
    if (!documentId && !titleQuery) throw new Error("请提供 documentId 或 title");
    if (!rawContent) throw new Error("content 不能为空");

    const existing = await prisma.document.findFirst({
      where: {
        workspaceId: principal.workspaceId,
        isArchived: false,
        ...(documentId ? { id: documentId } : { title: titleQuery }),
      },
      orderBy: { updatedAt: "desc" },
    });
    if (!existing) throw new Error("未找到要更新的文档");

    const format = args.format === "html" ? "html" : "markdown";
    const incomingHtml = contentToHtml(rawContent, format);
    const mode = args.mode === "replace" ? "replace" : "append";
    const nextHtml = mode === "replace" ? incomingHtml : `${existing.contentHtml || ""}\n${incomingHtml}`;

    const { document } = await updateDocument(existing.id, principal.workspaceId, principal.userId, {
      ...(typeof args.newTitle === "string" && args.newTitle.trim() ? { title: args.newTitle.trim() } : {}),
      ...(Array.isArray(args.tags) ? { tags: args.tags.map(String) } : {}),
      contentHtml: nextHtml,
      reason: `chatgpt-mcp-${mode}`,
    });

    const url = docUrl(principal.workspaceId, document.id);
    return toolResult(`已更新文章：**${document.title}**（已保留历史版本快照）\n\n直达链接：${url}`, {
      view: "page",
      statusText: "已更新并保存版本快照",
      userName: principal.userName,
      workspaceName: principal.workspaceName,
      workspaceUrl,
      document: {
        id: document.id,
        title: document.title,
        icon: document.icon || "📄",
        tags: document.tags,
        summary: document.summary,
        contentText: document.contentText,
        updatedAt: document.updatedAt.toISOString(),
        url,
      },
    });
  }

  throw new Error(`未知工具：${name}`);
}
