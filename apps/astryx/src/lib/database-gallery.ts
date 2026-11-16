import type { Prisma } from "@prisma/client";
import type { Field, View } from "@/components/clawnote/bitable/types";

export type GallerySource = {
  id: string;
  name: string;
  baseName: string | null;
  views: { id: string; name: string }[];
};

export function galleryViews(value: Prisma.JsonValue) {
  if (!Array.isArray(value)) return [];
  return value.filter(item =>
    item && typeof item === "object" && !Array.isArray(item) &&
    item.type === "gallery" && typeof item.id === "string" && item.id.length > 0
  ) as unknown as View[];
}

export function galleryFields(value: Prisma.JsonValue): Field[] {
  return Array.isArray(value) ? value.filter(item =>
    item && typeof item === "object" && !Array.isArray(item) && typeof item.id === "string"
  ) as unknown as Field[] : [];
}

export function galleryRowData(value: Prisma.JsonValue): Record<string, unknown> {
  return value && typeof value === "object" && !Array.isArray(value) ? value : {};
}

export function galleryRowTitle(data: Record<string, unknown>, fields: Field[]) {
  const primary = fields.find(field => field.primary) ?? fields[0];
  const value = (primary && data[primary.id]) ?? data.name ?? data.title;
  return typeof value === "string" && value.trim() ? value.trim() : typeof value === "number" ? String(value) : "无标题";
}

export function galleryRowCover(data: Record<string, unknown>, view: View) {
  if (!view.coverFieldId) return null;
  const value = data[view.coverFieldId];
  const image = Array.isArray(value) ? value.find(file =>
    file && typeof file.mime === "string" && file.mime.startsWith("image/")
  )?.url : value;
  return typeof image === "string" && /^(?:\/(?![\/\\])|https?:\/\/)/i.test(image) ? image : null;
}

export function galleryRowProperties(data: Record<string, unknown>, fields: Field[], view: View) {
  const primary = fields.find(field => field.primary) ?? fields[0];
  const hidden = new Set(view.hiddenFieldIds ?? []);
  return fields.filter(field => field.id !== primary?.id && field.id !== view.coverFieldId && !hidden.has(field.id))
    .flatMap(field => {
      const raw = data[field.id];
      if (raw === null || raw === undefined || raw === "") return [];
      const optionName = (value: unknown) => field.options?.find(option =>
        typeof option === "string" ? option === value : option.id === value
      );
      const label = (value: unknown) => {
        const option = optionName(value);
        return typeof option === "string" ? option : option?.name ?? String(value);
      };
      const value = field.type === "select" ? label(raw)
        : field.type === "multiSelect" && Array.isArray(raw) ? raw.map(label).join("、")
        : field.type === "checkbox" ? (raw ? "是" : "否")
        : typeof raw === "string" || typeof raw === "number" ? String(raw) : "";
      return value ? [{ id: field.id, name: field.name, value, type: field.type }] : [];
    });
}
