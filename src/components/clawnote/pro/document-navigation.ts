import type { Doc, PageNode } from "./types";

export function navigationKey(userId: string, workspaceId: string) {
  return `clawnote.navigation.v1:${encodeURIComponent(userId)}:${encodeURIComponent(workspaceId)}`;
}

export function buildDocTree(docs: Doc[]): PageNode[] {
  const nodes = new Map(docs.map(doc => [doc.id, { ...doc, children: [] } as PageNode]));
  const parents = new Map(docs.map(doc => [doc.id, doc.parentId && doc.parentId !== doc.id && nodes.has(doc.parentId) ? doc.parentId : null]));
  // A malformed imported parent chain must not hide its whole component.
  // Break one deterministic edge in each cycle without mutating saved data.
  const checked = new Set<string>();
  for (const id of nodes.keys()) {
    const path: string[] = [], positions = new Map<string, number>();
    let current: string | null = id;
    while (current && !checked.has(current)) {
      if (positions.has(current)) {
        const root = path.slice(positions.get(current)!).sort()[0];
        parents.set(root, null);
        break;
      }
      positions.set(current, path.length); path.push(current);
      current = parents.get(current) ?? null;
    }
    path.forEach(item => checked.add(item));
  }
  const roots: PageNode[] = [];
  for (const [id, node] of nodes) {
    const parent = parents.get(id);
    if (parent) nodes.get(parent)!.children.push(node);
    else roots.push(node);
  }
  const branches = [roots];
  while (branches.length) {
    const branch = branches.pop()!;
    branch.sort((a, b) => a.sortIndex - b.sortIndex || (Date.parse(a.createdAt) || 0) - (Date.parse(b.createdAt) || 0) || a.id.localeCompare(b.id));
    branch.forEach(node => { if (node.children.length) branches.push(node.children); });
  }
  return roots;
}

/** Scroll only the directory viewport; an already visible row must not move it. */
export function directoryRevealOffset(scrollTop: number, top: number, bottom: number, rowTop: number, rowBottom: number, padding = 8) {
  if (rowTop < top + padding) return Math.max(0, scrollTop + rowTop - top - padding);
  if (rowBottom > bottom - padding) return Math.max(0, scrollTop + rowBottom - bottom + padding);
  return scrollTop;
}

export function ancestorIds(docs: Doc[], selectedId: string) {
  const byId = new Map(docs.map(doc => [doc.id, doc]));
  const ids = new Set<string>(), visited = new Set([selectedId]);
  let current = byId.get(selectedId);
  while (current?.parentId && byId.has(current.parentId) && !visited.has(current.parentId)) {
    ids.add(current.parentId); visited.add(current.parentId); current = byId.get(current.parentId);
  }
  return ids;
}

export function readNavigation(storage: Pick<Storage, "getItem">, key: string) {
  try {
    const value = JSON.parse(storage.getItem(key) ?? "{}");
    const strings = (v: unknown) => Array.isArray(v) ? v.filter((x): x is string => typeof x === "string") : [];
    return { expanded: strings(value.expanded), recent: strings(value.recent).slice(0, 8), selected: typeof value.selected === "string" ? value.selected : "", collapsed: value.collapsed === true };
  } catch { return { expanded: [], recent: [], selected: "", collapsed: false }; }
}
