export type ApiResult<T> = { ok: true; data: T } | { ok: false; status: number | null; error: string };
export async function apiResult<T>(url: string, init?: RequestInit): Promise<ApiResult<T>> {
  try {
    const res = await fetch(url, {
      ...init,
      cache: "no-store",
      headers: {
        "Content-Type": "application/json",
        ...(init?.headers || {}),
      },
    });
    if (res.status === 401 && typeof window !== "undefined") {
      window.location.replace(`/login?callbackUrl=${encodeURIComponent(window.location.pathname + window.location.search)}`);
      return { ok: false, status: 401, error: "未登录" };
    }
    const data = await res.json().catch(() => null);
    if (!res.ok) return { ok: false, status: res.status, error: typeof data?.error === "string" ? data.error : `请求失败（${res.status}）` };
    return { ok: true, data: data as T };
  } catch {
    return { ok: false, status: null, error: "无法连接服务器，输入已保留，请检查连接后重试。" };
  }
}
export async function api<T>(url: string, init?: RequestInit): Promise<T | null> {
  const result = await apiResult<T>(url, init);
  return result.ok ? result.data : null;
}

export function htmlToText(html: string) {
  // 先移除 head/style/script 整块内容，避免 CSS/JS 源码被当正文提取进摘要。
  return html
    .replace(/<head[\s\S]*?<\/head>/gi, "")
    .replace(/<style[\s\S]*?<\/style>/gi, "")
    .replace(/<script[\s\S]*?<\/script>/gi, "")
    .replace(/<[^>]+>/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

export function summarize(value: string, max = 140) {
  if (!value) return "暂无摘要";
  return value.length > max ? `${value.slice(0, max)}…` : value;
}

export function today() {
  return new Date().toISOString().slice(0, 10);
}

export function uid(prefix: string) {
  return `${prefix}_${Math.random().toString(36).slice(2, 9)}`;
}

// 无标题文档在树/面包屑里回退显示正文摘要，避免满屏「无标题」。
export function docDisplayTitle(doc: { title: string; text?: string }) {
  const title = (doc.title || "").trim();
  if (title && title !== "无标题") return title;
  const snippet = (doc.text || "").trim().replace(/\s+/g, " ").slice(0, 16);
  return snippet || "无标题";
}
