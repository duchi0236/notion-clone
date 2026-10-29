import { NextRequest, NextResponse } from "next/server";
import { ensureWorkspace, UnauthorizedError } from "@/lib/clawnote-store";
import { permissionResponse, requireWorkspaceAccess } from "@/lib/permissions";
import { createProductionProject, listProductionProjects, ProductionError } from "@/lib/production-records";
export async function GET() {try{const {workspace}=await ensureWorkspace();await requireWorkspaceAccess(workspace.id,"read");return NextResponse.json({projects:await listProductionProjects(workspace.id)});}catch(e){return failure(e);}}
export async function POST(req:NextRequest) {try{const {workspace,user}=await ensureWorkspace();await requireWorkspaceAccess(workspace.id,"write");const result=await createProductionProject(workspace.id,user.id,await req.json());return NextResponse.json(result,{status:result.replayed?200:201});}catch(e){return failure(e);}}
function failure(e:unknown){if(e instanceof ProductionError)return NextResponse.json({error:e.message,code:e.code},{status:e.status});if(e instanceof UnauthorizedError)return NextResponse.json({error:"未登录"},{status:401});return permissionResponse(e);}
