import { NextRequest, NextResponse } from "next/server";
import { permissionResponse, requireSessionUser, requireWorkspaceAccess } from "@/lib/permissions";
import { prisma } from "@/lib/prisma";
import { readProductionGitBaseline } from "@/lib/production-git";
import { getProductionProjectMetadata, ProductionError } from "@/lib/production-records";

export const dynamic = "force-dynamic";

export async function GET(req: NextRequest, { params }: { params: { id: string } }) {
  const host = req.headers.get("host") ?? "";
  const localHost = /^(localhost|127\.0\.0\.1|\[::1\])(:\d+)?$/i.test(host);
  const fetchSite = req.headers.get("sec-fetch-site");
  if (process.env.CLAWNOTE_LOCAL_MODE !== "1" || !process.env.CLAWNOTE_PRODUCTION_GIT_ROOTS ||
    !localHost || (fetchSite && fetchSite !== "same-origin" && fetchSite !== "none")) {
    return NextResponse.json({ error: "当前实例未开启本机 Git 读取。可手动登记代码版本。", code: "GIT_DISABLED" }, { status: 403 });
  }

  try {
    const user = await requireSessionUser();
    const workspace = await prisma.workspace.findFirst({
      where: { ownerId: user.id },
      orderBy: { createdAt: "asc" },
      select: { id: true },
    });
    if (!workspace) throw new ProductionError("生产工作空间不存在", 404, "WORKSPACE_NOT_FOUND");
    await requireWorkspaceAccess(workspace.id, "owner");
    const project = await getProductionProjectMetadata(workspace.id, params.id);
    const baseline = await readProductionGitBaseline(project.root);
    return NextResponse.json({ baseline }, { headers: { "Cache-Control": "no-store" } });
  } catch (error) {
    if (error instanceof ProductionError) {
      return NextResponse.json({ error: error.message, code: error.code }, { status: error.status });
    }
    return permissionResponse(error);
  }
}
