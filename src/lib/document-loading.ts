// The navigation index keeps searchable text, but never ships every document's
// HTML/JSON (which can contain large embedded assets). Full API stays compatible.
export const documentIndexSelect = {
  id: true, workspaceId: true, title: true, icon: true, parentId: true,
  sortIndex: true, coverImage: true, contentText: true, summary: true, tags: true,
  isFavorite: true, isPublished: true, isArchived: true, status: true,
  createdAt: true, updatedAt: true,
} as const;

export function documentEtag(id: string, updatedAt: string | Date) {
  const timestamp = updatedAt instanceof Date ? updatedAt.toISOString() : updatedAt;
  return `"${encodeURIComponent(`${id}:${timestamp}`)}"`;
}
