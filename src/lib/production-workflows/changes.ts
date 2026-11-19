import { createHash } from "node:crypto";
import type { Prisma } from "@prisma/client";
import { prisma } from "../prisma";
import { lockDocument } from "../document-history";
import { getProductionProjectMetadata, ProductionError } from "../production-records";
import type { ChangeIntent } from "./center-contract";

type StoredChange = ChangeIntent & { baseline?: { content:string; truncated:boolean } };

export function changeIntent(value: unknown): ChangeIntent {
  const { baseline: _, ...intent } = value as StoredChange;
  return intent;
}

export const changeType = "production.workflow.change.v1";

function field(value: unknown, name: string, limit: number) {
  if (typeof value !== "string" || !value.trim() || value.length > limit) throw new ProductionError(`${name}不能为空且最多 ${limit} 字。`);
  return value.trim();
}

export async function getChange(workspaceId: string, projectId: string, id: string) {
  const row = await prisma.knowledgeObject.findFirst({ where: { workspaceId, id, type:changeType } });
  const change = row?.properties as unknown as StoredChange | undefined;
  if (!change || change.projectId !== projectId) throw new ProductionError("变更不存在",404);
  return change;
}

export async function createChange(workspaceId: string, actor: string, body: Record<string, unknown>, idempotencyKey: string) {
  const projectId = field(body.projectId,"项目",128);
  const documentId = field(body.documentId,"内容",128);
  const title = field(body.title,"变更名称",120);
  const reason = field(body.reason,"变更原因",2000);
  const goal = field(body.goal,"要求与验收标准",6000);
  const key = field(idempotencyKey,"提交标识",128);
  await getProductionProjectMetadata(workspaceId,projectId);
  const id = "production_change_" + createHash("sha256").update(JSON.stringify([workspaceId,actor,key])).digest("hex").slice(0,40);

  return prisma.$transaction(async tx => {
    await lockDocument(tx,id);
    const existing = await tx.knowledgeObject.findFirst({ where:{id,workspaceId,type:changeType} });
    if (existing) {
      const change = changeIntent(existing.properties);
      if (change.title !== title || change.projectId !== projectId || change.documentId !== documentId ||
          change.reason !== reason || change.goal !== goal) throw new ProductionError("提交标识已用于另一条变更",409);
      return change;
    }
    await lockDocument(tx,`production-change:${projectId}:${documentId}`);
    const document = await tx.document.findFirst({where:{id:documentId,workspaceId,isArchived:false,agentReadable:true},select:{updatedAt:true,title:true,contentText:true}});
    if (!document) throw new ProductionError("请选择当前工作区中允许 AI 读取的文档",404);
    const parent = await tx.knowledgeObject.findFirst({where:{workspaceId,documentId,type:changeType,properties:{path:["projectId"],equals:projectId}},
      orderBy:[{createdAt:"desc"},{id:"desc"}],select:{id:true}});
    const change: ChangeIntent = {
      id,projectId,documentId,documentTitle:document.title, title,reason,goal,actor,
      at:new Date().toISOString(),documentVersion:document.updatedAt.toISOString(),parentId:parent?.id ?? null,
    };
    const stored:StoredChange = { ...change, baseline:{ content:document.contentText.slice(0,24000), truncated:document.contentText.length > 24000 } };
    await tx.knowledgeObject.create({data:{id,type:changeType,title,workspaceId,documentId,properties:stored as Prisma.InputJsonValue}});
    return change;
  });
}
