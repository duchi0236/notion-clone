import { randomUUID } from "node:crypto";
import { mkdir, open, readFile, readdir, realpath, rename, rm, writeFile } from "node:fs/promises";
import path from "node:path";
import { Readable } from "node:stream";
import { uploadDirectory } from "@/lib/uploads";
import { ASSET_FORMATS, ASSET_MAX_BYTES, ASSET_PAGE_SIZE, type AssetKind, type WorkspaceAsset } from "@/lib/asset-library-types";
import { ASSET_ID_PATTERN } from "@/lib/asset-gallery";

type StoredAsset = Omit<WorkspaceAsset, "url">;
type AssetPatch = Partial<Pick<StoredAsset, "name" | "tags">> & { archived?: boolean };
const scopePattern = /^[a-zA-Z0-9_-]{1,128}$/;
const isMissing = (error: unknown) => (error as NodeJS.ErrnoException)?.code === "ENOENT";

export class AssetError extends Error {
  constructor(message: string, public status: number) { super(message); }
}

export function checkWorkspaceId(id: string) {
  if (!scopePattern.test(id)) throw new AssetError("请选择有效的工作区", 400);
  return id;
}

function isWithin(root: string, target: string) {
  const relative = path.relative(root, target);
  return relative === "" || (relative !== ".." && !relative.startsWith(".." + path.sep) && !path.isAbsolute(relative));
}

function privateRoot() {
  const publicRoot = path.resolve("public");
  const uploads = uploadDirectory();
  const fallback = isWithin(publicRoot, uploads)
    ? path.resolve(".clawnote-data", "assets")
    : path.join(path.dirname(uploads), "workspace-assets");
  const root = process.env.CLAWNOTE_ASSET_DIR ? path.resolve(process.env.CLAWNOTE_ASSET_DIR) : fallback;
  if (isWithin(publicRoot, root) || isWithin(uploads, root)) {
    throw new AssetError("素材库的存储目录必须独立于公开附件目录", 503);
  }
  return { root, publicRoot, uploads };
}

async function workspaceDirectory(workspaceId: string, create = false) {
  const { root, publicRoot, uploads } = privateRoot();
  if (create) await mkdir(root, { recursive: true, mode: 0o700 });
  const canonicalRoot = await realpath(root).catch(error => {
    if (isMissing(error) && !create) return null;
    throw error;
  });
  if (!canonicalRoot) return null;
  for (const directory of [publicRoot, uploads]) {
    const canonicalPublic = await realpath(directory).catch(error => {
      if (isMissing(error)) return directory;
      throw error;
    });
    if (isWithin(canonicalPublic, canonicalRoot)) {
      throw new AssetError("素材库的存储目录必须独立于公开附件目录", 503);
    }
  }
  const directory = path.join(canonicalRoot, checkWorkspaceId(workspaceId));
  if (create) await mkdir(directory, { recursive: true, mode: 0o700 });
  return directory;
}

function assetUrl(workspaceId: string, id: string) {
  return `/api/assets/${workspaceId}/${id}`;
}

function present(workspaceId: string, asset: StoredAsset): WorkspaceAsset {
  return { ...asset, url: assetUrl(workspaceId, asset.id) };
}

function cleanName(value: string) {
  return value.replace(/[\u0000-\u001f\u007f/\\]/g, " ").trim();
}

function imageMatches(extension: string, bytes: Buffer) {
  const ascii = (start: number, end: number) => bytes.toString("ascii", start, end);
  switch (extension) {
    case "png": return bytes.subarray(0, 8).equals(Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]));
    case "jpg":
    case "jpeg": return bytes[0] === 255 && bytes[1] === 216 && bytes[2] === 255;
    case "gif": return ascii(0, 6) === "GIF87a" || ascii(0, 6) === "GIF89a";
    case "webp": return ascii(0, 4) === "RIFF" && ascii(8, 12) === "WEBP";
    case "avif": {
      const end = Math.min(bytes.length, bytes.length >= 4 ? bytes.readUInt32BE(0) : 0);
      if (ascii(4, 8) !== "ftyp" || end < 16) return false;
      for (let offset = 8; offset + 4 <= end; offset += 4) {
        if (offset !== 12 && ["avif", "avis"].includes(ascii(offset, offset + 4))) return true;
      }
      return false;
    }
    default: return false;
  }
}

export async function parseAssetUpload(request: Request) {
  const contentType = request.headers.get("content-type") ?? "";
  if (!contentType.startsWith("multipart/form-data;") || !request.body) {
    throw new AssetError("请选择要上传的文件", 400);
  }
  const requestLimit = ASSET_MAX_BYTES + 64 * 1024;
  const tooLarge = new AssetError("单个素材不能超过 20 MB", 413);
  if (Number(request.headers.get("content-length")) > requestLimit) throw tooLarge;
  let received = 0;
  const stream = request.body.pipeThrough(new TransformStream<Uint8Array, Uint8Array>({
    transform(chunk, controller) {
      received += chunk.byteLength;
      if (received > requestLimit) throw tooLarge;
      controller.enqueue(chunk);
    },
  }));
  let form: FormData;
  try {
    form = await new Response(stream, { headers: { "content-type": contentType } }).formData();
  } catch {
    if (received > requestLimit) throw tooLarge;
    throw new AssetError("无法读取上传文件", 400);
  }
  const file = form.get("file");
  if (!file || typeof file === "string" || file.size === 0) throw new AssetError("请选择非空文件", 400);
  if (file.size > ASSET_MAX_BYTES) throw tooLarge;
  return file;
}

export async function createAsset(workspaceId: string, file: File) {
  const originalName = cleanName(file.name);
  if (!originalName || originalName.length > 180) throw new AssetError("文件名需为 1–180 个字符", 400);
  const extension = path.extname(originalName).slice(1).toLowerCase();
  const format = Object.prototype.hasOwnProperty.call(ASSET_FORMATS, extension) ? ASSET_FORMATS[extension] : undefined;
  if (!format) throw new AssetError("暂不支持此文件格式", 415);
  const [kind, mime] = format;
  const bytes = Buffer.from(await file.arrayBuffer());
  if (kind === "image" && !imageMatches(extension, bytes)) {
    throw new AssetError("文件内容与图片格式不符", 415);
  }
  const now = new Date().toISOString();
  const asset: StoredAsset = {
    id: randomUUID(), name: originalName, originalName, extension, mime, kind, size: bytes.length,
    tags: [], createdAt: now, updatedAt: now, archivedAt: null,
  };
  const workspace = (await workspaceDirectory(workspaceId, true))!;
  const staging = path.join(workspace, `.upload-${asset.id}`);
  await mkdir(staging, { mode: 0o700 });
  try {
    await writeFile(path.join(staging, "content"), bytes, { mode: 0o600 });
    await writeFile(path.join(staging, "metadata.json"), JSON.stringify(asset), { mode: 0o600 });
    await rename(staging, path.join(workspace, asset.id));
  } finally {
    await rm(staging, { recursive: true, force: true });
  }
  return present(workspaceId, asset);
}

async function readMetadata(directory: string): Promise<StoredAsset | null> {
  const raw = await readFile(path.join(directory, "metadata.json"), "utf8").catch(error => {
    if (isMissing(error)) return null;
    throw error;
  });
  return raw ? JSON.parse(raw) as StoredAsset : null;
}

export async function listAssets(workspaceId: string, { query, kind, archived, offset, ids }: {
  query: string; kind: AssetKind | null; archived: boolean; offset: number; ids?: string[];
}) {
  if (ids?.length === 0) return { assets: [], total: 0 };
  const workspace = await workspaceDirectory(workspaceId);
  if (!workspace) return { assets: [], total: 0 };
  const directories = ids ?? (await readdir(workspace, { withFileTypes: true }).catch(error => {
    if (isMissing(error)) return [];
    throw error;
  })).filter(entry => entry.isDirectory() && ASSET_ID_PATTERN.test(entry.name)).map(entry => entry.name);
  const matches: StoredAsset[] = [];
  const needle = query.toLocaleLowerCase();
  for (let index = 0; index < directories.length; index += 32) {
    const batch = await Promise.all(directories.slice(index, index + 32).map(id => readMetadata(path.join(workspace, id))));
    for (const asset of batch) {
      if (!asset || (!ids && Boolean(asset.archivedAt) !== archived) || (kind && asset.kind !== kind)) continue;
      if (needle && ![asset.name, asset.originalName, ...asset.tags].some(value => value.toLocaleLowerCase().includes(needle))) continue;
      matches.push(asset);
    }
  }
  if (!ids) matches.sort((a, b) => b.createdAt.localeCompare(a.createdAt) || b.id.localeCompare(a.id));
  return { assets: matches.slice(offset, offset + ASSET_PAGE_SIZE).map(asset => present(workspaceId, asset)), total: matches.length };
}

async function locate(workspaceId: string, id: string) {
  const workspace = ASSET_ID_PATTERN.test(id) ? await workspaceDirectory(workspaceId) : null;
  if (!workspace) throw new AssetError("素材不存在", 404);
  const directory = path.join(workspace, id);
  const asset = await readMetadata(directory);
  if (!asset) throw new AssetError("素材不存在", 404);
  return { asset, directory };
}

export async function updateAsset(workspaceId: string, id: string, body: unknown) {
  if (!body || typeof body !== "object" || Array.isArray(body)) throw new AssetError("更新内容无效", 400);
  const input = body as Record<string, unknown>;
  const patch: AssetPatch = {};
  if ("name" in input) {
    const name = typeof input.name === "string" ? cleanName(input.name) : "";
    if (!name || name.length > 180) throw new AssetError("素材名称需为 1–180 个字符", 400);
    patch.name = name;
  }
  if ("tags" in input) {
    if (!Array.isArray(input.tags) || input.tags.length > 12 || !input.tags.every((tag): tag is string => typeof tag === "string" && tag.trim().length > 0 && tag.trim().length <= 24)) {
      throw new AssetError("最多 12 个标签，每个标签最多 24 个字符", 400);
    }
    patch.tags = [...new Map(input.tags.map(tag => [tag.trim().toLocaleLowerCase(), tag.trim()])).values()];
  }
  if ("archived" in input) {
    if (typeof input.archived !== "boolean") throw new AssetError("归档状态无效", 400);
    patch.archived = input.archived;
  }
  if (!Object.keys(patch).length) throw new AssetError("没有可更新的字段", 400);
  const { asset, directory } = await locate(workspaceId, id);
  const { archived, ...metadata } = patch;
  const now = new Date().toISOString();
  const next: StoredAsset = { ...asset, ...metadata, updatedAt: now, archivedAt: archived === undefined ? asset.archivedAt : archived ? (asset.archivedAt ?? now) : null };
  const temp = path.join(directory, `.metadata-${randomUUID()}`);
  try {
    await writeFile(temp, JSON.stringify(next), { mode: 0o600, flag: "wx" });
    await rename(temp, path.join(directory, "metadata.json"));
  } finally {
    await rm(temp, { force: true });
  }
  return present(workspaceId, next);
}

export async function openAsset(workspaceId: string, id: string) {
  const { asset, directory } = await locate(workspaceId, id);
  const file = await open(path.join(directory, "content"), "r");
  return { asset, stream: Readable.toWeb(file.createReadStream()) as ReadableStream<Uint8Array> };
}
