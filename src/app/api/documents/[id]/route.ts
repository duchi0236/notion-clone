import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { DocumentWriteError, updateDocument } from "@/lib/document-history";
import { permissionResponse, requireDocumentAccess } from "@/lib/permissions";
import { documentEtag } from "@/lib/document-loading";

export const dynamic = "force-dynamic";

export async function GET(req: NextRequest, { params }: { params: { id: string } }) {
  try {
    const { document: allowed } = await requireDocumentAccess(params.id, "read");
    if (new URL(req.url).searchParams.get("view") === "editor") {
      // Authorization always runs, including conditional requests. Never cache
      // one user's authorized response for another user/workspace.
      const headers = { "Cache-Control": "private, no-store", ETag: documentEtag(allowed.id, allowed.updatedAt) };
      if (req.headers.get("if-none-match") === headers.ETag) return new NextResponse(null, { status: 304, headers });
      const { contentJson: _unused, ...document } = allowed;
      return NextResponse.json({ document }, { headers });
    }
    const document = await prisma.document.findUnique({
      where: { id: params.id },
      include: {
        versions: { orderBy: { version: "desc" }, take: 20 },
        comments: { orderBy: { createdAt: "asc" } },
      },
    });
    if (!document) return NextResponse.json({ error: "Document not found" }, { status: 404 });
    return NextResponse.json({ document }, { headers: { "Cache-Control": "private, no-store" } });
  } catch (error) {
    return permissionResponse(error);
  }
}

export async function PUT(req: NextRequest, { params }: { params: { id: string } }) {
  try {
    const { document: existing, user } = await requireDocumentAccess(params.id, "write");
    const body = await req.json().catch(() => ({}));
    const result = await updateDocument(params.id, existing.workspaceId, user.id, body);
    return NextResponse.json(result);
  } catch (error) {
    if (error instanceof DocumentWriteError) return NextResponse.json({ error: error.message, code: error.code, currentUpdatedAt: error.currentUpdatedAt }, { status: error.status });
    return permissionResponse(error);
  }
}

export async function DELETE(req: NextRequest, { params }: { params: { id: string } }) {
  try {
    await requireDocumentAccess(params.id, "write");
    // ?permanent=true 彻底删除（不可恢复）；否则软删除进回收站
    const permanent = new URL(req.url).searchParams.get("permanent") === "true";
    if (permanent) {
      await prisma.document.delete({ where: { id: params.id } }).catch(() => null);
      return NextResponse.json({ ok: true, permanent: true });
    }
    const document = await prisma.document.update({
      where: { id: params.id },
      data: { isArchived: true, status: "ARCHIVED" },
    });
    return NextResponse.json({ document });
  } catch (error) {
    return permissionResponse(error);
  }
}
