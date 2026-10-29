import path from "node:path";

export const uploadDirectory = () => path.resolve(process.env.UPLOAD_DIR || "public/uploads");
export function uploadPath(filename: string) {
  if (!filename || filename === "." || filename === ".." || /[/\\\0]/.test(filename)) throw new Error("Invalid filename");
  return path.join(uploadDirectory(), filename);
}
export const uploadUrl = (filename: string) => `/uploads/${encodeURIComponent(filename)}`;
