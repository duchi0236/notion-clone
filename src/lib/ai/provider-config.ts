import { getAiConfig } from "@/lib/ai-config";
import { decryptSecret } from "@/lib/crypto/secrets";
import { normalizeBaseUrl, type ChatProviderConfig } from "./openai-compatible";

export type BuiltinProviderId = "deepseek" | "openai" | "custom";

// Deterministic configuration problem: retrying the same job cannot help.
export class AgentConfigurationError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "AgentConfigurationError";
  }
}

export function isBuiltinProvider(provider: string | null | undefined): provider is BuiltinProviderId {
  return provider === "deepseek" || provider === "openai" || provider === "custom";
}

const PROVIDER_DEFAULTS: Record<
  BuiltinProviderId,
  { baseUrl: string; model: string; envKey: string; envModel: string; envBaseUrl: string }
> = {
  deepseek: {
    baseUrl: "https://api.deepseek.com",
    model: "deepseek-chat",
    envKey: "DEEPSEEK_API_KEY",
    envModel: "DEEPSEEK_MODEL",
    envBaseUrl: "DEEPSEEK_BASE_URL",
  },
  openai: {
    baseUrl: "https://api.openai.com/v1",
    model: "gpt-4o-mini",
    envKey: "OPENAI_API_KEY",
    envModel: "OPENAI_MODEL",
    envBaseUrl: "OPENAI_BASE_URL",
  },
  custom: {
    baseUrl: "",
    model: "",
    envKey: "OPENAI_API_KEY",
    envModel: "OPENAI_MODEL",
    envBaseUrl: "OPENAI_BASE_URL",
  },
};

// Resolve the workspace provider into a concrete request configuration.
// Throws a user-actionable error when the provider is selected but incomplete.
export async function getChatProviderConfig(workspaceId: string): Promise<ChatProviderConfig | null> {
  const config = await getAiConfig(workspaceId);
  if (!isBuiltinProvider(config.provider)) return null;

  const defaults = PROVIDER_DEFAULTS[config.provider];
  const storedKey = decryptSecret(config.apiKey);
  if (config.apiKey && !storedKey) {
    throw new AgentConfigurationError(
      "已保存的 API Key 无法解密：请确认 web 与 worker 使用相同的 CLAWNOTE_AI_ENCRYPTION_KEY / NEXTAUTH_SECRET",
    );
  }
  const apiKey = storedKey || process.env[defaults.envKey] || "";
  const baseUrl = normalizeBaseUrl(
    config.baseUrl || process.env[defaults.envBaseUrl] || defaults.baseUrl,
  );
  const model = config.model || process.env[defaults.envModel] || defaults.model;

  if (!apiKey) {
    throw new AgentConfigurationError(
      `未配置 ${config.provider} API Key：请在「设置 → 模型与媒体」填写，或设置 ${defaults.envKey} 环境变量`,
    );
  }
  if (!baseUrl) throw new AgentConfigurationError(`${config.provider} 缺少 Base URL`);
  if (!model) throw new AgentConfigurationError(`${config.provider} 缺少模型 ID`);

  return {
    id: config.provider,
    baseUrl,
    apiKey,
    model,
    temperature: config.temperature,
    maxTokens: config.maxTokens,
    supportsTools: true,
  };
}

// The built-in runtime is used when the workspace explicitly runs on DeepSeek,
// or on an OpenAI-compatible provider that already has a key configured. Other
// providers keep the existing OpenClaw path.
export async function resolveAgentRuntime(workspaceId: string): Promise<"builtin" | "openclaw"> {
  const config = await getAiConfig(workspaceId);
  if (config.provider === "deepseek") return "builtin";
  if (config.provider === "openai" || config.provider === "custom") {
    const hasKey = Boolean(decryptSecret(config.apiKey) || process.env.OPENAI_API_KEY);
    if (hasKey) return "builtin";
  }
  return "openclaw";
}
