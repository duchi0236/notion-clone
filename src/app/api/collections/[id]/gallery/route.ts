import { NextRequest, NextResponse } from "next/server";
import { applyView } from "@/components/clawnote/bitable/fieldMeta";
import { galleryFields, galleryRowCover, galleryRowData, galleryRowProperties, galleryRowTitle, galleryViews } from "@/lib/database-gallery";
import { createDocumentInTransaction, withDocumentLock } from "@/lib/document-history";
import { PermissionError, requireWorkspaceAccess, permissionResponse } from "@/lib/permissions";
import { prisma } from "@/lib/prisma";

export const dynamic = "force-dynamic";

async function loadView(request: NextRequest, id: string, permission: "read" | "write") {
  const workspaceId = request.nextUrl.searchParams.get("workspaceId");
  const viewId = request.nextUrl.searchParams.get("viewId");
  if (!workspaceId || !viewId) throw new PermissionError("请选择数据库画廊", 400);
  const access = await requireWorkspaceAccess(workspaceId, permission);
  const collection = await prisma.collection.findFirst({
    where: { id, workspaceId },
    select: { id: true, name: true, schema: true, views: true },
  });
  const view = collection && galleryViews(collection.views).find(candidate => candidate.id === viewId);
  if (!collection || !view) throw new PermissionError("找不到这个数据库画廊", 404);
  return { workspaceId, collection, view, fields: galleryFields(collection.schema), ...access };
}

export async function GET(request: NextRequest, { params }: { params: { id: string } }) {
  try {
    const { workspaceId, collection, view, fields, member } = await loadView(request, params.id, "read");
    const rows = await prisma.collectionRow.findMany({
      where: {
        collectionId: collection.id,
        OR: [{ documentId: null }, { document: { is: { workspaceId, isArchived: false } } }],
      },
      orderBy: [{ sortIndex: "asc" }, { id: "asc" }],
      select: {
        id: true, data: true, sortIndex: true, createdAt: true, updatedAt: true, createdBy: true, updatedBy: true,
        document: { select: { id: true, title: true, coverImage: true } },
      },
    });
    const mapped = rows.map(row => ({
      ...row, data: galleryRowData(row.data), createdAt: row.createdAt.toISOString(), updatedAt: row.updatedAt.toISOString(),
    }));
    const byId = new Map(mapped.map(row => [row.id, row]));
    const visible = applyView(
      mapped, fields,
      Array.isArray(view.filters) ? view.filters : [],
      Array.isArray(view.sorts) ? view.sorts : [],
      "",
      Array.isArray(view.filterGroup?.conditions) ? view.filterGroup : undefined,
    );
    return NextResponse.json({
      gallery: {
        name: typeof view.name === "string" ? view.name : collection.name,
        canCreatePages: member.role !== "GUEST",
        coverFit: view.coverFit === "contain" ? "contain" : "cover",
        cards: visible.map(row => {
          const document = byId.get(row.id)?.document;
          return {
            rowId: row.id,
            id: document?.id ?? null,
            title: document?.title ?? galleryRowTitle(row.data, fields),
            coverImage: galleryRowCover(row.data, view) ?? document?.coverImage ?? null,
            properties: galleryRowProperties(row.data, fields, view),
          };
        }),
      },
    }, { headers: { "Cache-Control": "private, no-store" } });
  } catch (error) {
    return permissionResponse(error);
  }
}

export async function POST(request: NextRequest, { params }: { params: { id: string } }) {
  try {
    const { workspaceId, collection, view, fields, user } = await loadView(request, params.id, "write");
    const body = await request.json().catch(() => null);
    if (typeof body?.rowId !== "string" || !body.rowId) throw new PermissionError("请选择一条记录", 400);

    const result = await withDocumentLock(`gallery-row-page:${body.rowId}`, async tx => {
      const row = await tx.collectionRow.findFirst({
        where: { id: body.rowId, collectionId: collection.id, collection: { workspaceId } },
        select: { id: true, documentId: true, data: true, document: { select: { id: true, workspaceId: true, isArchived: true } } },
      });
      if (!row) throw new PermissionError("找不到这条记录", 404);
      if (row.documentId) {
        if (row.document?.workspaceId !== workspaceId || row.document.isArchived) {
          throw new PermissionError("此记录的页面不可用", 404);
        }
        return { documentId: row.documentId, created: false };
      }

      const data = galleryRowData(row.data);
      const document = await createDocumentInTransaction(tx, workspaceId, user.id, {
        title: galleryRowTitle(data, fields), coverImage: galleryRowCover(data, view),
      });
      const linked = await tx.collectionRow.updateMany({
        where: { id: row.id, collectionId: collection.id, documentId: null },
        data: { documentId: document.id },
      });
      if (linked.count !== 1) throw new PermissionError("记录的页面已更新，请重试", 409);
      return { documentId: document.id, created: true };
    });
    return NextResponse.json({ documentId: result.documentId }, { status: result.created ? 201 : 200 });
  } catch (error) {
    return permissionResponse(error);
  }
}
