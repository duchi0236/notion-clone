export const BUILTIN_AGENT_TOOL_NAMES = [
  "search_workspace",
  "read_document",
  "create_document_draft",
] as const;

export type BuiltinAgentToolName = (typeof BUILTIN_AGENT_TOOL_NAMES)[number];

export function isBuiltinAgentTool(name: string): name is BuiltinAgentToolName {
  return (BUILTIN_AGENT_TOOL_NAMES as readonly string[]).includes(name);
}
