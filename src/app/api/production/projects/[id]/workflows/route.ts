import { NextRequest, NextResponse } from "next/server";
import { ensureWorkspace, UnauthorizedError } from "@/lib/clawnote-store";
import { requireWorkspaceAccess, permissionResponse } from "@/lib/permissions";
import { getProductionProjectMetadata, ProductionError } from "@/lib/production-records";
import { createRun, getRun, mutateRun, overview, digest } from "@/lib/production-workflows/store";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET(req: NextRequest, { params }: { params: { id: string } }) {
  try {
    const { workspace } = await ensureWorkspace();
    await requireWorkspaceAccess(workspace.id, "read");
    await getProductionProjectMetadata(workspace.id, params.id);
    const id = req.nextUrl.searchParams.get("run");
    if (id) {
      const run = await getRun(workspace.id, params.id, id);
      return NextResponse.json({ run, specHash: run.design ? digest(run.design) : null });
    }
    return NextResponse.json(await overview(workspace.id, params.id,
      req.nextUrl.searchParams.get("document") ?? undefined, req.nextUrl.searchParams.get("cursor") ?? undefined));
  } catch (error) { return failure(error); }
}
export async function POST(req: NextRequest, { params }: { params: { id: string } }) {
  try {
    const { workspace, user } = await ensureWorkspace();
    await requireWorkspaceAccess(workspace.id, "write");
    if (Number(req.headers.get("content-length") ?? 0) > 40000) throw new ProductionError("请求内容过长", 413);
    const text = await req.text();
    if (text.length > 40000) throw new ProductionError("请求内容过长", 413);
    let body: Record<string, unknown>;
    try {
      body = JSON.parse(text);
      if (!body || typeof body !== "object" || Array.isArray(body)) throw new Error();
    } catch { throw new ProductionError("请求必须为 JSON 对象"); }
    const key = req.headers.get("idempotency-key") ?? "";
    const run = typeof body.runId === "string"
      ? await mutateRun(workspace.id, params.id, user.id, body.runId, body, key)
      : await createRun(workspace.id, params.id, user.id, body, key);
    return NextResponse.json({ run, specHash: run.design ? digest(run.design) : null });
  } catch (error) { return failure(error); }
}
function failure(error: unknown) {
  if (error instanceof ProductionError) return NextResponse.json({ error: error.message }, { status: error.status });
  if (error instanceof UnauthorizedError) return NextResponse.json({ error: "未登录" }, { status: 401 });
  if (error instanceof Error && error.message.includes("项目开发配置")) return NextResponse.json({ error: error.message }, { status: 503 });
  return permissionResponse(error);
}
