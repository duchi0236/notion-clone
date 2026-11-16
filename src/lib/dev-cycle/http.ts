import { NextRequest, NextResponse } from "next/server";
import { ensureWorkspace, UnauthorizedError } from "@/lib/clawnote-store";
import { permissionResponse, requireWorkspaceAccess } from "@/lib/permissions";
import { DevCycleError } from "./errors.ts";

export async function readJsonObject(req: NextRequest): Promise<Record<string, unknown>> {
  const body = await req.json().catch(() => null);
  if (!body || typeof body !== "object" || Array.isArray(body)) {
    throw new DevCycleError("请求体必须是对象", 400, "INVALID_JSON");
  }
  return body as Record<string, unknown>;
}

export function devCycleResponse(error: unknown) {
  if (error instanceof DevCycleError) {
    return NextResponse.json({ error: error.message, code: error.code }, { status: error.status });
  }
  if (error instanceof UnauthorizedError) {
    return NextResponse.json({ error: "未登录" }, { status: 401 });
  }
  return permissionResponse(error);
}

export async function withDevCycleAccess(permission: "read" | "write") {
  const { workspace, user } = await ensureWorkspace();
  await requireWorkspaceAccess(workspace.id, permission);
  return { workspace, user };
}
