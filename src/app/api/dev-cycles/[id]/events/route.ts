import { NextRequest, NextResponse } from "next/server";
import { appendDevCycleEvent } from "@/lib/dev-cycle/store";
import { devCycleResponse, readJsonObject, withDevCycleAccess } from "@/lib/dev-cycle/http";

export async function POST(req: NextRequest, { params }: { params: { id: string } }) {
  try {
    const { workspace, user } = await withDevCycleAccess("write");
    const result = await appendDevCycleEvent(workspace.id, user.id, params.id, await readJsonObject(req));
    return NextResponse.json(result, { status: result.replayed ? 200 : 201 });
  } catch (error) {
    return devCycleResponse(error);
  }
}
