import type {
  DevAcceptanceDecision,
  DevEventKind,
  DevImplementationStatus,
  DevVerificationStatus,
} from "./contract.ts";

export function implementationAfterEvent(
  current: DevImplementationStatus,
  kind: DevEventKind,
): DevImplementationStatus {
  if (kind === "STARTED" || kind === "STEP" || kind === "RETRIED" || kind === "PAUSED" || kind === "FAILED") {
    if (current === "IMPLEMENTED" || current === "REWORK") return "REWORK";
    return "IN_PROGRESS";
  }
  if (kind === "COMPLETED") return "IMPLEMENTED";
  return current;
}

export function implementationAfterAcceptance(
  current: DevImplementationStatus,
  decision: DevAcceptanceDecision,
): DevImplementationStatus {
  if (decision === "REJECTED") return "REWORK";
  return current;
}

export type VerificationRecord = { result: DevVerificationStatus };

/**
 * Derive cycle verification status from recorded results.
 * Empty, missing, or UNKNOWN results are not treated as a pass.
 */
export function deriveVerificationStatus(records: VerificationRecord[]): DevVerificationStatus {
  if (records.length === 0) return "NOT_RUN";
  if (records.some((item) => item.result === "FAILED")) return "FAILED";
  if (records.some((item) => item.result === "ERROR")) return "ERROR";
  if (records.some((item) => item.result === "EVIDENCE_STALE")) return "EVIDENCE_STALE";
  const passed = records.filter((item) => item.result === "PASSED_IN_SCOPE");
  const unresolved = records.filter((item) => item.result === "NOT_RUN" || item.result === "UNKNOWN");
  if (passed.length > 0 && unresolved.length === 0 && passed.length === records.length) {
    return "PASSED_IN_SCOPE";
  }
  if (passed.length > 0 && unresolved.length > 0) return "UNKNOWN";
  if (records.every((item) => item.result === "NOT_RUN")) return "NOT_RUN";
  return "UNKNOWN";
}
