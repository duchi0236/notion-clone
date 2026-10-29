"use client";
import { useEffect, useMemo, useState } from 'react';
import { documentMatchesQuery } from '@/lib/document-search-text';
import type { Doc } from './types';
type SearchState = { scope: string; ids: string[]; pending: boolean; error: string; hasMore: boolean };
export function useDocumentSearch(documents: Doc[], query: string, workspaceId?: string) {
  const trimmed = query.trim(), scope = `${workspaceId || ''}:${trimmed}`;
  const [state, setState] = useState<SearchState>({ scope: '', ids: [], pending: false, error: '', hasMore: false });
  const revision = documents.map(d => `${d.id}:${d.serverUpdatedAt || ''}`).join('|');
  useEffect(() => {
    if (!trimmed || !workspaceId) return;
    const controller = new AbortController(); let cancelled = false;
    setState({ scope, ids: [], pending: true, error: '', hasMore: false });
    const timer = setTimeout(async () => {
      try {
        const params = new URLSearchParams({ workspaceId, q: trimmed });
        const response = await fetch(`/api/documents/search?${params}`, { signal: controller.signal });
        if (!response.ok) throw Error(response.status === 403 ? '没有搜索此工作区的权限。' : '全文搜索失败，请重试。');
        const data = await response.json();
        if (data.workspaceId !== workspaceId || !Array.isArray(data.documents) || data.documents.some((d: { workspaceId?: string }) => d.workspaceId !== workspaceId)) throw Error('搜索结果工作区不匹配。');
        if (!cancelled) setState({ scope, ids: data.documents.map((d: { id: string }) => d.id), pending: false, error: '', hasMore: data.hasMore === true });
      } catch (error) { if (!cancelled) setState({ scope, ids: [], pending: false, error: error instanceof Error ? error.message : '全文搜索失败，请重试。', hasMore: false }); }
    }, 180);
    return () => { cancelled = true; clearTimeout(timer); controller.abort(); };
  }, [scope, trimmed, workspaceId, revision]);
  const current = state.scope === scope ? state : null;
  const matches = useMemo(() => {
    if (!trimmed) return documents;
    const ids = new Set(current?.ids || []);
    return documents.filter(doc => doc.contentLoaded !== false || doc.isLocalDraft
      ? documentMatchesQuery(doc.title, doc.tags, doc.html, trimmed)
      : documentMatchesQuery(doc.title, doc.tags, '', trimmed) || ids.has(doc.id));
  }, [documents, trimmed, current]);
  return { documents: matches, pending: !!trimmed && !!workspaceId && (!current || current.pending), error: current?.error || '', hasMore: current?.hasMore || false };
}
