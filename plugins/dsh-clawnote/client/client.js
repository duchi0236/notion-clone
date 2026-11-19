window.__ModuleLoader__.load({
  id: "dsh-clawnote",
  factory: (require) => {
    var module = { exports: {} };
    var exports = module.exports;

    var React = require("react");
    var h = React.createElement;
    var useEffect = React.useEffect;
    var useState = React.useState;
    var useCallback = React.useCallback;
    var useRef = React.useRef;

    var PANEL_ID = "clawnote";
    var STYLE_ID = "clawnote-panel-style";
    var ENVIRONMENT_KEY = "dsh-clawnote.environment";

    var TYPE_LABEL = {
      document: "文档",
      "work-item": "任务",
      record: "记录",
      "calendar-event": "日历",
    };
    var TYPE_ICON = {
      document: "doc",
      "work-item": "task",
      record: "record",
      "calendar-event": "calendar",
    };
    var FILTERS = [
      { id: "all", label: "全部" },
      { id: "document", label: "文档" },
      { id: "work-item", label: "任务" },
      { id: "record", label: "记录" },
      { id: "calendar-event", label: "日历" },
    ];

    var CSS = [
      '.cn-root{--cn-bg:#ffffff;--cn-text:#0f1115;--cn-muted:#5f6470;--cn-faint:#8b909a;',
      '--cn-border:rgba(15,17,21,.08);--cn-border-strong:rgba(15,17,21,.16);',
      '--cn-surface:#f7f8fa;--cn-surface-2:#f1f2f5;--cn-hover:rgba(15,17,21,.04);',
      '--cn-accent:#4d6bfe;--cn-accent-soft:rgba(77,107,254,.10);--cn-accent-line:rgba(77,107,254,.35);',
      '--cn-green:#16a34a;--cn-red:#dc2626;--cn-amber:#b45309;--cn-amber-soft:rgba(180,83,9,.10);',
      '--cn-shadow:0 1px 2px rgba(15,17,21,.04);--cn-shadow-lg:0 14px 34px rgba(15,17,21,.10);',
      '--cn-mono:"SF Mono","JetBrains Mono","Fira Code",Consolas,Menlo,monospace;',
      'box-sizing:border-box;height:100%;overflow-y:auto;background:var(--cn-bg);color:var(--cn-text);',
      'font-family:-apple-system,BlinkMacSystemFont,"Segoe UI","PingFang SC","Hiragino Sans GB","Microsoft YaHei",sans-serif;',
      'font-size:14px;line-height:1.5;-webkit-font-smoothing:antialiased}',
      'body[data-ds-dark-theme] .cn-root{--cn-bg:#0f1115;--cn-text:#f3f4f6;--cn-muted:#a1a7b3;--cn-faint:#6b7280;',
      '--cn-border:rgba(255,255,255,.09);--cn-border-strong:rgba(255,255,255,.18);--cn-surface:#16181e;',
      '--cn-surface-2:#1c1f27;--cn-hover:rgba(255,255,255,.05);--cn-accent:#8ea2ff;--cn-accent-soft:rgba(142,162,255,.14);',
      '--cn-accent-line:rgba(142,162,255,.4);--cn-shadow:0 1px 2px rgba(0,0,0,.3);--cn-shadow-lg:0 18px 40px rgba(0,0,0,.45)}',
      '.cn-root *{box-sizing:border-box}',
      '.cn-container{width:100%;max-width:1080px;margin:0 auto;padding:calc(var(--dsh-frame-top-clearance,24px) + 22px) 32px 48px}',
      '.cn-header{display:flex;align-items:flex-start;justify-content:space-between;gap:16px;margin-bottom:22px}',
      '.cn-brand{display:flex;align-items:center;gap:12px;min-width:0}',
      '.cn-logo{display:grid;place-items:center;width:38px;height:38px;border-radius:11px;background:var(--cn-accent-soft);color:var(--cn-accent);box-shadow:inset 0 0 0 1px var(--cn-accent-line)}',
      '.cn-brand h1{margin:0;font-size:21px;line-height:1.2;font-weight:650;letter-spacing:-.02em}',
      '.cn-brand p{margin:3px 0 0;font-size:12px;color:var(--cn-faint);letter-spacing:.01em}',
      '.cn-header-actions{display:flex;align-items:center;gap:8px;flex-shrink:0}',
      '.cn-status{display:inline-flex;align-items:center;gap:7px;height:30px;padding:0 11px;border:1px solid var(--cn-border);border-radius:999px;background:var(--cn-surface);font-size:12px;color:var(--cn-muted);white-space:nowrap}',
      '.cn-dot{width:7px;height:7px;border-radius:50%;background:var(--cn-faint);flex:none}',
      '.cn-status.is-ok .cn-dot{background:var(--cn-green);box-shadow:0 0 0 3px rgba(22,163,74,.13)}',
      '.cn-status.is-bad .cn-dot{background:var(--cn-red);box-shadow:0 0 0 3px rgba(220,38,38,.12)}',
      '.cn-status-lat{color:var(--cn-faint);font-variant-numeric:tabular-nums}',
      '.cn-icon-btn{display:grid;place-items:center;width:32px;height:32px;border:1px solid var(--cn-border);border-radius:9px;background:var(--cn-bg);color:var(--cn-muted);cursor:pointer;transition:background .15s,border-color .15s,color .15s,transform .15s}',
      '.cn-icon-btn:hover{background:var(--cn-hover);border-color:var(--cn-border-strong);color:var(--cn-text)}',
      '.cn-icon-btn:active{transform:scale(.96)}',
      '.cn-icon-btn:focus-visible{outline:2px solid var(--cn-accent);outline-offset:2px}',
      '.cn-app-btn{display:inline-flex;align-items:center;gap:6px;height:32px;padding:0 11px;border:1px solid var(--cn-border);border-radius:9px;background:var(--cn-bg);color:var(--cn-text);font:inherit;font-size:12.5px;font-weight:550;cursor:pointer;white-space:nowrap;text-decoration:none;transition:background .15s,border-color .15s,transform .15s}',
      '.cn-app-btn:hover{background:var(--cn-hover);border-color:var(--cn-border-strong)}',
      '.cn-app-btn:active{transform:scale(.98)}',
      '.cn-app-btn:disabled{cursor:default;color:var(--cn-faint)}',
      '.cn-app-btn:focus-visible{outline:2px solid var(--cn-accent);outline-offset:2px}',
      '.cn-environment{height:32px;max-width:100%;padding:0 8px;border:1px solid var(--cn-border);border-radius:9px;background:var(--cn-bg);color:var(--cn-text);font:inherit;font-size:12px}',
      '.cn-view-switch{display:flex;width:max-content;margin-bottom:20px}',
      '.cn-container.is-workspace{display:flex;flex-direction:column;max-width:none;height:100%;min-height:360px;padding:calc(var(--dsh-frame-top-clearance,24px) + 8px) 12px 0}',
      '.is-workspace .cn-header{align-items:center;margin-bottom:8px}',
      '.is-workspace .cn-view-switch{margin-bottom:8px}',
      '.cn-workspace{position:relative;display:flex;flex:1;min-height:0;border:1px solid var(--cn-border);border-radius:12px 12px 0 0;overflow:hidden;background:var(--cn-bg)}',
      '.cn-workspace-host{display:flex;flex:1;min-width:0;min-height:0}',
      '.cn-workspace-host webview,.cn-workspace iframe{display:flex;width:100%;height:100%;border:0}',
      '.cn-workspace-message{position:absolute;inset:0;display:flex;align-items:center;justify-content:center;gap:12px;padding:16px;background:var(--cn-bg);color:var(--cn-muted);text-align:center}',
      '.cn-search{display:flex;align-items:center;gap:10px;height:48px;padding:0 8px 0 14px;border:1px solid var(--cn-border-strong);border-radius:13px;background:var(--cn-bg);box-shadow:var(--cn-shadow);transition:border-color .18s,box-shadow .18s}',
      '.cn-search:focus-within{border-color:var(--cn-accent-line);box-shadow:0 0 0 4px var(--cn-accent-soft),var(--cn-shadow)}',
      '.cn-search-icon{display:grid;place-items:center;color:var(--cn-faint);flex:none}',
      '.cn-search-input{flex:1;min-width:0;height:100%;border:0;outline:0;background:transparent;color:var(--cn-text);font:inherit;font-size:15px;letter-spacing:.005em}',
      '.cn-search-input::placeholder{color:var(--cn-faint)}',
      '.cn-kbd{flex:none;display:inline-grid;place-items:center;min-width:22px;height:22px;padding:0 6px;border:1px solid var(--cn-border);border-radius:6px;background:var(--cn-surface);color:var(--cn-faint);font-family:var(--cn-mono);font-size:11px}',
      '.cn-clear{display:grid;place-items:center;width:24px;height:24px;border:0;border-radius:6px;background:transparent;color:var(--cn-faint);cursor:pointer;flex:none}',
      '.cn-clear:hover{background:var(--cn-hover);color:var(--cn-text)}',
      '.cn-search-btn{flex:none;height:36px;padding:0 16px;border:1px solid transparent;border-radius:9px;background:var(--cn-accent);color:#fff;font:inherit;font-size:13px;font-weight:600;cursor:pointer;display:inline-flex;align-items:center;gap:7px;transition:filter .15s,opacity .15s}',
      '.cn-search-btn:hover{filter:brightness(1.05)}',
      '.cn-search-btn:active{filter:brightness(.95)}',
      '.cn-search-btn:disabled{opacity:.6;cursor:default}',
      '.cn-search-btn:focus-visible{outline:2px solid var(--cn-accent);outline-offset:2px}',
      '.cn-workflows-panel{display:grid;gap:16px;max-width:640px;padding:22px 0}',
      '.cn-workflows-panel h2,.cn-workflows-panel p{margin:0}',
      '.cn-workflows-panel label{display:grid;gap:6px}',
      '.cn-workflows-panel .cn-environment{width:100%;height:auto;min-height:32px}',
      '.cn-workflows-actions{display:flex;gap:8px;flex-wrap:wrap;align-items:center}',
      '.cn-toolbar{display:flex;align-items:center;justify-content:space-between;gap:12px;margin:18px 0 14px}',
      '.cn-tabs{display:flex;flex-wrap:wrap;gap:4px;padding:3px;border:1px solid var(--cn-border);border-radius:11px;background:var(--cn-surface)}',
      '.cn-tab{height:28px;padding:0 11px;border:0;border-radius:8px;background:transparent;color:var(--cn-muted);font:inherit;font-size:12px;cursor:pointer;transition:background .15s,color .15s,box-shadow .15s}',
      '.cn-tab:hover{color:var(--cn-text)}',
      '.cn-tab.is-active{background:var(--cn-bg);color:var(--cn-text);font-weight:600;box-shadow:0 1px 2px rgba(15,17,21,.06),inset 0 0 0 1px var(--cn-border)}',
      '.cn-tab:focus-visible{outline:2px solid var(--cn-accent);outline-offset:1px}',
      '.cn-count{font-size:12px;color:var(--cn-faint);font-variant-numeric:tabular-nums;white-space:nowrap}',
      '.cn-alert{display:flex;align-items:flex-start;gap:10px;padding:11px 13px;margin-bottom:14px;border:1px solid rgba(220,38,38,.28);border-radius:11px;background:rgba(220,38,38,.06);color:var(--cn-red);font-size:12.5px;line-height:1.55}',
      '.cn-alert button{margin-left:auto;flex:none;border:1px solid currentColor;border-radius:7px;background:transparent;color:inherit;font:inherit;font-size:12px;padding:4px 9px;cursor:pointer}',
      '.cn-results{display:grid;grid-template-columns:repeat(auto-fill,minmax(330px,1fr));gap:10px}',
      '.cn-card{--cn-tone:var(--cn-accent);--cn-tone-soft:var(--cn-accent-soft);display:flex;gap:12px;width:100%;padding:14px;border:1px solid var(--cn-border);border-radius:14px;background:var(--cn-bg);color:inherit;font:inherit;text-align:left;cursor:pointer;transition:border-color .16s,box-shadow .16s,transform .16s;position:relative;overflow:hidden}',
      '.cn-card:hover{border-color:var(--cn-border-strong);box-shadow:var(--cn-shadow-lg);transform:translateY(-1px)}',
      '.cn-card:focus-visible{outline:2px solid var(--cn-accent);outline-offset:2px}',
      '.cn-card[data-type="work-item"]{--cn-tone:#d97706;--cn-tone-soft:rgba(217,119,6,.12)}',
      '.cn-card[data-type="record"]{--cn-tone:#8b5cf6;--cn-tone-soft:rgba(139,92,246,.12)}',
      '.cn-card[data-type="calendar-event"]{--cn-tone:#0d9488;--cn-tone-soft:rgba(13,148,136,.12)}',
      '.cn-card-icon{display:grid;place-items:center;width:34px;height:34px;flex:none;border-radius:10px;background:var(--cn-tone-soft);color:var(--cn-tone)}',
      '.cn-card-main{display:flex;flex-direction:column;gap:4px;min-width:0;flex:1}',
      '.cn-card-head{display:flex;align-items:baseline;gap:8px;min-width:0}',
      '.cn-card-title{flex:1;min-width:0;font-size:14px;font-weight:600;line-height:1.35;letter-spacing:-.005em;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}',
      '.cn-card-time{flex:none;font-size:11px;color:var(--cn-faint);font-variant-numeric:tabular-nums}',
      '.cn-card-snippet{font-size:12.5px;line-height:1.55;color:var(--cn-muted);display:-webkit-box;-webkit-line-clamp:2;-webkit-box-orient:vertical;overflow:hidden;min-height:2.9em}',
      '.cn-card-foot{display:flex;align-items:center;gap:8px;margin-top:2px}',
      '.cn-chip{display:inline-flex;align-items:center;height:19px;padding:0 7px;border-radius:6px;background:var(--cn-tone-soft);color:var(--cn-tone);font-size:10.5px;font-weight:600;letter-spacing:.02em}',
      '.cn-mono{font-family:var(--cn-mono);font-size:10.5px;color:var(--cn-faint);overflow:hidden;text-overflow:ellipsis;white-space:nowrap}',
      '.cn-card-arrow{position:absolute;right:12px;bottom:12px;color:var(--cn-faint);opacity:0;transform:translateX(-3px);transition:opacity .16s,transform .16s}',
      '.cn-card:hover .cn-card-arrow{opacity:1;transform:translateX(0)}',
      '.cn-skeleton{height:112px;border:1px solid var(--cn-border);border-radius:14px;background:linear-gradient(100deg,var(--cn-surface) 30%,var(--cn-surface-2) 50%,var(--cn-surface) 70%);background-size:200% 100%;animation:cn-shimmer 1.25s ease-in-out infinite}',
      '@keyframes cn-shimmer{from{background-position:180% 0}to{background-position:-20% 0}}',
      '.cn-empty{display:flex;flex-direction:column;align-items:center;justify-content:center;gap:6px;min-height:300px;padding:32px 20px;border:1px dashed var(--cn-border-strong);border-radius:16px;text-align:center}',
      '.cn-empty-icon{display:grid;place-items:center;width:46px;height:46px;border-radius:14px;background:var(--cn-surface);color:var(--cn-faint);margin-bottom:4px}',
      '.cn-empty strong{font-size:14px;font-weight:600}',
      '.cn-empty span{font-size:12.5px;color:var(--cn-muted);max-width:340px;line-height:1.6}',
      '.cn-detail{max-width:820px}',
      '.cn-back{display:inline-flex;align-items:center;gap:6px;height:30px;padding:0 10px 0 8px;border:1px solid var(--cn-border);border-radius:8px;background:var(--cn-bg);color:var(--cn-muted);font:inherit;font-size:12px;cursor:pointer;transition:background .15s,color .15s,border-color .15s}',
      '.cn-back:hover{background:var(--cn-hover);color:var(--cn-text);border-color:var(--cn-border-strong)}',
      '.cn-back:focus-visible{outline:2px solid var(--cn-accent);outline-offset:2px}',
      '.cn-detail-head{display:flex;align-items:center;gap:8px;margin:18px 0 8px}',
      '.cn-detail-type{display:inline-flex;align-items:center;height:22px;padding:0 8px;border-radius:7px;background:var(--cn-accent-soft);color:var(--cn-accent);font-size:11px;font-weight:600}',
      '.cn-detail-time{font-size:12px;color:var(--cn-faint)}',
      '.cn-detail-type[data-type="work-item"]{background:rgba(217,119,6,.12);color:#d97706}',
      '.cn-detail-type[data-type="record"]{background:rgba(139,92,246,.12);color:#8b5cf6}',
      '.cn-detail-type[data-type="calendar-event"]{background:rgba(13,148,136,.12);color:#0d9488}',
      '.cn-detail-title{margin:0;font-size:26px;line-height:1.28;font-weight:650;letter-spacing:-.02em;word-break:break-word}',
      '.cn-detail-meta{display:flex;align-items:center;flex-wrap:wrap;gap:8px;margin:12px 0 0}',
      '.cn-id{display:inline-block;max-width:100%;padding:4px 8px;border:1px solid var(--cn-border);border-radius:7px;background:var(--cn-surface);color:var(--cn-faint);font-family:var(--cn-mono);font-size:11px;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}',
      '.cn-copy{display:inline-flex;align-items:center;gap:5px;height:26px;padding:0 9px;border:1px solid var(--cn-border);border-radius:7px;background:var(--cn-bg);color:var(--cn-muted);font:inherit;font-size:11.5px;cursor:pointer;transition:background .15s,color .15s,border-color .15s}',
      '.cn-copy:hover{background:var(--cn-hover);color:var(--cn-text);border-color:var(--cn-border-strong)}',
      '.cn-copy.is-done{color:var(--cn-green);border-color:rgba(22,163,74,.4)}',
      '.cn-tags{display:flex;flex-wrap:wrap;gap:6px;margin-top:12px}',
      '.cn-tag{height:22px;display:inline-flex;align-items:center;padding:0 8px;border-radius:999px;background:var(--cn-surface);color:var(--cn-muted);font-size:11px}',
      '.cn-notice{display:flex;gap:9px;margin-top:16px;padding:11px 13px;border:1px solid rgba(180,83,9,.25);border-radius:11px;background:var(--cn-amber-soft);color:var(--cn-amber);font-size:12.5px;line-height:1.6}',
      '.cn-fields{display:grid;grid-template-columns:repeat(auto-fit,minmax(220px,1fr));gap:10px;margin-top:16px}',
      '.cn-field{padding:11px 13px;border:1px solid var(--cn-border);border-radius:11px;background:var(--cn-bg)}',
      '.cn-field-key{display:block;font-size:11px;color:var(--cn-faint);margin-bottom:3px;letter-spacing:.02em}',
      '.cn-field-value{font-size:13.5px;line-height:1.5;word-break:break-word}',
      '.cn-article{margin-top:16px;padding:22px 24px;border:1px solid var(--cn-border);border-radius:16px;background:var(--cn-bg);box-shadow:var(--cn-shadow);white-space:pre-wrap;word-break:break-word;font-size:15px;line-height:1.85;color:var(--cn-text)}',
      '.cn-article code{font-family:var(--cn-mono);font-size:.9em;background:var(--cn-surface);padding:1px 5px;border-radius:5px}',
      '.cn-doc-frame{margin-top:16px;border:1px solid var(--cn-border);border-radius:16px;overflow:hidden;background:#fff;box-shadow:var(--cn-shadow)}',
      '.cn-doc-frame iframe{display:block;width:100%;border:0;background:#fff}',
      '.cn-doc-note{display:flex;align-items:center;gap:8px;margin-top:12px;font-size:11.5px;color:var(--cn-faint)}',
      '.cn-footer{display:flex;align-items:center;justify-content:space-between;gap:12px;margin-top:28px;padding-top:14px;border-top:1px solid var(--cn-border);font-size:11px;color:var(--cn-faint)}',
      '.cn-footer kbd{font-family:var(--cn-mono);font-size:10px;border:1px solid var(--cn-border);border-radius:5px;padding:1px 5px;background:var(--cn-surface)}',
      '.cn-spinner{width:13px;height:13px;border:2px solid rgba(255,255,255,.35);border-top-color:#fff;border-radius:50%;animation:cn-spin .7s linear infinite}',
      '@keyframes cn-spin{to{transform:rotate(360deg)}}',
      '.cn-fade{animation:cn-fade .22s ease both}',
      '@keyframes cn-fade{from{opacity:0;transform:translateY(3px)}to{opacity:1;transform:none}}',
      '@media (max-width:720px){.cn-container{padding-left:18px;padding-right:18px}.cn-results{grid-template-columns:1fr}.cn-brand p{display:none}.cn-kbd{display:none}.cn-detail-title{font-size:22px}.cn-article{padding:16px 16px}}',
      '@media (max-width:540px){.cn-header{flex-wrap:wrap;gap:12px}.cn-header-actions{flex-wrap:wrap}}',
      '@media (prefers-reduced-motion:reduce){.cn-root *{animation-duration:.01ms !important;transition-duration:.01ms !important}}',
    ].join("");

    var ICON_PATHS = {
      search: [
        ["circle", { cx: 11, cy: 11, r: 7 }],
        ["path", { d: "m20 20-3.5-3.5" }],
      ],
      refresh: [
        ["path", { d: "M20 11a8 8 0 1 0-2.3 5.7" }],
        ["path", { d: "M20 4v7h-7" }],
      ],
      back: [
        ["path", { d: "M19 12H5" }],
        ["path", { d: "m12 19-7-7 7-7" }],
      ],
      arrow: [
        ["path", { d: "M5 12h14" }],
        ["path", { d: "m12 5 7 7-7 7" }],
      ],
      copy: [
        ["rect", { x: 9, y: 9, width: 12, height: 12, rx: 2 }],
        ["path", { d: "M5 15H4a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h9a2 2 0 0 1 2 2v1" }],
      ],
      check: [["path", { d: "m20 6-11 11-5-5" }]],
      close: [
        ["path", { d: "M18 6 6 18" }],
        ["path", { d: "m6 6 12 12" }],
      ],
      doc: [
        ["path", { d: "M14 3H7a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2V8z" }],
        ["path", { d: "M14 3v5h5" }],
      ],
      task: [
        ["rect", { x: 4, y: 4, width: 16, height: 16, rx: 3 }],
        ["path", { d: "m8.5 12 2.5 2.5 4.5-5" }],
      ],
      record: [
        ["rect", { x: 3, y: 5, width: 18, height: 14, rx: 2 }],
        ["path", { d: "M3 10h18" }],
        ["path", { d: "M9 10v9" }],
      ],
      calendar: [
        ["rect", { x: 3, y: 5, width: 18, height: 16, rx: 2 }],
        ["path", { d: "M16 3v4M8 3v4M3 11h18" }],
      ],
      external: [
        ["path", { d: "M15 3h6v6" }],
        ["path", { d: "M10 14 21 3" }],
        ["path", { d: "M21 14v7H3V3h7" }],
      ],
    };

    function icon(name, size) {
      var paths = ICON_PATHS[name] || ICON_PATHS.doc;
      return h(
        "svg",
        {
          width: size || 16,
          height: size || 16,
          viewBox: "0 0 24 24",
          fill: "none",
          stroke: "currentColor",
          strokeWidth: 1.8,
          strokeLinecap: "round",
          strokeLinejoin: "round",
          "aria-hidden": true,
        },
        paths.map(function (entry, index) {
          return h(entry[0], Object.assign({ key: index }, entry[1]));
        }),
      );
    }

    function injectStyles() {
      if (typeof document === "undefined") return;
      if (document.getElementById(STYLE_ID)) return;
      var style = document.createElement("style");
      style.id = STYLE_ID;
      style.textContent = CSS;
      (document.head || document.documentElement).appendChild(style);
    }

    function formatTime(value) {
      if (!value) return "";
      var date = new Date(value);
      if (Number.isNaN(date.getTime())) return "";
      var diff = Date.now() - date.getTime();
      if (diff < 60_000) return "刚刚";
      if (diff < 3_600_000) return Math.floor(diff / 60_000) + " 分钟前";
      if (diff < 86_400_000) return Math.floor(diff / 3_600_000) + " 小时前";
      if (diff < 7 * 86_400_000) return Math.floor(diff / 86_400_000) + " 天前";
      return date.getMonth() + 1 + "月" + date.getDate() + "日";
    }

    function shortId(value) {
      if (!value) return "";
      return value.length > 20 ? value.slice(0, 8) + "…" + value.slice(-6) : value;
    }

    function formatLatency(value) {
      if (!Number.isFinite(value)) return "";
      return value < 1000 ? value + "ms" : (value / 1000).toFixed(1) + "s";
    }

    function parseJsonObject(value) {
      if (typeof value !== "string") return null;
      try {
        var parsed = JSON.parse(value);
        return parsed && typeof parsed === "object" && !Array.isArray(parsed) ? parsed : null;
      } catch {
        return null;
      }
    }

    function humanizeSnippet(item) {
      var data = parseJsonObject(item.snippet);
      if (!data) return item.snippet || item.id || "";
      if (item.type === "work-item") {
        var parts = [
          data.status,
          data.owner,
          data.dueDate,
          data.priority ? data.priority + "优先级" : "",
          Number.isFinite(Number(data.progress)) ? data.progress + "%" : "",
        ].filter(Boolean);
        return parts.join(" · ");
      }
      if (item.type === "record") {
        var entries = Object.keys(data)
          .filter(function (key) {
            return key.charAt(0) !== "_" && data[key] !== null && data[key] !== "" && typeof data[key] !== "object";
          })
          .slice(0, 4)
          .map(function (key) {
            return key + ": " + String(data[key]);
          });
        return entries.join(" · ");
      }
      return item.snippet || item.id || "";
    }

    var FIELD_LABELS = {
      owner: "负责人",
      status: "状态",
      priority: "优先级",
      dueDate: "截止日期",
      startDate: "开始日期",
      endDate: "结束日期",
      progress: "进度",
      location: "地点",
      description: "描述",
    };

    function FieldList(props) {
      var data = props.data || {};
      var keys = Object.keys(data).filter(function (key) {
        return (
          key.charAt(0) !== "_" &&
          key !== "name" &&
          data[key] !== null &&
          data[key] !== "" &&
          typeof data[key] !== "object"
        );
      });
      if (!keys.length) return null;
      return h(
        "div",
        { className: "cn-fields" },
        keys.map(function (key) {
          return h(
            "div",
            { className: "cn-field", key: key },
            h("span", { className: "cn-field-key" }, FIELD_LABELS[key] || key),
            h(
              "span",
              { className: "cn-field-value" },
              key === "progress" && Number.isFinite(Number(data[key])) ? data[key] + "%" : String(data[key]),
            ),
          );
        }),
      );
    }

    function prettyContent(value) {
      if (typeof value !== "string") return "";
      try {
        var parsed = JSON.parse(value);
        if (parsed && typeof parsed === "object") return JSON.stringify(parsed, null, 2);
      } catch {}
      return value;
    }

    async function fetchJson(path, init) {
      var response = await fetch(path, init);
      var data = {};
      try {
        data = await response.json();
      } catch {}
      if (!response.ok) {
        throw new Error(data && data.error ? data.error : "HTTP " + response.status);
      }
      return data;
    }

    function LogoMark() {
      return h(
        "svg",
        {
          width: 21,
          height: 21,
          viewBox: "0 0 24 24",
          fill: "none",
          stroke: "currentColor",
          strokeWidth: 1.7,
          strokeLinecap: "round",
          strokeLinejoin: "round",
          "aria-hidden": true,
        },
        h("path", { d: "M5 4.5A2.5 2.5 0 0 1 7.5 2H19v20H7.5A2.5 2.5 0 0 1 5 19.5z" }),
        h("path", { d: "M5 19.5A2.5 2.5 0 0 1 7.5 17H19" }),
        h("path", { d: "M9 7h6M9 11h4" }),
      );
    }

    function ClawNoteIcon() {
      return h(
        "svg",
        {
          width: 16,
          height: 16,
          viewBox: "0 0 24 24",
          fill: "none",
          stroke: "currentColor",
          strokeWidth: 1.8,
          strokeLinecap: "round",
          strokeLinejoin: "round",
          "aria-hidden": true,
        },
        h("path", { d: "M6 3h9l4 4v14H6z" }),
        h("path", { d: "M14 3v5h5" }),
        h("path", { d: "M9 13h7" }),
        h("path", { d: "M9 17h5" }),
      );
    }

    function StatusPill(props) {
      var status = props.status;
      var ok = Boolean(status && status.reachable && status.tokenConfigured);
      var label = !status
        ? "连接中"
        : !status.tokenConfigured
          ? "缺少 Token"
          : status.reachable
            ? "已连接"
            : "连接失败";
      return h(
        "span",
        {
          className: "cn-status " + (ok ? "is-ok" : "is-bad"),
          title: status && status.baseUrl ? status.baseUrl + (status.error ? " · " + status.error : "") : "",
        },
        h("span", { className: "cn-dot" }),
        h("span", null, label),
        status && Number.isFinite(status.latencyMs)
          ? h("span", { className: "cn-status-lat" }, formatLatency(status.latencyMs))
          : null,
      );
    }

    function ResultCard(props) {
      var item = props.item;
      return h(
        "button",
        {
          type: "button",
          className: "cn-card",
          "data-type": item.type,
          onClick: function () {
            props.onOpen(item);
          },
        },
        h("span", { className: "cn-card-icon" }, icon(TYPE_ICON[item.type] || "doc", 16)),
        h(
          "span",
          { className: "cn-card-main" },
          h(
            "span",
            { className: "cn-card-head" },
            h("span", { className: "cn-card-title" }, item.title || "(untitled)"),
            h("span", { className: "cn-card-time" }, formatTime(item.updatedAt)),
          ),
          h("span", { className: "cn-card-snippet" }, humanizeSnippet(item)),
          h(
            "span",
            { className: "cn-card-foot" },
            h("span", { className: "cn-chip" }, TYPE_LABEL[item.type] || item.type || "内容"),
            h("code", { className: "cn-mono" }, shortId(item.id)),
          ),
        ),
        h("span", { className: "cn-card-arrow" }, icon("arrow", 14)),
      );
    }

    function withBase(html, baseUrl) {
      if (!html) return "";
      var base = baseUrl ? '<base href="' + baseUrl.replace(/\/+$/, "") + '/">' : "";
      if (/<head[^>]*>/i.test(html)) {
        return html.replace(/<head([^>]*)>/i, "<head$1>" + base);
      }
      return '<!doctype html><html><head><meta charset="utf-8">' + base + '</head><body style="margin:0">' + html + "</body></html>";
    }

    function DocumentFrame(props) {
      var frameRef = useRef(null);
      var heightState = useState(620);
      var height = heightState[0];
      var setHeight = heightState[1];

      function onLoad() {
        try {
          var frame = frameRef.current;
          var documentRef = frame && frame.contentDocument;
          if (!documentRef) return;
          var measured = Math.max(
            documentRef.documentElement ? documentRef.documentElement.scrollHeight : 0,
            documentRef.body ? documentRef.body.scrollHeight : 0,
          );
          if (measured > 0) setHeight(Math.min(Math.max(measured, 480), 1600));
        } catch {}
      }

      function scheduleMeasure() {
        onLoad();
        setTimeout(onLoad, 350);
        setTimeout(onLoad, 1200);
      }

      return h("iframe", {
        ref: frameRef,
        style: { height: height + "px" },
        sandbox: "allow-same-origin",
        srcDoc: withBase(props.html, props.baseUrl),
        title: "ClawNote 文档",
        onLoad: scheduleMeasure,
      });
    }

    function appUrl(baseUrl, documentId) {
      if (typeof baseUrl !== "string" || !baseUrl.trim()) return "";
      try {
        var url = new URL(baseUrl);
        if ((url.protocol !== "http:" && url.protocol !== "https:") || url.username || url.password) return "";
        url.pathname = url.pathname.replace(/\/+$/, "") + "/clawnote";
        url.search = "";
        url.hash = "";
        if (documentId) url.searchParams.set("doc", documentId);
        return url.href;
      } catch {
        return "";
      }
    }

    function OpenAppLink(props) {
      var href = appUrl(props.baseUrl, props.documentId);
      var mark = icon("external", 13);
      return href
        ? h(
            "a",
            { className: "cn-app-btn", href: href, target: "_blank", rel: "noopener noreferrer" },
            mark,
            props.label,
          )
        : h("button", { type: "button", className: "cn-app-btn", disabled: true }, mark, props.label);
    }

    function WorkspaceMessage(props) {
      return h(
        "div",
        { className: "cn-workspace-message", role: "status" },
        props.message,
        props.onRetry && h("button", { type: "button", className: "cn-app-btn", onClick: props.onRetry }, "重试"),
      );
    }

    function DesktopWorkspace(props) {
      var hostRef = useRef(null);
      var phaseState = useState("loading");
      var phase = phaseState[0];
      var setPhase = phaseState[1];
      var retryState = useState(0);
      var retry = retryState[0];
      var setRetry = retryState[1];
      var bridge = props.bridge;
      var href = props.href;
      var environment = props.environment;

      useEffect(function () {
        var host = hostRef.current;
        var active = true;
        var guest;
        var lease;
        var unsubscribe;
        var origin = new URL(href).origin;
        setPhase("loading");

        function failed() {
          if (active) setPhase("error");
        }

        async function navigate(url) {
          try {
            await guest.loadURL(url);
          } catch (error) {
            if (error && (error.errno === -3 || error.code === "ERR_ABORTED")) return;
            failed();
          }
        }

        bridge.acquire("session:clawnote-" + environment).then(function (reservation) {
          if (!active) return bridge.release(reservation.lease);
          lease = reservation.lease;
          guest = document.createElement("webview");
          guest.setAttribute("aria-label", "ClawNote 工作台");
          guest.setAttribute("name", lease);
          guest.setAttribute("partition", reservation.partition);
          guest.setAttribute("allowpopups", "");
          guest.setAttribute("src", "about:blank#" + lease);
          guest.addEventListener("dom-ready", function () { navigate(href); }, { once: true });
          guest.addEventListener("did-navigate", function (event) {
            if (active && /^https?:/.test(event.url)) setPhase("ready");
          });
          guest.addEventListener("did-fail-load", function (event) {
            if (event.isMainFrame && event.errorCode !== -3) failed();
          });
          guest.addEventListener("render-process-gone", failed);
          unsubscribe = bridge.onOpenRequested(lease, function (url) {
            if (active && new URL(url).origin === origin) navigate(url);
          });
          host.appendChild(guest);
        }).catch(failed);

        return function () {
          active = false;
          if (unsubscribe) unsubscribe();
          if (guest) guest.remove();
          if (lease) bridge.release(lease).catch(function () {});
        };
      }, [bridge, href, environment, retry]);

      return h(
        React.Fragment,
        null,
        h("div", { className: "cn-workspace-host", ref: hostRef }),
        phase === "loading" && h(WorkspaceMessage, { message: "正在打开 ClawNote…" }),
        phase === "error" && h(WorkspaceMessage, {
          message: "工作台加载失败。",
          onRetry: function () { setRetry(retry + 1); },
        }),
      );
    }

    function WorkspaceEntry(props) {
      var status = props.status;
      var href = appUrl(status && status.baseUrl);
      var desktop = window.dshDesktop;
      var bridge = desktop && desktop.protocolVersion === 1 && desktop.browser;
      var url = href && new URL(href);
      var localFrame = url && props.environment === "development" &&
        ["localhost", "127.0.0.1", "[::1]"].includes(url.hostname) && url.origin !== window.location.origin;
      var content;
      if (!href) {
        content = h(WorkspaceMessage, {
          message: status ? "无法获取工作台地址。" : "正在读取工作台地址…",
          onRetry: status ? props.onRetry : null,
        });
      } else if (bridge) {
        content = h(DesktopWorkspace, { bridge: bridge, href: href, environment: props.environment });
      } else if (localFrame) {
        content = h("iframe", {
          src: href,
          title: "ClawNote 开发工作台",
          sandbox: "allow-scripts allow-forms allow-same-origin allow-downloads",
          referrerPolicy: "no-referrer",
        });
      } else {
        content = h(WorkspaceMessage, { message: "请使用 DeepSeek Harness 桌面版在这里打开完整工作台。" });
      }
      return h("section", { className: "cn-workspace", "aria-label": "ClawNote 工作台" }, content);
    }

    function DetailView(props) {
      var detail = props.detail;
      var document = detail.document;
      var isDocument = detail.type === "document";
      var content = isDocument
        ? (document && (document.contentText || document.content)) || ""
        : prettyContent(detail.snippet);
      var fields = !isDocument ? parseJsonObject(detail.snippet) : null;
      var contentHtml = isDocument && typeof props.contentHtml === "string" ? props.contentHtml : "";
      var isHtmlStub = isDocument && content.trim() === "（HTML 页面）";
      var tags = document && Array.isArray(document.tags) ? document.tags : [];

      return h(
        "div",
        { className: "cn-detail cn-fade" },
        h(
          "button",
          {
            type: "button",
            className: "cn-back",
            onClick: props.onBack,
          },
          icon("back", 14),
          "返回结果",
        ),
        h(
          "div",
          { className: "cn-detail-head" },
          h(
            "span",
            { className: "cn-detail-type", "data-type": detail.type },
            TYPE_LABEL[detail.type] || detail.type,
          ),
          h("span", { className: "cn-detail-time" }, formatTime(detail.updatedAt)),
        ),
        h("h2", { className: "cn-detail-title" }, (document && document.title) || detail.title || "(untitled)"),
        h(
          "div",
          { className: "cn-detail-meta" },
          h("code", { className: "cn-id", title: detail.id }, detail.id),
          h(
            "button",
            {
              type: "button",
              className: "cn-copy" + (props.copied ? " is-done" : ""),
              onClick: props.onCopy,
            },
            icon(props.copied ? "check" : "copy", 12),
            props.copied ? "已复制" : "复制 id",
          ),
          isDocument
            ? h(OpenAppLink, {
                baseUrl: props.baseUrl,
                documentId: detail.id,
                label: "在 ClawNote 打开",
              })
            : null,
        ),
        tags.length
          ? h(
              "div",
              { className: "cn-tags" },
              tags.map(function (tag, index) {
                return h("span", { className: "cn-tag", key: index }, tag);
              }),
            )
          : null,
        isHtmlStub && !contentHtml
          ? h(
              "div",
              { className: "cn-notice" },
              icon("doc", 14),
              h(
                "span",
                null,
                "这篇文档以 HTML 渲染保存，ClawNote 的 Agent 接口目前只返回占位文本；完整内容请在 ClawNote 中查看。",
              ),
            )
          : null,
        contentHtml
          ? h(
              "div",
              null,
              h("div", { className: "cn-doc-frame" }, h(DocumentFrame, { html: contentHtml, baseUrl: props.baseUrl })),
              h(
                "div",
                { className: "cn-doc-note" },
                icon("check", 12),
                "完整文档由 ClawNote 服务渲染；脚本已禁用。",
              ),
            )
          : fields
            ? h(FieldList, { data: fields })
            : h("article", { className: "cn-article" }, content || "（没有可显示的正文）"),
      );
    }

    function WorkflowPanel(props) {
      var [catalog, setCatalog] = useState(null);
      var [projectId, setProjectId] = useState("");
      var [changeId, setChangeId] = useState("");
      var [mode, setMode] = useState("manual");
      var [run, setRun] = useState(null);
      var [busy, setBusy] = useState(false);
      var [error, setError] = useState("");
      var [reload, setReload] = useState(0);
      var retry = useRef(null);
      var endpoint = "/clawnote/api/workflows?environment=" + encodeURIComponent(props.environment);
      var states = { queued:"已排队", running:"运行中", direction:"待选择样式",
        approval:"待确认规格", acceptance:"待验收", completed:"已验收", failed:"需要处理" };

      useEffect(function () {
        var controller = new AbortController();
        fetchJson(endpoint, { signal:controller.signal }).then(function (data) {
          if (controller.signal.aborted) return;
          setCatalog(data);
          setProjectId(function (selected) {
            return data.projects.some(function (p) { return p.id === selected; }) ? selected : data.projects[0]?.id || "";
          });
          setError("");
        }).catch(function (failure) {
          if (!controller.signal.aborted) setError(failure.message);
        });
        return function () { controller.abort(); };
      }, [endpoint, reload]);

      useEffect(function () {
        if (!run || !["queued", "running"].includes(run.status)) return;
        var controller = new AbortController();
        var timer = setTimeout(function () {
          var params = new URLSearchParams({ projectId:run.projectId, runId:run.id });
          fetchJson(endpoint + "&" + params, { signal:controller.signal }).then(function (data) {
            if (!controller.signal.aborted) { setRun(data.run); setError(""); }
          }).catch(function (failure) {
            if (!controller.signal.aborted) { setError(failure.message); setRun(Object.assign({}, run)); }
          });
        }, 3500);
        return function () { clearTimeout(timer); controller.abort(); };
      }, [endpoint, run]);

      async function launch(event) {
        event.preventDefault();
        if (busy || !projectId || !changeId || !mode) return;
        var selection = [projectId, changeId, mode].join(":");
        if (retry.current?.selection !== selection) {
          retry.current = { selection:selection, id:crypto.randomUUID() };
        }
        setBusy(true);
        setError("");
        try {
          var result = await fetchJson(endpoint, {
            method:"POST", headers:{ "Content-Type":"application/json" },
            body:JSON.stringify({ projectId:projectId, changeId:changeId, mode:mode, requestId:retry.current.id }),
          });
          setRun(result.run);
          retry.current = null;
        } catch (failure) { setError(failure.message); }
        finally { setBusy(false); }
      }

      var root = appUrl(props.status && props.status.baseUrl);
      var changeUrl = root && projectId ? new URL(root) : null;
      if (changeUrl) {
        changeUrl.search = new URLSearchParams({ view:"production", "production-tab":"workflows",
          "production-project":projectId, "workflow-mode":"requirement-development", "workflow-direction":mode });
      }
      var runUrl = root && run?.path ? new URL(root) : null;
      if (runUrl) {
        runUrl.search = new URLSearchParams(run.path.split("?")[1] || "");
      }
      var changes = catalog?.changes.filter(function (change) { return change.projectId === projectId; }) || [];
      var selectedChange = changes.some(function (change) { return change.id === changeId; });
      return h("form", { className:"cn-workflows-panel", onSubmit:launch },
        h("h2", null, catalog ? catalog.workflow.label + " · v" + catalog.workflow.version : "需求开发"),
        h("p", null, "选择一条已保存的生产变更，从需求、样式与交互规格运行到 Codex 开发与验收。"),
        error && h("p", { role:"alert" }, error),
        h("label", null, "生产项目", h("select", { className:"cn-environment", value:projectId, disabled:busy,
          onChange:function (event) { setProjectId(event.target.value); setChangeId(""); setRun(null); } },
          h("option", { value:"" }, "选择项目"),
          catalog?.projects.map(function (item) { return h("option", { key:item.id, value:item.id }, item.name); }))),
        h("label", null, "生产变更", h("select", { className:"cn-environment", value:selectedChange ? changeId : "", disabled:busy,
          onChange:function (event) { setChangeId(event.target.value); setRun(null); } },
          h("option", { value:"" }, changes.length ? "选择变更" : "暂无已保存的变更"),
          changes.map(function (item) { return h("option", { key:item.id, value:item.id }, item.title); }))),
        h("label", null, "运行模式", h("select", { className:"cn-environment", value:mode, disabled:busy,
          onChange:function (event) { setMode(event.target.value); } },
          catalog?.modes.map(function (item) { return h("option", { key:item.id, value:item.id }, item.label); }))),
        h("div", { className:"cn-workflows-actions" },
          h("button", { className:"cn-app-btn", type:"submit", disabled:busy || !selectedChange }, busy ? "正在启动…" : "启动需求开发"),
          h("button", { className:"cn-app-btn", type:"button", disabled:busy, onClick:function () { setReload(reload + 1); } }, "刷新变更"),
          changeUrl && h("a", { className:"cn-app-btn", href:changeUrl.href, target:"_blank", rel:"noopener noreferrer" }, "去 ClawNote 记录变更")),
        run && h("div", { className:"cn-workflows-actions" },
          h("span", { role:"status" }, states[run.status] || run.status),
          runUrl && h("a", { className:"cn-app-btn", href:runUrl.href, target:"_blank", rel:"noopener noreferrer" }, "查看运行与确认规格"))
      );
    }

    function ClawNotePanel() {
      var environmentState = useState(function () {
        try {
          return window.localStorage.getItem(ENVIRONMENT_KEY) === "development" ? "development" : "production";
        } catch {
          return "production";
        }
      });
      var environment = environmentState[0];
      var setEnvironment = environmentState[1];

      var viewState = useState("workspace");
      var view = viewState[0];
      var searchView = view === "search";
      var setView = viewState[1];

      var statusState = useState(null);
      var status = statusState[0];
      var setStatus = statusState[1];

      var errorState = useState("");
      var error = errorState[0];
      var setError = errorState[1];

      var queryState = useState("*");
      var query = queryState[0];
      var setQuery = queryState[1];

      var filterState = useState("all");
      var filter = filterState[0];
      var setFilter = filterState[1];

      var resultsState = useState([]);
      var results = resultsState[0];
      var setResults = resultsState[1];

      var searchingState = useState(false);
      var searching = searchingState[0];
      var setSearching = searchingState[1];

      var detailState = useState(null);
      var detail = detailState[0];
      var setDetail = detailState[1];

      var copiedState = useState(false);
      var copied = copiedState[0];
      var setCopied = copiedState[1];

      var inputRef = useRef(null);
      var rootRef = useRef(null);
      var searchLoaded = useRef(false);
      var requests = useRef({ status: 0, search: 0, detail: 0 });

      var loadStatus = useCallback(async function (selected) {
        var request = ++requests.current.status;
        try {
          var data = await fetchJson("/clawnote/api/status?environment=" + selected);
          if (request === requests.current.status) setStatus(data);
        } catch (failure) {
          if (request !== requests.current.status) return;
          setStatus({
            reachable: false,
            tokenConfigured: false,
            baseUrl: "",
            error: failure && failure.message ? failure.message : String(failure),
          });
        }
      }, []);

      var search = useCallback(async function (nextQuery, nextFilter, selected) {
        var request = ++requests.current.search;
        ++requests.current.detail;
        setSearching(true);
        setError("");
        setDetail(null);
        try {
          var payload = { query: nextQuery || "*", limit: 24 };
          if (nextFilter && nextFilter !== "all") payload.types = [nextFilter];
          var data = await fetchJson("/clawnote/api/search?environment=" + selected, {
            method: "POST",
            headers: { "content-type": "application/json" },
            body: JSON.stringify(payload),
          });
          if (request === requests.current.search) setResults(Array.isArray(data.results) ? data.results : []);
        } catch (failure) {
          if (request !== requests.current.search) return;
          setResults([]);
          setError(failure && failure.message ? failure.message : String(failure));
        } finally {
          if (request === requests.current.search) setSearching(false);
        }
      }, []);

      useEffect(
        function () {
          loadStatus(environment);
        },
        [loadStatus, environment],
      );

      useEffect(
        function () {
          if (!searchView || searchLoaded.current) return;
          searchLoaded.current = true;
          search("*", "all", environment);
        },
        [searchView, search, environment],
      );

      useEffect(
        function () {
          if (!searchView) return;
          function onKeyDown(event) {
            var target = event.target;
            var typing =
              target &&
              (target.tagName === "INPUT" ||
                target.tagName === "TEXTAREA" ||
                target.isContentEditable);
            if (event.key === "/" && !typing && !detail) {
              event.preventDefault();
              if (inputRef.current) inputRef.current.focus();
            }
            if (event.key === "Escape") {
              if (detail) {
                setDetail(null);
              } else if (query) {
                setQuery("");
                if (inputRef.current) inputRef.current.focus();
              }
            }
          }
          document.addEventListener("keydown", onKeyDown);
          return function () {
            document.removeEventListener("keydown", onKeyDown);
          };
        },
        [searchView, detail, query],
      );

      function scrollTop() {
        if (rootRef.current) {
          rootRef.current.scrollTo({ top: 0, behavior: "smooth" });
        }
      }

      function onSubmit(event) {
        event.preventDefault();
        search(query.trim() || "*", filter, environment);
        scrollTop();
      }

      function pickFilter(nextFilter) {
        if (nextFilter === filter) return;
        setFilter(nextFilter);
        search(query.trim() || "*", nextFilter, environment);
      }

      async function openResult(item) {
        var request = ++requests.current.detail;
        setError("");
        if (item.type !== "document") {
          setDetail(item);
          setCopied(false);
          scrollTop();
          return;
        }
        try {
          var data = await fetchJson("/clawnote/api/document?environment=" + environment + "&id=" + encodeURIComponent(item.id));
          if (request !== requests.current.detail) return;
          setDetail({
            type: item.type,
            id: item.id,
            title: item.title,
            updatedAt: item.updatedAt,
            document: data.document,
            contentHtml: typeof data.contentHtml === "string" ? data.contentHtml : "",
          });
          setCopied(false);
          scrollTop();
        } catch (failure) {
          if (request !== requests.current.detail) return;
          setError(failure && failure.message ? failure.message : String(failure));
        }
      }

      async function copyId() {
        if (!detail) return;
        try {
          await navigator.clipboard.writeText(detail.id);
          setCopied(true);
          setTimeout(function () {
            setCopied(false);
          }, 1600);
        } catch (failure) {
          setError("复制失败：" + (failure && failure.message ? failure.message : String(failure)));
        }
      }

      function refresh() {
        loadStatus(environment);
        search(query.trim() || "*", filter, environment);
      }

      function pickEnvironment(event) {
        var selected = event.target.value;
        if (selected === environment) return;
        ++requests.current.status;
        ++requests.current.search;
        ++requests.current.detail;
        searchLoaded.current = false;
        setSearching(false);
        setStatus(null);
        setResults([]);
        setDetail(null);
        setCopied(false);
        setError("");
        setQuery("*");
        setFilter("all");
        setEnvironment(selected);
        try {
          window.localStorage.setItem(ENVIRONMENT_KEY, selected);
        } catch {}
      }

      var statusError = status && status.error && !status.reachable;

      return h(
        "div",
        { className: "cn-root", ref: rootRef },
        h(
          "div",
          { className: "cn-container" + (view === "workspace" ? " is-workspace" : "") },
          h(
            "header",
            { className: "cn-header" },
            h(
              "div",
              { className: "cn-brand" },
              h("span", { className: "cn-logo" }, h(LogoMark)),
              h("h1", null, "ClawNote"),
            ),
            h(
              "div",
              { className: "cn-header-actions" },
              h(
                "select",
                { className: "cn-environment", "aria-label": "ClawNote 环境", value: environment, onChange: pickEnvironment },
                h("option", { value: "development" }, "开发环境"),
                h("option", { value: "production" }, "线上环境"),
              ),
              searchView && h(StatusPill, { status: status }),
              searchView && h(
                "button",
                {
                  type: "button",
                  className: "cn-icon-btn",
                  onClick: refresh,
                  title: "刷新连接与结果",
                  "aria-label": "刷新",
                },
                icon("refresh", 15),
              ),
            ),
          ),
          h(
            "div",
            { className: "cn-tabs cn-view-switch", role: "group", "aria-label": "ClawNote 视图" },
            h("button", {
              type: "button",
              className: "cn-tab" + (view === "workspace" ? " is-active" : ""),
              "aria-pressed": view === "workspace",
              onClick: function () { setView("workspace"); },
            }, "工作台"),
            h("button", {
              type: "button",
              className: "cn-tab" + (searchView ? " is-active" : ""),
              "aria-pressed": searchView,
              onClick: function () { setView("search"); },
            }, "快速搜索"),
            h("button", {
              type:"button", className:"cn-tab" + (view === "workflows" ? " is-active" : ""),
              "aria-pressed":view === "workflows", onClick:function () { setView("workflows"); },
            }, "生产工作流"),
          ),
          searchView
            ? renderSearch()
            : view === "workflows" ? h(WorkflowPanel, { key:environment, environment:environment, status:status })
            : h(WorkspaceEntry, {
                environment: environment,
                status: status,
                onRetry: function () {
                  setStatus(null);
                  loadStatus(environment);
                },
              }),
        ),
      );

      function renderSearch() {
        return h(
          React.Fragment,
          null,
          h(
            "form",
            { className: "cn-search", onSubmit: onSubmit },
            h("span", { className: "cn-search-icon" }, icon("search", 17)),
            h("input", {
              ref: inputRef,
              className: "cn-search-input",
              value: query,
              placeholder: "搜索文档、任务、记录或日历…",
              onChange: function (event) {
                setQuery(event.target.value);
              },
              "aria-label": "搜索 ClawNote",
              autoComplete: "off",
              spellCheck: false,
            }),
            query
              ? h(
                  "button",
                  {
                    type: "button",
                    className: "cn-clear",
                    onClick: function () {
                      setQuery("");
                      search("*", filter, environment);
                      if (inputRef.current) inputRef.current.focus();
                    },
                    "aria-label": "清空搜索",
                  },
                  icon("close", 13),
                )
              : null,
            h("kbd", { className: "cn-kbd", title: "按 / 聚焦搜索" }, "/"),
            h(
              "button",
              { type: "submit", className: "cn-search-btn", disabled: searching },
              searching ? h("span", { className: "cn-spinner" }) : null,
              searching ? "搜索中" : "搜索",
            ),
          ),
          h(
            "div",
            { className: "cn-toolbar" },
            h(
              "div",
              { className: "cn-tabs", role: "tablist", "aria-label": "筛选内容类型" },
              FILTERS.map(function (entry) {
                return h(
                  "button",
                  {
                    key: entry.id,
                    type: "button",
                    role: "tab",
                    "aria-selected": filter === entry.id,
                    className: "cn-tab" + (filter === entry.id ? " is-active" : ""),
                    onClick: function () {
                      pickFilter(entry.id);
                    },
                  },
                  entry.label,
                );
              }),
            ),
            h(
              "span",
              { className: "cn-count", "aria-live": "polite" },
              searching ? "搜索中…" : results.length + " 条结果",
            ),
          ),
          statusError
            ? h(
                "div",
                { className: "cn-alert" },
                icon("close", 14),
                h(
                  "span",
                  null,
                  "ClawNote 暂不可达：" + (status.error || "未知错误") + "（" + (status.baseUrl || "未配置地址") + "）",
                ),
              )
            : null,
          error
            ? h(
                "div",
                { className: "cn-alert" },
                icon("close", 14),
                h("span", null, error),
                h(
                  "button",
                  {
                    type: "button",
                    onClick: function () {
                      search(query.trim() || "*", filter, environment);
                    },
                  },
                  "重试",
                ),
              )
            : null,
          detail
            ? h(DetailView, {
                detail: detail,
                copied: copied,
                baseUrl: status && status.baseUrl,
                contentHtml: detail.contentHtml,
                onBack: function () {
                  setDetail(null);
                  scrollTop();
                },
                onCopy: copyId,
              })
            : searching && results.length === 0
              ? h(
                  "div",
                  { className: "cn-results", "aria-label": "正在加载" },
                  Array.from({ length: 6 }).map(function (_, index) {
                    return h("div", { className: "cn-skeleton", key: index, "aria-hidden": true });
                  }),
                )
              : results.length === 0
                ? h(
                    "div",
                    { className: "cn-empty" },
                    h("span", { className: "cn-empty-icon" }, icon("search", 24)),
                    h("strong", null, "没有找到相关内容"),
                    h(
                      "span",
                      null,
                      "换个关键词，或把筛选切回「全部」。" +
                        (query !== "*" ? " 当前搜索：「" + query + "」" : ""),
                    ),
                  )
                : h(
                    "div",
                    { className: "cn-results cn-fade" },
                    results.map(function (item) {
                      return h(ResultCard, {
                        key: (item.type || "item") + ":" + item.id,
                        item: item,
                        onOpen: openResult,
                      });
                    }),
                  ),
          h(
            "footer",
            { className: "cn-footer" },
            h("span", null, "按 ", h("kbd", null, "/"), " 搜索 · ", h("kbd", null, "Esc"), " 返回"),
          ),
        );
      }
    }

    function apply(ctx) {
      injectStyles();
      ctx.slots.inject("main", function () {
        return ctx.slots.register({ name: "main", key: PANEL_ID }, ClawNotePanel);
      });
      ctx.slots.inject("sidebar.panellist", function () {
        return ctx.slots.register(
          {
            name: "sidebar.panellist",
            id: PANEL_ID,
            order: 40,
            label: function () {
              return "ClawNote";
            },
          },
          ClawNoteIcon,
        );
      });
    }

    exports.name = "clawnote-client";
    exports.inject = ["slots"];
    exports.apply = apply;
    return module.exports;
  },
});
