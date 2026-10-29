import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { permissionResponse, requireDocumentAccess } from "@/lib/permissions";
import { DocumentWriteError, snapshotDocument } from "@/lib/document-history";
export async function GET(req: NextRequest, { params }: { params: { id: string } }) {
  try {
    await requireDocumentAccess(params.id, "read");
    const before = Number(new URL(req.url).searchParams.get("beforeVersion"));
    const rows = await prisma.documentVersion.findMany({ where: { documentId: params.id, ...(Number.isInteger(before) && before > 0 ? { version: { lt: before } } : {}) }, orderBy: { version: "desc" }, take: 51 });
    const versions = rows.slice(0, 50); const total = await prisma.documentVersion.count({ where: { documentId: params.id } });
    return NextResponse.json({ versions, total, hasMore: rows.length > 50, nextBeforeVersion: rows.length > 50 ? versions.at(-1)?.version : null });
  } catch (error) { return permissionResponse(error); }
}
export async function POST(req: NextRequest, { params }: { params: { id: string } }) {
  try {
    const { user, document } = await requireDocumentAccess(params.id, "write");
    const body = await req.json().catch(() => ({}));
    const version = await snapshotDocument(params.id, document.workspaceId, user.id, body);
    return NextResponse.json({ version }, { status: 201 });
  } catch (error) {
    if (error instanceof DocumentWriteError) return NextResponse.json({ error: error.message, code: error.code }, { status: error.status });
    return permissionResponse(error);
  }
}
