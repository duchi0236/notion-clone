import { NextRequest, NextResponse } from "next/server";
import { getDevCycle } from "@/lib/dev-cycle/store";
import { devCycleResponse, withDevCycleAccess } from "@/lib/dev-cycle/http";

export async function GET(_: NextRequest, { params }: { params: { id: string } }) {
  try {
    const { workspace } = await withDevCycleAccess("read");
    return NextResponse.json({ contractVersion: "1", cycle: await getDevCycle(workspace.id, params.id) });
  } catch (error) {
    return devCycleResponse(error);
  }
}
