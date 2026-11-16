import { NextRequest, NextResponse } from "next/server";
import { addDevCodeRef } from "@/lib/dev-cycle/store";
import { devCycleResponse, readJsonObject, withDevCycleAccess } from "@/lib/dev-cycle/http";

export async function POST(req: NextRequest, { params }: { params: { id: string } }) {
  try {
    const { workspace, user } = await withDevCycleAccess("write");
    void user;
    const codeRef = await addDevCodeRef(workspace.id, params.id, await readJsonObject(req));
    return NextResponse.json({ codeRef }, { status: 201 });
  } catch (error) {
    return devCycleResponse(error);
  }
}
