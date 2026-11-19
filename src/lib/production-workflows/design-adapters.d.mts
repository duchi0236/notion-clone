export type Adapter = {
  id: string;
  label: string;
  run(context: {
    stage: string;
    input: any;
    signal: AbortSignal;
    emit: (message: string) => void;
  }): Promise<any>;
};
export const codex: string;
export const verifier: Adapter;
export function publicUrl(value: unknown): string;
export function loadAdapters<T extends Record<string, Adapter>>(extra: T): Promise<{
  defaults: Record<"research" | "organize" | "directions" | "design" | "verify" | keyof T, Adapter>;
  catalog: Record<"research" | "organize" | "directions" | "design" | "verify" | keyof T, Adapter[]>;
}>;
