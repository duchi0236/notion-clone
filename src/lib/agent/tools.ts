import { isBuiltinAgentTool } from "./tool-policy";
import { prisma } from "@/lib/prisma";
import { htmlToText } from "@/lib/clawnote-store";
import { createDocumentDraft } from "@/lib/commands";
import type { CommandContext } from "@/lib/commands";
import type { ToolDefinition } from "@/lib/ai/openai-compatible";

export type AgentToolContext = {
  workspaceId: string;
  userId: string;
  jobId: string;
  /** Model-provided tool call id; makes draft creation idempotent. */
  callId: string;
};

export type AgentToolResult = {
  summary: string;
  result: unknown;
};

export const AGENT_TOOL_DEFINITIONS: ToolDefinition[] = [
  {
    type: "function",
    function: {
      name: "search_workspace",
      description:
        "在当前工作区搜索文档、任务、表格记录和日历事件，返回可引用的 id 与摘要。修改或总结之前先用它读取上下文。",
      parameters: {
        type: "object",
        properties: {
          query: { type: "string", description: "搜索关键词，使用用户原话中的关键实体" },
          limit: { type: "integer", minimum: 1, maximum: 12, description: "最多返回条数，默认 8" },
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
    },
  },
  {
    type: "function",
    function: {
      name: "read_document",
      description:
        "读取一篇已开启 AI 可读的文档全文（最多返回 12000 字）。只能读取当前工作区的文档。",
      parameters: {
        type: "object",
        properties: {
          id: { type: "string", description: "文档 id，来自 search_workspace 的结果" },
        },
        required: ["id"],
        additionalProperties: false,
      },
    },
  },
  {
    type: "function",
    function: {
      name: "create_document_draft",
      description:
        "把要生成的内容保存为待审阅的文档草稿。它不会直接修改或创建正式文档；用户确认草稿后才会落成文档。",
      parameters: {
        type: "object",
        properties: {
          title: { type: "string", description: "草稿标题，省略时由内容自动生成" },
          content: { type: "string", description: "草稿正文，使用纯文本或 Markdown" },
        },
        required: ["content"],
        additionalProperties: false,
      },
    },
  },
];

export async function executeAgentTool(
  name: string,
  args: Record<string, unknown>,
  ctx: AgentToolContext,
): Promise<AgentToolResult> {
  switch (name) {
    case "search_workspace":
      return searchWorkspace(args, ctx);
    case "read_document":
      return readDocument(args, ctx);
    case "create_document_draft":
      return createDraft(args, ctx);
    default:
      throw new Error(`未知工具：${name}`);
  }
}

function asString(value: unknown): string {
  return typeof value === "string" ? value : "";
}

function clampLimit(value: unknown, fallback = 8): number {
  const parsed = Number(value);
  if (!Number.isFinite(parsed)) return fallback;
  return Math.min(12, Math.max(1, Math.round(parsed)));
}

function snippetOf(text: string | null | undefined, length = 240): string {
  return (text ?? "").replace(/\s+/g, " ").trim().slice(0, length);
}

async function searchWorkspace(args: Record<string, unknown>, ctx: AgentToolContext): Promise<AgentToolResult> {
  const query = asString(args.query).trim();
  if (!query) throw new Error("query 不能为空");
  const limit = clampLimit(args.limit);
  const requested = new Set(
    Array.isArray(args.types)
      ? args.types.map((type) => asString(type)).filter(Boolean)
      : ["document", "work-item", "record", "calendar-event"],
  );

  const [documents, rows, events] = await Promise.all([
    requested.has("document")
      ? prisma.document.findMany({
          where: {
            workspaceId: ctx.workspaceId,
            isArchived: false,
            agentReadable: true,
            OR: [
              { title: { contains: query, mode: "insensitive" } },
              { summary: { contains: query, mode: "insensitive" } },
              { contentText: { contains: query, mode: "insensitive" } },
            ],
          },
          orderBy: { updatedAt: "desc" },
          take: limit,
          select: { id: true, title: true, summary: true, contentText: true, updatedAt: true },
        })
      : Promise.resolve([]),
    requested.has("work-item") || requested.has("record")
      ? prisma.collectionRow.findMany({
          where: { collection: { workspaceId: ctx.workspaceId } },
          orderBy: { updatedAt: "desc" },
          take: 200,
          include: { collection: { select: { name: true, type: true } } },
        })
      : Promise.resolve([]),
    requested.has("calendar-event")
      ? prisma.calendarEvent.findMany({
          where: {
            workspaceId: ctx.workspaceId,
            ...(requested.has("calendar-event")
              ? {
                  OR: [
                    { title: { contains: query, mode: "insensitive" } },
                    { description: { contains: query, mode: "insensitive" } },
                  ],
                }
              : {}),
          },
          orderBy: { startsAt: "desc" },
          take: limit,
          select: { id: true, title: true, description: true, startsAt: true },
        })
      : Promise.resolve([]),
  ]);

  const results: Array<Record<string, unknown>> = [];
  for (const document of documents) {
    results.push({
      type: "document",
      id: document.id,
      title: document.title,
      snippet: snippetOf(document.summary ?? document.contentText),
      updatedAt: document.updatedAt,
    });
  }

  const lowerQuery = query.toLowerCase();
  for (const row of rows) {
    const type = row.collection.type === "TASKS" ? "work-item" : "record";
    if (!requested.has(type)) continue;
    const data = (row.data ?? {}) as Record<string, unknown>;
    if (data._archived) continue;
    if (!JSON.stringify(data).toLowerCase().includes(lowerQuery)) continue;
    results.push({
      type,
      id: row.id,
      title: asString(data.name) || row.collection.name,
      snippet: snippetOf(JSON.stringify(data)),
      updatedAt: row.updatedAt,
    });
  }

  for (const event of events) {
    results.push({
      type: "calendar-event",
      id: event.id,
      title: event.title,
      snippet: snippetOf(event.description) || event.startsAt.toISOString(),
      updatedAt: event.startsAt,
    });
  }

  return {
    summary: `找到 ${results.length} 条与「${query}」相关的内容`,
    result: { query, results: results.slice(0, limit) },
  };
}

async function readDocument(args: Record<string, unknown>, ctx: AgentToolContext): Promise<AgentToolResult> {
  const id = asString(args.id).trim();
  if (!id) throw new Error("id 不能为空");
  const document = await prisma.document.findFirst({
    where: { id, workspaceId: ctx.workspaceId, isArchived: false, agentReadable: true },
    select: {
      id: true,
      title: true,
      summary: true,
      contentText: true,
      tags: true,
      updatedAt: true,
    },
  });
  if (!document) throw new Error("文档不存在、已归档，或未开启 AI 可读");
  return {
    summary: `已读取《${document.title}》`,
    result: {
      id: document.id,
      title: document.title,
      summary: document.summary,
      tags: document.tags,
      updatedAt: document.updatedAt,
      content: document.contentText.slice(0, 12_000),
      truncated: document.contentText.length > 12_000,
    },
  };
}

async function createDraft(args: Record<string, unknown>, ctx: AgentToolContext): Promise<AgentToolResult> {
  const content = asString(args.content).trim();
  if (!content) throw new Error("content 不能为空");
  const title = asString(args.title).trim().slice(0, 120) || undefined;

  // A continued or retried job may ask for the same draft again. Reuse the
  // prior draft when the job, title, and text all match instead of duplicating.
  const contentText = htmlToText(`<p>${content}</p>`);
  const recentDrafts = await prisma.knowledgeObject.findMany({
    where: { workspaceId: ctx.workspaceId, type: "AI_DRAFT" },
    orderBy: { createdAt: "desc" },
    take: 20,
    select: { id: true, title: true, properties: true },
  });
  const existing = recentDrafts.find((item) => {
    const properties = (item.properties ?? {}) as Record<string, unknown>;
    return (
      properties.prompt === `agent-job:${ctx.jobId}` &&
      properties.contentText === contentText &&
      (!title || item.title === title)
    );
  });
  if (existing) {
    return {
      summary: `草稿《${existing.title}》已存在，未重复创建`,
      result: {
        draftId: existing.id,
        title: existing.title,
        status: "pending",
        deduplicated: true,
        note: "同一任务已生成过相同草稿，已复用原草稿，等待用户确认。",
      },
    };
  }

  const commandContext: CommandContext = {
    workspaceId: ctx.workspaceId,
    idempotencyKey: `job:${ctx.jobId}:tool:${ctx.callId}`,
    reason: `claw-agent:${ctx.jobId}`,
    actor: {
      type: "agent",
      userId: ctx.userId,
      agentId: "builtin",
      agentJobId: ctx.jobId,
      scopes: ["documents:draft"],
    },
  };

  const { draft, changeSetId } = await createDocumentDraft(commandContext, {
    title,
    content,
    prompt: `agent-job:${ctx.jobId}`,
  });

  return {
    summary: `已创建文档草稿《${draft.title}》`,
    result: {
      draftId: draft.id,
      title: draft.title,
      changeSetId,
      status: "pending",
      note: "草稿待用户在 AI 草稿页确认；确认前不会生成或修改正式文档。",
    },
  };
}
