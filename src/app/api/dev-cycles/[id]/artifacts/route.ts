import { NextRequest, NextResponse } from "next/server";
import { addDevArtifactRef } from "@/lib/dev-cycle/store";
import { devCycleResponse, readJsonObject, withDevCycleAccess } from "@/lib/dev-cycle/http";

export async function POST(req: NextRequest, { params }: { params: { id: string } }) {
  try {
    const { workspace, user } = await withDevCycleAccess("write");
    void user;
    const artifact = await addDevArtifactRef(workspace.id, params.id, await readJsonObject(req));
    return NextResponse.json({ artifact }, { status: 201 });
  } catch (error) {
    return devCycleResponse(error);
  }
}
