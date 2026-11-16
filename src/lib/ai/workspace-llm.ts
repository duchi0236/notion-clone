import { ensureWorkspace } from "@/lib/clawnote-store";
import { llmComplete, llmConfigured, parseJsonLoose, type LlmMessage } from "@/lib/llm";
import { chatCompletion, type ChatMessage } from "./openai-compatible";
import { getChatProviderConfig } from "./provider-config";

// Prefer the workspace's configured model (DeepSeek / OpenAI-compatible), then
// fall back to deploy-level env keys. Used by summarize/tags/task extraction so
// choosing DeepSeek in Settings actually affects those features.
export async function completeForWorkspace(
  messages: LlmMessage[],
  maxTokens = 1024,
): Promise<string | null> {
  try {
    const { workspace } = await ensureWorkspace();
    const provider = await getChatProviderConfig(workspace.id);
    if (provider) {
      const result = await chatCompletion(provider, messages as ChatMessage[], undefined, { maxTokens });
      if (result.content && result.content.trim()) return result.content;
    }
  } catch (error) {
    console.warn(
      "[ai] workspace provider unavailable, falling back to env provider:",
      error instanceof Error ? error.message : error,
    );
  }
  return llmConfigured() ? llmComplete(messages, maxTokens) : null;
}

export async function completeJsonForWorkspace<T>(
  messages: LlmMessage[],
  maxTokens = 1024,
): Promise<T | null> {
  return parseJsonLoose<T>(await completeForWorkspace(messages, maxTokens));
}
