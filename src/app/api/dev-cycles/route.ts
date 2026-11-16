import { NextRequest, NextResponse } from "next/server";
import { createDevCycle, listDevCycles } from "@/lib/dev-cycle/store";
import { devCycleResponse, readJsonObject, withDevCycleAccess } from "@/lib/dev-cycle/http";

export async function GET() {
  try {
    const { workspace } = await withDevCycleAccess("read");
    return NextResponse.json({ contractVersion: "1", cycles: await listDevCycles(workspace.id) });
  } catch (error) {
    return devCycleResponse(error);
  }
}

export async function POST(req: NextRequest) {
  try {
    const { workspace, user } = await withDevCycleAccess("write");
    const cycle = await createDevCycle(workspace.id, user.id, await readJsonObject(req));
    return NextResponse.json({ cycle }, { status: 201 });
  } catch (error) {
    return devCycleResponse(error);
  }
}
