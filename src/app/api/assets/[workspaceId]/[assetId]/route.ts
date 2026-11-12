import type { NextRequest } from "next/server";
import { openAsset, updateAsset } from "@/lib/asset-library";
import { assetErrorResponse, assetResponse, privateAssetHeaders, requireAssetAccess } from "@/lib/asset-library-http";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
type Context = { params: { workspaceId: string; assetId: string } };

export async function GET(request: NextRequest, { params: { workspaceId, assetId } }: Context) {
  try {
    await requireAssetAccess(workspaceId, "read");
    const { asset, stream } = await openAsset(workspaceId, assetId);
    const inline = asset.kind === "image" && request.nextUrl.searchParams.get("download") !== "1";
    const filename = encodeURIComponent(asset.originalName).replace(/['()*]/g, char => `%${char.charCodeAt(0).toString(16).toUpperCase()}`);
    return new Response(stream, { headers: {
      ...privateAssetHeaders,
      "Content-Type": inline ? asset.mime : "application/octet-stream",
      "Content-Length": String(asset.size),
      "Content-Disposition": `${inline ? "inline" : "attachment"}; filename*=UTF-8''${filename}`,
      "X-Content-Type-Options": "nosniff",
      "Cross-Origin-Resource-Policy": "same-origin",
      "Content-Security-Policy": "default-src 'none'; sandbox",
    } });
  } catch (error) {
    return assetErrorResponse(error);
  }
}

export async function PATCH(request: NextRequest, { params: { workspaceId, assetId } }: Context) {
  try {
    await requireAssetAccess(workspaceId, "write");
    return assetResponse({ asset: await updateAsset(workspaceId, assetId, await request.json().catch(() => null)) });
  } catch (error) {
    return assetErrorResponse(error);
  }
}
