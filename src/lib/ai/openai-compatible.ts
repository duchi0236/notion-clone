// Minimal OpenAI-compatible chat client used by the built-in agent runtime.
// Works with DeepSeek, OpenAI, Moonshot, Qwen, vLLM and any endpoint that
// implements POST {baseUrl}/chat/completions with tool calling.

export type ChatMessage =
  | { role: "system" | "user"; content: string }
  | { role: "assistant"; content: string | null; tool_calls?: ToolCall[] }
  | { role: "tool"; tool_call_id: string; content: string };

export type ToolCall = {
  id: string;
  type: "function";
  function: { name: string; arguments: string };
};

export type ToolDefinition = {
  type: "function";
  function: {
    name: string;
    description: string;
    parameters: Record<string, unknown>;
  };
};

export type ChatProviderConfig = {
  id: string;
  baseUrl: string;
  apiKey: string;
  model: string;
  temperature: number;
  maxTokens: number;
  timeoutMs?: number;
  /** Providers without function calling can set this to false. */
  supportsTools?: boolean;
};

export type ChatCompletionResult = {
  content: string | null;
  toolCalls: ToolCall[];
  finishReason: string | null;
  usage: { promptTokens: number; completionTokens: number } | null;
  model: string;
};

const DEFAULT_TIMEOUT_MS = 120_000;

export function normalizeBaseUrl(baseUrl: string): string {
  const trimmed = (baseUrl || "").trim().replace(/\/+$/, "");
  return trimmed.endsWith("/chat/completions")
    ? trimmed.slice(0, -"/chat/completions".length)
    : trimmed;
}

export function parseToolArguments(raw: string): Record<string, unknown> {
  if (!raw || !raw.trim()) return {};
  let parsed: unknown;
  try {
    parsed = JSON.parse(raw);
  } catch {
    throw new Error(`工具参数不是合法 JSON：${raw.slice(0, 120)}`);
  }
  if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) {
    throw new Error("工具参数必须是 JSON 对象");
  }
  return parsed as Record<string, unknown>;
}

type RawToolCall = {
  id?: unknown;
  type?: unknown;
  function?: { name?: unknown; arguments?: unknown };
};

function normalizeToolCalls(raw: unknown): ToolCall[] {
  if (!Array.isArray(raw)) return [];
  return raw
    .map((item: RawToolCall, index) => {
      const name = item?.function?.name;
      if (typeof name !== "string" || !name) return null;
      const args = item.function?.arguments;
      return {
        id: typeof item.id === "string" && item.id ? item.id : `call_${index}`,
        type: "function" as const,
        function: {
          name,
          arguments: typeof args === "string" ? args : JSON.stringify(args ?? {}),
        },
      };
    })
    .filter((call): call is ToolCall => Boolean(call));
}

export async function chatCompletion(
  config: ChatProviderConfig,
  messages: ChatMessage[],
  tools?: ToolDefinition[],
  options?: { maxTokens?: number; timeoutMs?: number },
): Promise<ChatCompletionResult> {
  const baseUrl = normalizeBaseUrl(config.baseUrl);
  if (!baseUrl) throw new Error("模型 Base URL 为空");

  const body: Record<string, unknown> = {
    model: config.model,
    messages,
    temperature: config.temperature,
    max_tokens: options?.maxTokens ?? config.maxTokens,
    stream: false,
  };
  if (tools?.length && config.supportsTools !== false) {
    body.tools = tools;
    body.tool_choice = "auto";
  }

  const timeoutMs = options?.timeoutMs ?? config.timeoutMs ?? DEFAULT_TIMEOUT_MS;
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);

  try {
    let response: Response;
    try {
      response = await fetch(`${baseUrl}/chat/completions`, {
        method: "POST",
        headers: {
          "content-type": "application/json",
          authorization: `Bearer ${config.apiKey}`,
        },
        body: JSON.stringify(body),
        signal: controller.signal,
      });
    } catch (error) {
      if (error instanceof Error && error.name === "AbortError") {
        throw new Error(`模型请求超时（${Math.round(timeoutMs / 1000)} 秒）`);
      }
      throw error;
    }

    if (!response.ok) {
      const detail = (await response.text().catch(() => "")).slice(0, 300);
      if (response.status === 401) {
        throw new Error(`模型 API Key 无效或已过期（401）${detail ? `：${detail}` : ""}`);
      }
      throw new Error(`模型请求失败（${response.status}）${detail ? `：${detail}` : ""}`);
    }

    const data = (await response.json().catch(() => ({}))) as {
      model?: unknown;
      choices?: Array<{
        finish_reason?: unknown;
        message?: { content?: unknown; tool_calls?: unknown };
      }>;
      usage?: { prompt_tokens?: unknown; completion_tokens?: unknown };
    };

    const choice = data.choices?.[0];
    const message = choice?.message ?? {};
    const content = typeof message.content === "string" ? message.content : null;
    const toolCalls = normalizeToolCalls(message.tool_calls);

    return {
      content,
      toolCalls,
      finishReason: typeof choice?.finish_reason === "string" ? choice.finish_reason : null,
      usage:
        data.usage && typeof data.usage === "object"
          ? {
              promptTokens: Number(data.usage.prompt_tokens ?? 0),
              completionTokens: Number(data.usage.completion_tokens ?? 0),
            }
          : null,
      model: typeof data.model === "string" ? data.model : config.model,
    };
  } finally {
    clearTimeout(timer);
  }
}
