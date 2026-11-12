import { parseGalleryIds } from "@/lib/asset-gallery";
import type { NextRequest } from "next/server";
import { AssetError, createAsset, listAssets, parseAssetUpload } from "@/lib/asset-library";
import { ASSET_KINDS, type AssetKind } from "@/lib/asset-library-types";
import { assetErrorResponse, assetResponse, requireAssetAccess } from "@/lib/asset-library-http";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
type Context = { params: { workspaceId: string } };

export async function GET(request: NextRequest, { params: { workspaceId } }: Context) {
  try {
    await requireAssetAccess(workspaceId, "read");
    const search = request.nextUrl.searchParams;
    const query = (search.get("q") ?? "").trim().slice(0, 120);
    const kind = search.get("kind") as AssetKind | null;
    const archived = search.get("archived") === "1";
    const ids = search.has("ids") ? parseGalleryIds(search.get("ids")) : undefined;
    const offset = Number(search.get("offset") ?? 0);
    if (kind && !ASSET_KINDS.includes(kind)) throw new AssetError("素材分类无效", 400);
    if (!Number.isSafeInteger(offset) || offset < 0) throw new AssetError("分页参数无效", 400);
    return assetResponse(await listAssets(workspaceId, { query, kind, archived, offset, ids }));
  } catch (error) {
    return assetErrorResponse(error);
  }
}

export async function POST(request: NextRequest, { params: { workspaceId } }: Context) {
  try {
    await requireAssetAccess(workspaceId, "write");
    const file = await parseAssetUpload(request);
    return assetResponse({ asset: await createAsset(workspaceId, file) }, 201);
  } catch (error) {
    return assetErrorResponse(error);
  }
}
