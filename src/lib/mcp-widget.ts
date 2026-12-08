export const CLAWNOTE_WIDGET_URI = "ui://widget/clawnote-page-view.html";

/**
 * Self-contained OpenAI Apps SDK UI widget (text/html+skybridge) rendered inside
 * ChatGPT's mcp-app frame, mirroring Notion's embedded home/page card experience.
 */
export function renderClawNoteWidgetHtml(): string {
  return `<!DOCTYPE html>
<html lang="zh-CN">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <title>ClawNote MCP View</title>
  <style>
    :root {
      --bg: #f3f5f8;
      --surface: #ffffff;
      --surface-hover: #f8fafc;
      --input-bg: #ffffff;
      --border: rgba(15, 23, 42, 0.08);
      --ink: #16181d;
      --ink-2: #5b6270;
      --muted: #8b92a1;
      --accent: #007aff;
      --accent-hover: #006ee6;
      --green-bg: rgba(16, 185, 129, 0.12);
      --green-ink: #059669;
      --shadow: 0 2px 8px rgba(15, 23, 42, 0.05);
    }
    html[data-theme="dark"] {
      --bg: #16181d;
      --surface: #22252b;
      --surface-hover: #2a2e36;
      --input-bg: #22252b;
      --border: rgba(255, 255, 255, 0.09);
      --ink: #eef1f6;
      --ink-2: #a7afbe;
      --muted: #767f91;
      --accent: #0a84ff;
      --accent-hover: #2b95ff;
      --green-bg: rgba(52, 211, 153, 0.14);
      --green-ink: #34d399;
      --shadow: 0 2px 10px rgba(0, 0, 0, 0.28);
    }
    * { box-sizing: border-box; }
    body {
      margin: 0;
      padding: 18px 20px 24px;
      background: var(--bg);
      color: var(--ink);
      font-family: -apple-system, BlinkMacSystemFont, "SF Pro Text", "PingFang SC", "Helvetica Neue", sans-serif;
      -webkit-font-smoothing: antialiased;
    }
    .topbar {
      display: flex;
      align-items: center;
      justify-content: space-between;
      gap: 12px;
      margin-bottom: 26px;
    }
    .brand {
      display: flex;
      align-items: center;
      gap: 8px;
      font-size: 13px;
      font-weight: 500;
      color: var(--ink-2);
    }
    .brand-badge {
      width: 22px;
      height: 22px;
      border-radius: 6px;
      background: var(--surface);
      border: 1px solid var(--border);
      display: inline-flex;
      align-items: center;
      justify-content: center;
      font-size: 12px;
      font-weight: 700;
      color: var(--ink);
    }
    .open-btn {
      display: inline-flex;
      align-items: center;
      gap: 6px;
      padding: 6px 12px;
      border-radius: 9px;
      border: 1px solid var(--border);
      background: var(--surface);
      color: var(--ink);
      font-size: 12.5px;
      font-weight: 500;
      cursor: pointer;
      text-decoration: none;
    }
    .open-btn:hover { background: var(--surface-hover); }
    .hero {
      max-width: 620px;
      margin: 0 auto 28px;
      text-align: center;
    }
    .hero h1 {
      margin: 0 0 16px;
      font-size: 24px;
      line-height: 32px;
      font-weight: 600;
      letter-spacing: -0.02em;
    }
    .search-row {
      display: flex;
      align-items: center;
      gap: 10px;
      justify-content: center;
    }
    .search-box {
      flex: 1;
      max-width: 420px;
      display: flex;
      align-items: center;
      gap: 8px;
      height: 38px;
      padding: 0 14px;
      border-radius: 999px;
      background: var(--input-bg);
      border: 1px solid var(--border);
      box-shadow: var(--shadow);
    }
    .search-box input {
      width: 100%;
      border: 0;
      outline: 0;
      background: transparent;
      color: var(--ink);
      font-size: 13.5px;
    }
    .search-box input::placeholder { color: var(--muted); }
    .primary-btn {
      height: 38px;
      padding: 0 16px;
      border-radius: 999px;
      border: 0;
      background: var(--accent);
      color: #fff;
      font-size: 13px;
      font-weight: 500;
      cursor: pointer;
      white-space: nowrap;
    }
    .primary-btn:hover { background: var(--accent-hover); }
    .primary-btn:disabled { opacity: 0.6; cursor: default; }
    .sec-head {
      display: flex;
      align-items: center;
      justify-content: space-between;
      margin: 0 auto 12px;
      max-width: 780px;
      font-size: 12px;
      color: var(--muted);
    }
    .grid {
      max-width: 780px;
      margin: 0 auto;
      display: grid;
      grid-template-columns: repeat(auto-fill, minmax(145px, 1fr));
      gap: 12px;
    }
    .card {
      background: var(--surface);
      border: 1px solid var(--border);
      border-radius: 14px;
      padding: 14px;
      min-height: 112px;
      display: flex;
      flex-direction: column;
      justify-content: space-between;
      text-align: left;
      cursor: pointer;
      box-shadow: var(--shadow);
      transition: transform 120ms ease, border-color 120ms ease;
    }
    .card:hover { transform: translateY(-1px); border-color: var(--accent); }
    .card-ico { font-size: 18px; line-height: 1; }
    .card-title {
      margin: 10px 0 8px;
      font-size: 13px;
      font-weight: 600;
      line-height: 18px;
      color: var(--ink);
      display: -webkit-box;
      -webkit-line-clamp: 2;
      -webkit-box-orient: vertical;
      overflow: hidden;
    }
    .card-date { font-size: 11.5px; color: var(--muted); }
    .panel {
      max-width: 740px;
      margin: 0 auto;
      background: var(--surface);
      border: 1px solid var(--border);
      border-radius: 14px;
      padding: 20px 22px;
      box-shadow: var(--shadow);
    }
    .panel-head {
      display: flex;
      align-items: center;
      justify-content: space-between;
      gap: 12px;
      margin-bottom: 12px;
    }
    .link-btn {
      border: 0;
      background: transparent;
      color: var(--ink-2);
      font-size: 12.5px;
      cursor: pointer;
      padding: 4px 0;
    }
    .link-btn:hover { color: var(--ink); }
    .badge {
      display: inline-flex;
      align-items: center;
      padding: 2px 9px;
      border-radius: 999px;
      background: var(--green-bg);
      color: var(--green-ink);
      font-size: 11.5px;
      font-weight: 500;
    }
    .doc-title { margin: 4px 0 8px; font-size: 20px; font-weight: 600; line-height: 28px; }
    .tags { display: flex; flex-wrap: wrap; gap: 6px; margin-bottom: 14px; }
    .tag {
      padding: 2px 8px;
      border-radius: 999px;
      border: 1px solid var(--border);
      font-size: 11.5px;
      color: var(--ink-2);
    }
    .doc-body {
      font-size: 13.5px;
      line-height: 22px;
      color: var(--ink-2);
      white-space: pre-wrap;
      max-height: 320px;
      overflow-y: auto;
    }
    .form-field { display: flex; flex-direction: column; gap: 6px; margin-bottom: 12px; }
    .form-field label { font-size: 12px; color: var(--ink-2); font-weight: 500; }
    .form-field input, .form-field textarea {
      width: 100%;
      border: 1px solid var(--border);
      border-radius: 10px;
      background: var(--bg);
      color: var(--ink);
      padding: 10px 12px;
      font-size: 13.5px;
      font-family: inherit;
    }
    .form-actions { display: flex; justify-content: flex-end; gap: 8px; }
    .empty { text-align: center; padding: 28px; color: var(--muted); font-size: 13px; }
  </style>
</head>
<body>
  <div id="app"></div>
  <script>
    const state = {
      data: (window.openai && window.openai.toolOutput) || null,
      creating: false,
      busy: false,
      query: ""
    };

    function applyTheme(t) {
      const dark = t === "dark" || (!t && window.matchMedia && window.matchMedia("(prefers-color-scheme: dark)").matches);
      document.documentElement.setAttribute("data-theme", dark ? "dark" : "light");
    }
    applyTheme(window.openai && window.openai.theme);

    window.addEventListener("openai:set_globals", (ev) => {
      const g = (ev && ev.detail && ev.detail.globals) || window.openai || {};
      if (g.theme) applyTheme(g.theme);
      if (g.toolOutput) {
        state.data = g.toolOutput;
        state.creating = false;
        state.busy = false;
        render();
      }
    });

    function esc(s) {
      return String(s == null ? "" : s)
        .replace(/&/g, "&amp;")
        .replace(/</g, "&lt;")
        .replace(/>/g, "&gt;")
        .replace(/"/g, "&quot;");
    }

    function fmtDate(iso) {
      if (!iso) return "";
      const d = new Date(iso);
      if (Number.isNaN(d.getTime())) return "";
      return (d.getMonth() + 1) + "月" + d.getDate() + "日";
    }

    function openExternal(url) {
      if (!url) return;
      if (window.openai && typeof window.openai.openExternal === "function") {
        window.openai.openExternal({ href: url });
      } else {
        window.open(url, "_blank", "noopener");
      }
    }

    async function callTool(name, args) {
      if (!window.openai || typeof window.openai.callTool !== "function") return;
      state.busy = true;
      render();
      try {
        const res = await window.openai.callTool(name, args || {});
        if (res && res.structuredContent) {
          state.data = res.structuredContent;
          state.creating = false;
        }
      } finally {
        state.busy = false;
        render();
      }
    }

    function render() {
      const root = document.getElementById("app");
      const d = state.data || {};
      const userName = d.userName || "你";
      const workspaceName = d.workspaceName || "ClawNote";
      const brandLabel = workspaceName.includes(userName) ? workspaceName : (userName + " 的 " + workspaceName);
      const openUrl = (d.document && d.document.url) || d.workspaceUrl || "https://clawnote.ink/clawnote";

      let inner = '<div class="topbar">' +
        '<div class="brand"><span class="brand-badge">C</span><span>' + esc(brandLabel) + '</span></div>' +
        '<button class="open-btn" id="openExtBtn" type="button">在 ClawNote 中打开 ↗</button>' +
      '</div>';

      if (state.creating) {
        inner += '<div class="panel">' +
          '<div class="panel-head"><button class="link-btn" id="cancelCreateBtn" type="button">← 返回</button><span class="badge">直接写入工作区</span></div>' +
          '<div class="form-field"><label>标题</label><input id="newTitle" placeholder="输入文章标题" /></div>' +
          '<div class="form-field"><label>正文（支持 Markdown）</label><textarea id="newContent" rows="7" placeholder="输入正文内容…"></textarea></div>' +
          '<div class="form-actions"><button class="primary-btn" id="submitCreateBtn" type="button"' + (state.busy ? " disabled" : "") + '>' + (state.busy ? "写入中…" : "写入 ClawNote") + '</button></div>' +
        '</div>';
      } else if (d.view === "page" && d.document) {
        const doc = d.document;
        const tags = Array.isArray(doc.tags) ? doc.tags : [];
        inner += '<div class="panel">' +
          '<div class="panel-head"><button class="link-btn" id="backHomeBtn" type="button">← 最近访问的页面</button><span class="badge">' + esc(d.statusText || "已同步 ClawNote") + '</span></div>' +
          '<div class="doc-title">' + esc(doc.icon || "📄") + ' ' + esc(doc.title) + '</div>' +
          (tags.length ? '<div class="tags">' + tags.map((t) => '<span class="tag">' + esc(t) + '</span>').join("") + '</div>' : '') +
          '<div class="doc-body">' + esc(doc.contentText || doc.summary || "（空白文档）") + '</div>' +
        '</div>';
      } else {
        const docs = Array.isArray(d.documents) ? d.documents : [];
        inner += '<div class="hero">' +
          '<h1>' + esc(d.greeting || ("你好，" + userName)) + '</h1>' +
          '<div class="search-row">' +
            '<form class="search-box" id="searchForm"><span style="color:var(--muted)">🔍</span><input id="searchInput" value="' + esc(state.query || d.query || "") + '" placeholder="搜索文档标题或正文…" /></form>' +
            '<button class="primary-btn" id="newPageBtn" type="button">新建页面</button>' +
          '</div>' +
        '</div>' +
        '<div class="sec-head"><span>' + esc(d.query ? ('搜索“' + d.query + '”结果') : "最近访问的页面") + '</span><span>' + docs.length + ' 篇</span></div>';
        if (docs.length === 0) {
          inner += '<div class="empty">没有匹配的文档，点击右上「新建页面」或直接让 ChatGPT 帮你撰写写入。</div>';
        } else {
          inner += '<div class="grid">' + docs.map((item) =>
            '<button class="card" type="button" data-doc-id="' + esc(item.id) + '">' +
              '<div><div class="card-ico">' + esc(item.icon || "📄") + '</div><div class="card-title">' + esc(item.title) + '</div></div>' +
              '<div class="card-date">' + esc(fmtDate(item.updatedAt)) + '</div>' +
            '</button>'
          ).join("") + '</div>';
        }
      }

      root.innerHTML = inner;
      document.getElementById("openExtBtn")?.addEventListener("click", () => openExternal(openUrl));
      document.getElementById("newPageBtn")?.addEventListener("click", () => { state.creating = true; render(); });
      document.getElementById("cancelCreateBtn")?.addEventListener("click", () => { state.creating = false; render(); });
      document.getElementById("backHomeBtn")?.addEventListener("click", () => callTool("clawnote_home", {}));
      document.getElementById("searchForm")?.addEventListener("submit", (e) => {
        e.preventDefault();
        const q = document.getElementById("searchInput")?.value?.trim() || "*";
        state.query = q === "*" ? "" : q;
        callTool("clawnote_search_pages", { query: q });
      });
      document.getElementById("submitCreateBtn")?.addEventListener("click", () => {
        const title = document.getElementById("newTitle")?.value?.trim() || "未命名文档";
        const content = document.getElementById("newContent")?.value || "";
        if (!content.trim()) return;
        callTool("clawnote_create_page", { title, content });
      });
      document.querySelectorAll("[data-doc-id]").forEach((btn) => {
        btn.addEventListener("click", () => callTool("clawnote_read_page", { documentId: btn.getAttribute("data-doc-id") }));
      });
    }

    render();
  </script>
</body>
</html>`;
}
