export const ASSET_ID_PATTERN = /^[0-9a-f]{8}-(?:[0-9a-f]{4}-){3}[0-9a-f]{12}$/;
export const ASSET_GALLERY_LIMIT = 150;
export type AssetGalleryScope = "workspace" | "selection";

export function parseGalleryIds(value: string | null): string[] {
  if (!value) return [];
  return [...new Set(value.split(",").filter(id => ASSET_ID_PATTERN.test(id)))].slice(0, ASSET_GALLERY_LIMIT);
}
