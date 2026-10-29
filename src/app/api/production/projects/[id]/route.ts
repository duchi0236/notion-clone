import { NextRequest, NextResponse } from "next/server";
import { ensureWorkspace, UnauthorizedError } from "@/lib/clawnote-store";
import { permissionResponse, requireWorkspaceAccess } from "@/lib/permissions";
import { getProductionProject, mutateProductionProject, ProductionError } from "@/lib/production-records";
export async function GET(_:NextRequest,{params}:{params:{id:string}}){try{const {workspace}=await ensureWorkspace();await requireWorkspaceAccess(workspace.id,"read");return NextResponse.json(await getProductionProject(workspace.id,params.id));}catch(e){return failure(e);}}
export async function POST(req:NextRequest,{params}:{params:{id:string}}){try{const {workspace,user}=await ensureWorkspace();await requireWorkspaceAccess(workspace.id,"write");return NextResponse.json(await mutateProductionProject(workspace.id,user.id,params.id,await req.json(),req.headers.get("idempotency-key")??""));}catch(e){return failure(e);}}
function failure(e:unknown){if(e instanceof ProductionError)return NextResponse.json({error:e.message,code:e.code},{status:e.status});if(e instanceof UnauthorizedError)return NextResponse.json({error:"未登录"},{status:401});return permissionResponse(e);}
