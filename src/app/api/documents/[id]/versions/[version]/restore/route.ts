import { NextRequest, NextResponse } from "next/server";
import { permissionResponse, requireDocumentAccess } from "@/lib/permissions";
import { DocumentWriteError, restoreDocument } from "@/lib/document-history";
export async function POST(req: NextRequest, { params }: { params: { id: string; version: string } }) {
  try {
    const version = Number(params.version);
    if (!Number.isInteger(version) || version < 1) return NextResponse.json({ error: "Invalid version number" }, { status: 400 });
    const { user, document } = await requireDocumentAccess(params.id, "write");
    const body = await req.json().catch(() => ({}));
    const restored = await restoreDocument(params.id, document.workspaceId, user.id, version, body);
    return NextResponse.json({ document: restored, restoredFrom: version });
  } catch (error) {
    if (error instanceof DocumentWriteError) return NextResponse.json({ error: error.message, code: error.code }, { status: error.status });
    return permissionResponse(error);
  }
}
