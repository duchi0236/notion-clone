import { NextRequest, NextResponse } from "next/server";
import { ensureWorkspace, UnauthorizedError } from "@/lib/clawnote-store";
import { permissionResponse, requireWorkspaceAccess } from "@/lib/permissions";
import { ProductionError } from "@/lib/production-records";
import { createChange } from "@/lib/production-workflows/changes";
import { addChangeLinks, readCenter } from "@/lib/production-workflows/center";

export const dynamic = "force-dynamic";

export async function GET(request: NextRequest) {
  try {
    const { workspace } = await ensureWorkspace();
    await requireWorkspaceAccess(workspace.id, "read");
    const params = request.nextUrl.searchParams;
    return NextResponse.json(await readCenter(workspace.id, {
      changesOnly: params.get("scope") === "changes",
      query: params.get("q")?.slice(0,500), app: params.get("app") ?? undefined,
      cursor: params.get("cursor") ?? undefined, runId: params.get("run") ?? undefined, selected: params.get("selected") ?? undefined,
    }));
  } catch (error) { return failure(error); }
}
export async function POST(request: NextRequest) {
  try {
    const { workspace, user } = await ensureWorkspace();
    await requireWorkspaceAccess(workspace.id, "write");
    const input = await request.json().catch(() => null);
    if (input?.action === "create-change") {
      const change = await createChange(workspace.id,user.id,input,request.headers.get("idempotency-key") ?? "");
      return NextResponse.json({ change },{ status:201 });
    }
    if (typeof input?.changeId !== "string" || input.changeId.length > 200) throw new ProductionError("变更标识无效");
    await addChangeLinks(workspace.id,user.id,input.changeId,input.links);
    return NextResponse.json({ saved: true });
  } catch (error) { return failure(error); }
}
function failure(error: unknown) {
  if (error instanceof ProductionError) return NextResponse.json({ error:error.message },{ status:error.status });
  if (error instanceof UnauthorizedError) return NextResponse.json({ error:"未登录" },{ status:401 });
  return permissionResponse(error);
}
