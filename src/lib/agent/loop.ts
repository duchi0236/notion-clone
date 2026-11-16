import type {
  ChatCompletionResult,
  ChatMessage,
  ToolCall,
} from "@/lib/ai/openai-compatible";

export type ToolLoopEvent =
  | { type: "assistant"; round: number; result: ChatCompletionResult }
  | { type: "tool-start"; round: number; call: ToolCall }
  | { type: "tool-end"; round: number; call: ToolCall; summary: string }
  | { type: "tool-error"; round: number; call: ToolCall; error: string };

export type ToolLoopResult = {
  /** Final assistant text; empty when the loop hit the round limit. */
  text: string;
  rounds: number;
  /** True when the model still wanted tools after the last allowed round. */
  exhausted: boolean;
};

export type ToolLoopInput = {
  messages: ChatMessage[];
  callModel: (messages: ChatMessage[]) => Promise<ChatCompletionResult>;
  callTool: (call: ToolCall) => Promise<{ content: string; summary: string }>;
  maxRounds?: number;
  /** Observability hook; errors thrown here abort the loop. */
  onEvent?: (event: ToolLoopEvent) => Promise<void> | void;
};

const DEFAULT_MAX_ROUNDS = 8;
const MAX_TOOL_CONTENT_CHARS = 8_000;

// Pure tool-calling loop: no database or provider coupling, so it can be tested
// with fake model/tool functions. The runtime layer is responsible for turning
// events into AgentStep audit rows.
export async function runToolLoop(input: ToolLoopInput): Promise<ToolLoopResult> {
  const maxRounds = Math.max(1, input.maxRounds ?? DEFAULT_MAX_ROUNDS);
  const messages = input.messages;

  for (let round = 1; round <= maxRounds; round += 1) {
    const result = await input.callModel(messages);
    await input.onEvent?.({ type: "assistant", round, result });

    if (result.toolCalls.length === 0) {
      return { text: (result.content ?? "").trim(), rounds: round, exhausted: false };
    }

    messages.push({
      role: "assistant",
      content: result.content,
      tool_calls: result.toolCalls,
    });

    for (const call of result.toolCalls) {
      await input.onEvent?.({ type: "tool-start", round, call });
      try {
        const output = await input.callTool(call);
        messages.push({
          role: "tool",
          tool_call_id: call.id,
          content: output.content.slice(0, MAX_TOOL_CONTENT_CHARS),
        });
        await input.onEvent?.({ type: "tool-end", round, call, summary: output.summary });
      } catch (error) {
        const message = error instanceof Error ? error.message : String(error);
        messages.push({
          role: "tool",
          tool_call_id: call.id,
          content: JSON.stringify({ error: message }),
        });
        await input.onEvent?.({ type: "tool-error", round, call, error: message });
      }
    }

    if (round === maxRounds) {
      return { text: (result.content ?? "").trim(), rounds: round, exhausted: true };
    }
  }

  return { text: "", rounds: maxRounds, exhausted: true };
}
