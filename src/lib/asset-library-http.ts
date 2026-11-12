import { NextResponse } from "next/server";
import { AssetError, checkWorkspaceId } from "@/lib/asset-library";
import { PermissionError, requireWorkspaceAccess } from "@/lib/permissions";

export const privateAssetHeaders = { "Cache-Control": "private, no-store" };

export async function requireAssetAccess(workspaceId: string, permission: "read" | "write") {
  checkWorkspaceId(workspaceId);
  await requireWorkspaceAccess(workspaceId, permission);
}

export function assetResponse(body: unknown, status = 200) {
  return NextResponse.json(body, { status, headers: privateAssetHeaders });
}

export function assetErrorResponse(error: unknown) {
  if (error instanceof AssetError || error instanceof PermissionError) return assetResponse({ error: error.message }, error.status);
  console.error("Asset library request failed", (error as NodeJS.ErrnoException)?.code ?? (error as Error)?.name);
  return assetResponse({ error: "暂时无法访问素材库，请重试" }, 500);
}
