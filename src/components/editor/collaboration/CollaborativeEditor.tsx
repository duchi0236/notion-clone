"use client";

import Collaboration from "@tiptap/extension-collaboration";
import CollaborationCursor from "@tiptap/extension-collaboration-cursor";
import Placeholder from "@tiptap/extension-placeholder";
import StarterKit from "@tiptap/starter-kit";
import { EditorContent, useEditor } from "@tiptap/react";
import { useEffect, useMemo, useRef, useState } from "react";
import * as Y from "yjs";
import { WebsocketProvider } from "y-websocket";
import { COLLAB_WS_URL, getCollabRoomName, randomUserColor } from "./collab-config";

export function CollaborativeEditor({
  documentId,
  content,
  onChange,
  userName = "User",
}: {
  documentId: string;
  content: string;
  onChange: (html: string, text: string) => void;
  userName?: string;
}) {
  const ydoc = useMemo(() => new Y.Doc(), [documentId]);
  const provider = useMemo(
    () => new WebsocketProvider(COLLAB_WS_URL, getCollabRoomName(documentId), ydoc, { connect: false }),
    [documentId, ydoc],
  );
  const [status, setStatus] = useState<"connecting" | "connected" | "unavailable">("connecting");
  const [cursorUser, setCursorUser] = useState({ name: userName, color: randomUserColor() });
  const initialized = useRef(false);
  const collab = status === "connected";

  const editor = useEditor({
    extensions: [
      StarterKit.configure({ ...(collab ? { history: false as const } : {}), heading: { levels: [1, 2, 3] } }),
      Placeholder.configure({
        placeholder: collab ? "多人协同编辑中，输入 '/' 插入内容..." : "输入 '/' 快速插入内容，或直接开始写作...",
      }),
      ...(collab
        ? [
            Collaboration.configure({ document: ydoc }),
            CollaborationCursor.configure({
              provider,
              user: cursorUser,
            }),
          ]
        : []),
    ],
    content: collab ? undefined : content,
    editorProps: {
      attributes: { class: "notion-grade-content min-h-[620px] px-1 py-6 outline-none" },
    },
    onUpdate: ({ editor }) => {
      onChange(editor.getHTML(), editor.getText());
    },
  }, [collab, documentId, cursorUser, ydoc, provider]);

  useEffect(() => {
    let cancelled = false;
    const onStatus = (event: { status: string }) => {
      if (event.status === "connected") setStatus("connected");
    };
    provider.on("status", onStatus);
    (async () => {
      try {
        const res = await fetch(`/api/collab/token?docId=${encodeURIComponent(documentId)}`);
        if (!res.ok) throw new Error(`collab token: ${res.status}`);
        const data = await res.json();
        if (cancelled) return;
        provider.params.token = String(data.token ?? "");
        const name = String(data.user?.name ?? userName);
        const color = String(data.user?.color ?? randomUserColor());
        setCursorUser({ name, color });
        provider.awareness.setLocalStateField("user", { name, color });
        provider.connect();
        setStatus("connected");
      } catch {
        if (!cancelled) setStatus("unavailable");
      }
    })();
    return () => {
      cancelled = true;
      provider.off("status", onStatus);
      provider.destroy();
      ydoc.destroy();
    };
  }, [provider, ydoc, documentId, userName]);

  useEffect(() => {
    if (!editor || initialized.current) return;
    const timeout = setTimeout(() => {
      if (editor.isEmpty && content) {
        editor.commands.setContent(content, false);
      }
      initialized.current = true;
    }, 600);
    return () => clearTimeout(timeout);
  }, [editor, content, collab]);

  if (!editor) return null;

  return (
    <div className="notion-grade-editor quiet-workspace relative">
      <div
        className={`mb-3 flex items-center justify-between rounded-2xl border px-4 py-2 text-sm ${
          status === "unavailable"
            ? "border-amber-200 bg-amber-50 text-amber-800"
            : "border-blue-100 bg-blue-50 text-blue-700"
        }`}
      >
        <span>
          {status === "connected" && "多人协同模式 · 已连接"}
          {status === "connecting" && "多人协同模式 · 正在获取票据"}
          {status === "unavailable" && "实时协作暂不可用（缺少服务配置或票据），已改为本地编辑。"}
        </span>
        {status === "connected" && (
          <span className="text-xs text-blue-500">Room: {getCollabRoomName(documentId)}</span>
        )}
      </div>
      <EditorContent editor={editor} />
    </div>
  );
}
