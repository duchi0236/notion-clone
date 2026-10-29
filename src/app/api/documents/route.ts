import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { ensureWorkspace } from "@/lib/clawnote-store";
import { createDocument, DocumentWriteError } from "@/lib/document-history";
import { permissionResponse, requireWorkspaceAccess } from "@/lib/permissions";
import { documentIndexSelect } from "@/lib/document-loading";

export const dynamic = "force-dynamic";

export async function GET(req: NextRequest) {
  try {
  const { user, workspace: defaultWorkspace } = await ensureWorkspace();
  const params = new URL(req.url).searchParams;
  const workspaceId = params.get("workspaceId") || defaultWorkspace.id;
  const { member } = await requireWorkspaceAccess(workspaceId, "read");
  const workspace = await prisma.workspace.findUniqueOrThrow({ where: { id: workspaceId }, select: { id: true, name: true } });
  const memberships = await prisma.workspaceMember.findMany({ where: { userId: user.id }, select: { role: true, workspace: { select: { id: true, name: true } } }, orderBy: { workspace: { createdAt: "asc" } } });
  const archived = params.get("archived");
  const archivedWhere =
    archived === "all"
      ? {}
      : archived === "true"
        ? { isArchived: true }
        : { isArchived: false };
  const documents = await prisma.document.findMany({
    where: { workspaceId: workspace.id, ...archivedWhere },
    orderBy: [{ sortIndex: "asc" }, { createdAt: "asc" }, { id: "asc" }],
    ...(params.get("view") === "index" ? { select: documentIndexSelect } : {}),
  });
  return NextResponse.json({ documents, workspace: { ...workspace, role: member.role }, workspaces: memberships.map(item => ({ ...item.workspace, role: item.role })), userId: user.id, environment: process.env.CLAWNOTE_INSTANCE_LABEL || null }, { headers: { "Cache-Control": "private, no-store" } });
  } catch (error) { return permissionResponse(error); }
}

export async function POST(req: NextRequest) {
  try {
    const { user, workspace: defaultWorkspace } = await ensureWorkspace();
    const body = await req.json().catch(() => ({}));
    const workspaceId = typeof body.workspaceId === "string" && body.workspaceId ? body.workspaceId : defaultWorkspace.id;
    await requireWorkspaceAccess(workspaceId, "write");
    const result = await createDocument(workspaceId, user.id, body, req.headers.get("idempotency-key"));
    return NextResponse.json(result, { status: result.replayed ? 200 : 201 });
  } catch (error) {
    if (error instanceof DocumentWriteError) return NextResponse.json({ error: error.message, code: error.code }, { status: error.status });
    return permissionResponse(error);
  }
}
