import { NextRequest, NextResponse } from "next/server";
import { recordDevAcceptance } from "@/lib/dev-cycle/store";
import { devCycleResponse, readJsonObject, withDevCycleAccess } from "@/lib/dev-cycle/http";

export async function POST(req: NextRequest, { params }: { params: { id: string } }) {
  try {
    const { workspace, user } = await withDevCycleAccess("write");
    const acceptance = await recordDevAcceptance(workspace.id, user.id, params.id, await readJsonObject(req));
    return NextResponse.json({ acceptance }, { status: 201 });
  } catch (error) {
    return devCycleResponse(error);
  }
}
