export const ASSET_MAX_BYTES = 20 * 1024 * 1024;
export const ASSET_PAGE_SIZE = 24;
export const ASSET_KINDS = ["image", "document", "media", "other"] as const;
export type AssetKind = (typeof ASSET_KINDS)[number];

export const ASSET_KIND_LABEL: Record<AssetKind, string> = {
  image: "图片",
  document: "文档",
  media: "音视频",
  other: "其他",
};

export type WorkspaceAsset = {
  id: string;
  name: string;
  originalName: string;
  extension: string;
  mime: string;
  kind: AssetKind;
  size: number;
  tags: string[];
  createdAt: string;
  updatedAt: string;
  archivedAt: string | null;
  url: string;
};

export type AssetPage = { assets: WorkspaceAsset[]; total: number };

export const ASSET_FORMATS: Record<string, readonly [AssetKind, string]> = {
  jpg: ["image", "image/jpeg"], jpeg: ["image", "image/jpeg"],
  png: ["image", "image/png"], gif: ["image", "image/gif"],
  webp: ["image", "image/webp"], avif: ["image", "image/avif"],
  pdf: ["document", "application/pdf"], txt: ["document", "text/plain"],
  md: ["document", "text/markdown"], csv: ["document", "text/csv"],
  doc: ["document", "application/msword"], docx: ["document", "application/vnd.openxmlformats-officedocument.wordprocessingml.document"],
  xls: ["document", "application/vnd.ms-excel"], xlsx: ["document", "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"],
  ppt: ["document", "application/vnd.ms-powerpoint"], pptx: ["document", "application/vnd.openxmlformats-officedocument.presentationml.presentation"],
  mp4: ["media", "video/mp4"], mov: ["media", "video/quicktime"], webm: ["media", "video/webm"],
  mp3: ["media", "audio/mpeg"], wav: ["media", "audio/wav"], m4a: ["media", "audio/mp4"],
  ogg: ["media", "audio/ogg"], flac: ["media", "audio/flac"],
  zip: ["other", "application/zip"], json: ["other", "application/json"],
};
