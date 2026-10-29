import { NextRequest, NextResponse } from 'next/server';
import { prisma } from '@/lib/prisma';
import { ensureWorkspace } from '@/lib/clawnote-store';
import { permissionResponse, requireWorkspaceAccess } from '@/lib/permissions';
import { documentMatchesQuery } from '@/lib/document-search-text';
export const dynamic = 'force-dynamic';
export async function GET(req: NextRequest) {
  try {
    const { workspace } = await ensureWorkspace(), params = new URL(req.url).searchParams;
    const workspaceId = params.get('workspaceId') || workspace.id, q = (params.get('q') || '').trim();
    await requireWorkspaceAccess(workspaceId, 'read');
    if (q.length > 256) return NextResponse.json({ error: '搜索关键词过长。' }, { status: 400 });
    const rows = await prisma.document.findMany({ where: { workspaceId, isArchived: false },
      select: { id: true, workspaceId: true, title: true, icon: true, summary: true, tags: true, updatedAt: true, ...(q ? { contentHtml: true } : {}) },
      orderBy: [{ sortIndex: 'asc' }, { createdAt: 'asc' }, { id: 'asc' }] });
    // Read-only compatibility fallback for legacy stale contentText/index rows.
    // HTML stays on the server and is scanned only for an explicit search query.
    const matching = rows.filter(row => !q || documentMatchesQuery(row.title, row.tags, row.contentHtml || '', q));
    return NextResponse.json({ workspaceId, documents: matching.slice(0, 200).map(({ contentHtml: _body, ...metadata }) => metadata), hasMore: matching.length > 200 }, { headers: { 'Cache-Control': 'private, no-store' } });
  } catch (error) { return permissionResponse(error); }
}
