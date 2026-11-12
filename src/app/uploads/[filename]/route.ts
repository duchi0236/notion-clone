import { readFile, lstat } from "node:fs/promises";
import path from "node:path";
import { NextResponse } from "next/server";
import { uploadPath } from "@/lib/uploads";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
const types: Record<string, string> = { ".png": "image/png", ".jpg": "image/jpeg", ".jpeg": "image/jpeg", ".gif": "image/gif", ".webp": "image/webp", ".avif": "image/avif", ".pdf": "application/pdf", ".txt": "text/plain; charset=utf-8", ".md": "text/plain; charset=utf-8", ".mp4": "video/mp4", ".webm": "video/webm", ".mp3": "audio/mpeg", ".wav": "audio/wav", ".ogg": "audio/ogg" };

// Same public URL contract as public/uploads, including externally configured
// upload directories and files created after the production server starts.
export async function GET(_request: Request, { params }: { params: { filename: string } }) {
  try {
    const file = uploadPath(params.filename);
    const info = await lstat(file);
    if (!info.isFile() || info.isSymbolicLink()) throw new Error("Not a regular file");
    const type = types[path.extname(params.filename).toLowerCase()] || "application/octet-stream";
    return new NextResponse(new Uint8Array(await readFile(file)), { headers: {
      "Content-Type": type, "Content-Length": String(info.size), "X-Content-Type-Options": "nosniff",
      "Content-Disposition": `${type === "application/octet-stream" ? "attachment" : "inline"}; filename*=UTF-8''${encodeURIComponent(params.filename)}`,
      "Cache-Control": "private, no-store",
    } });
  } catch {
    return NextResponse.json({ error: "File not found" }, { status: 404, headers: { "Cache-Control": "no-store" } });
  }
}
