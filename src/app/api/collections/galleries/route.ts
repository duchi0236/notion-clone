import { NextRequest, NextResponse } from "next/server";
import { galleryViews, type GallerySource } from "@/lib/database-gallery";
import { permissionResponse, requireWorkspaceAccess } from "@/lib/permissions";
import { prisma } from "@/lib/prisma";

export const dynamic = "force-dynamic";

export async function GET(request: NextRequest) {
  const workspaceId = request.nextUrl.searchParams.get("workspaceId");
  if (!workspaceId) return NextResponse.json({ error: "请选择工作区" }, { status: 400 });

  try {
    await requireWorkspaceAccess(workspaceId);
    const collections = await prisma.collection.findMany({
      where: { workspaceId },
      orderBy: [{ name: "asc" }, { id: "asc" }],
      select: { id: true, name: true, views: true, base: { select: { name: true } } },
    });
    const sources: GallerySource[] = collections.flatMap(collection => {
      const views = galleryViews(collection.views).map(view => ({
        id: view.id, name: typeof view.name === "string" ? view.name : "画廊",
      }));
      return views.length ? [{ id: collection.id, name: collection.name, baseName: collection.base?.name ?? null, views }] : [];
    });
    return NextResponse.json({ sources }, { headers: { "Cache-Control": "private, no-store" } });
  } catch (error) {
    return permissionResponse(error);
  }
}
