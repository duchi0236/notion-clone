"use client";


import {UIInput,UIButton} from '@/components/clawnote/ui/controls';
import {CommandRows} from '@/components/clawnote/ui/CommandRows';
import {Dialog} from "@astryxdesign/core/Dialog";
import {List as AstryxList,ListItem} from "@astryxdesign/core/List";
import {HStack,VStack} from "@astryxdesign/core/Stack";
import {Heading,Text} from "@astryxdesign/core/Text";
import {Button as AstryxButton} from "@astryxdesign/core/Button";
import { BubbleMenu, EditorContent, useEditor, ReactNodeViewRenderer } from "@tiptap/react";
import { createPortal } from "react-dom";
import { AssetPicker, ExistingAssetChooser } from "@/components/clawnote/assets/AssetLibrary";
import { useModalA11y } from "@/hooks/useModalA11y";
import type { Editor } from "@tiptap/core";
import StarterKit from "@tiptap/starter-kit";
import { NodeSelection } from "@tiptap/pm/state";
import { DOMSerializer, type Node as PMNode } from "@tiptap/pm/model";
import Placeholder from "@tiptap/extension-placeholder";
import Link from "@tiptap/extension-link";
import { handleEditorLinkClick } from "./link-navigation";
import { AssetGallery } from "./extensions/AssetGallery";
import { DatabaseGallery } from "./extensions/DatabaseGallery";
import { DatabaseGalleryPicker } from "@/components/database/DatabaseGalleryPicker";
import { ResizableImage } from "./extensions/ResizableImage";
import TaskList from "@tiptap/extension-task-list";
import TaskItem from "@tiptap/extension-task-item";
import Table from "@tiptap/extension-table";
import TableRow from "@tiptap/extension-table-row";
import TableCell from "@tiptap/extension-table-cell";
import TableHeader from "@tiptap/extension-table-header";
import Underline from "@tiptap/extension-underline";
import Highlight from "@tiptap/extension-highlight";
import TextAlign from "@tiptap/extension-text-align";
import CodeBlockLowlight from "@tiptap/extension-code-block-lowlight";
import Collaboration from "@tiptap/extension-collaboration";
import CollaborationCursor from "@tiptap/extension-collaboration-cursor";
import * as Y from "yjs";
import { WebsocketProvider } from "y-websocket";
import { common, createLowlight } from "lowlight";
import { Callout } from "./extensions/Callout";
import { Toggle } from "./extensions/Toggle";
import { TableOfContents } from "./extensions/TableOfContents";
import { DrawioBlock, MINDMAP_TEMPLATE } from "./extensions/DrawioBlock";
import { EditorShortcuts } from "./extensions/EditorShortcuts";
import { HtmlBlock } from "./extensions/HtmlBlock";
import { SvgBlock } from "./extensions/SvgBlock";
import { MediaBlock } from "./extensions/MediaBlock";
import { MathBlock, InlineMath, Footnote, FootnoteReference, Columns, Column, Subpage, CodeBlockView } from "./extensions/DocumentElements";
import { BlockAnchor, Bookmark, Embed, SyncedBlock, TextColor } from "./extensions/NotionBlocks";
import { useEffect, useMemo, useRef, useState } from "react";

const cellColor = {
  backgroundColor: {
    default: null,
    parseHTML: (element: HTMLElement) => element.style.backgroundColor || null,
    renderHTML: (attributes: { backgroundColor?: string | null }) => attributes.backgroundColor ? { style: `background-color: ${attributes.backgroundColor}` } : {},
  },
};
const ColoredTableCell = TableCell.extend({ addAttributes() { return { ...this.parent?.(), ...cellColor }; } });
const ColoredTableHeader = TableHeader.extend({ addAttributes() { return { ...this.parent?.(), ...cellColor }; } });
const lowlight = createLowlight(common);
const PreviewCodeBlock = CodeBlockLowlight.extend({
  addNodeView() { return ReactNodeViewRenderer(CodeBlockView); },
  addCommands() { return { ...this.parent?.(), setMermaid: (source = "graph TD; A[开始] --> B[完成]") => ({ commands }) => commands.insertContent({ type: this.name, attrs: { language: "mermaid" }, content: [{ type: "text", text: source }] }) }; },
});

// Real-time collaboration is opt-in: set NEXT_PUBLIC_COLLAB=1 and run the
// collab server (npm run collab) to enable multi-user editing. The provider is
// created disconnected; we connect only after fetching an auth ticket from
// /api/collab/token (which also carries the real user identity for cursors).
const COLLAB_ENABLED = process.env.NEXT_PUBLIC_COLLAB === "1";
const COLLAB_WS_URL = process.env.NEXT_PUBLIC_COLLAB_WS || "ws://localhost:1234";
const CURSOR_COLORS = ["#ef4444", "#f59e0b", "#10b981", "#3b82f6", "#8b5cf6", "#ec4899"];

function colorFor(seed: string) {
  let hash = 0;
  for (let i = 0; i < seed.length; i += 1) hash = (hash * 31 + seed.charCodeAt(i)) >>> 0;
  return CURSOR_COLORS[hash % CURSOR_COLORS.length];
}
import {
  AlignCenter,
  AlignLeft,
  AlignRight,
  Bold,
  Brain,
  Check,
  CheckSquare,
  ChevronDown,
  Code,
  Code2,
  Columns3,
  Copy,
  CornerDownRight,
  Film,
  GripVertical,
  Heading1,
  Heading2,
  Heading3,
  Highlighter,
  ImageIcon,
  LayoutGrid,
  Images,
  Info,
  Italic,
  Keyboard,
  Link2,
  Loader2,
  MessageSquare,
  Search,
  List,
  ListOrdered,
  ListTree,
  Maximize2,
  Minimize2,
  Minus,
  MoveDown,
  MoveUp,
  Paperclip,
  Plus,
  Quote,
  Rows3,
  Shapes,
  Strikethrough,
  TableIcon,
  Trash2,
  Type,
  Underline as UnderlineIcon,
  Workflow,
  X,
} from "lucide-react";
import { cn } from "@/lib/utils";
import { looksLikeMarkdown, markdownToHtml } from "@/lib/markdown";

type UploadedFile = {
  name: string;
  url: string;
  type: string;
};

type CommandGroup = "基础" | "结构" | "媒体";

type SlashRange = { from: number; to: number };

type CommandItem = {
  label: string;
  hint: string;
  group: CommandGroup;
  icon: React.ReactNode;
  keywords: string[];
  action: (slashRange?: SlashRange) => void;
  replaceSlash?: boolean;
};

const TEXT_COLORS = ["#272b30", "#b42318", "#88531b", "#346b55", "#2269b9", "#6941c6"];
const BACKGROUND_COLORS = ["#fef3f2", "#fbf0df", "#eaf3ef", "#eaf1fa", "#f4ebff", "#f2f2f2"];

function getSlashQuery(editor: Editor | null) {
  if (!editor) return null;
  const { from } = editor.state.selection;
  const text = editor.state.doc.textBetween(Math.max(0, from - 40), from, "\n", "\n");
  const match = text.match(/(?:^|\s)\/([^\s/]*)$/);
  return match ? match[1] : null;
}

function getMentionQuery(editor: Editor | null) {
  if (!editor) return null;
  const { from } = editor.state.selection;
  const text = editor.state.doc.textBetween(Math.max(0, from - 40), from, "\n", "\n");
  const match = text.match(/(?:^|\s)@([^\s@]*)$/);
  return match ? match[1] : null;
}

export function ClawTipTapEditor({
  content,
  onChange,
  onTextChange,
  onJsonChange,
  docId,
  workspaceId,
  onOpenGalleryPage,
  pages = [],
  readOnly = false,
  onCommented,
}: {
  content: string;
  onChange: (html: string) => void;
  onTextChange?: (text: string) => void;
  onJsonChange?: (json: unknown) => void;
  docId?: string;
  workspaceId?: string;
  onOpenGalleryPage?: (id: string) => void | Promise<void>;
  pages?: { id: string; title: string }[];
  readOnly?: boolean;
  onCommented?: () => void;
}) {
  const galleryOpenHandler = useRef(onOpenGalleryPage);
  galleryOpenHandler.current = onOpenGalleryPage;
  const collab = COLLAB_ENABLED && !!docId;
  const [collabError, setCollabError] = useState("");
  // One Y.Doc + websocket provider per document (the editor remounts per doc).
  // Created disconnected; the auth effect below fetches a ticket and connects.
  const yState = useMemo(() => {
    if (!collab) return null;
    const ydoc = new Y.Doc();
    const provider = new WebsocketProvider(COLLAB_WS_URL, `clawnote-${docId}`, ydoc, {
      connect: false,
    });
    return { ydoc, provider, user: { name: "…", color: CURSOR_COLORS[0] } };
  }, [collab, docId]);

  // Fetch a collab ticket, apply the real user identity to awareness, connect.
  useEffect(() => {
    if (!collab || !yState || !docId) return;
    let cancelled = false;
    (async () => {
      try {
        const res = await fetch(`/api/collab/token?docId=${encodeURIComponent(docId)}`);
        if (!res.ok) throw new Error(`collab token: ${res.status}`);
        const data = await res.json();
        if (cancelled) return;
        if (typeof data.token !== "string" || !data.token.includes(".")) throw new Error("Missing collaboration ticket");
        yState.provider.params.token = data.token;
        const name = String(data.user?.name ?? "访客");
        yState.provider.awareness.setLocalStateField("user", {
          name,
          color: String(data.user?.color ?? colorFor(name)),
        });
        yState.provider.connect();
      } catch {
        // A rejected/missing ticket must never fall back to an unauthenticated
        // room. Keep the saved document visible, with editing explicitly paused.
        if (!cancelled) setCollabError("多人协作未连接，当前为已保存内容的只读副本；请核对协作服务后重新打开。");
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [collab, yState, docId]);
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const rootRef = useRef<HTMLDivElement | null>(null);
  const editorRef = useRef<Editor | null>(null);
  const actionsRef = useRef<CommandItem[]>([]);
  const selectedIndexRef = useRef(0);
  const showMenuRef = useRef(false);
  const activeBlockRef = useRef<HTMLElement | null>(null);
  const slashHighlightRef = useRef<HTMLLIElement | null>(null);
  const blockMenuRef = useRef<HTMLDivElement | null>(null);
  const draggedBlockRef = useRef<HTMLElement | null>(null);
  const [uploading, setUploading] = useState(false);
  const [uploadError, setUploadError] = useState<string | null>(null);
  const [copiedSelection, setCopiedSelection] = useState(false);
  const [dropIndicatorTop, setDropIndicatorTop] = useState<number | null>(null);
  const [showMenu, setShowMenu] = useState(false);
  const [slashQuery, setSlashQuery] = useState("");
  const [selectedIndex, setSelectedIndex] = useState(0);
  const [railTop, setRailTop] = useState(12);
  const [menuPos, setMenuPos] = useState<{ top: number; left: number; above: boolean }>({ top: 36, left: 0, above: false });
  const [blockMenu, setBlockMenu] = useState(false);
  const [imageDialogOpen, setImageDialogOpen] = useState(false);
  const [fileDialogOpen, setFileDialogOpen] = useState(false);
  const [galleryInsertion, setGalleryInsertion] = useState<{ range: SlashRange; document: PMNode } | null>(null);
  const [linkDialogOpen, setLinkDialogOpen] = useState(false);
  const [shortcutsOpen, setShortcutsOpen] = useState(false);
  const [subpageDialogOpen, setSubpageDialogOpen] = useState(false);
  const [subpageTitle, setSubpageTitle] = useState("新子页面");
  const [creatingSubpage, setCreatingSubpage] = useState(false);
  const [findOpen, setFindOpen] = useState(false);
  const [findQuery, setFindQuery] = useState("");
  const [replaceQuery, setReplaceQuery] = useState("");
  const [findStatus, setFindStatus] = useState("");
  const [mentionQuery, setMentionQuery] = useState<string | null>(null);
  const [mentionIndex, setMentionIndex] = useState(0);
  const [commentOpen, setCommentOpen] = useState(false);
  const [commentText, setCommentText] = useState("");
  const [moveOpen, setMoveOpen] = useState(false);
  const [moveError, setMoveError] = useState("");
  const [moving, setMoving] = useState(false);
  const mentionRef = useRef(false);
  const mentionKeyRef = useRef<(key: string) => void>(() => {});

  function findBlockElement(target: EventTarget | Node | null) {
    if (!target || !(target instanceof Node)) return null;
    const root = rootRef.current;
    if (!root) return null;
    const element = target.nodeType === Node.TEXT_NODE ? target.parentElement : target;
    if (!(element instanceof HTMLElement)) return null;

    const table = element.closest(".tableWrapper");
    if (table instanceof HTMLElement && root.contains(table)) return table;

    const listItem = element.closest("li");
    if (listItem instanceof HTMLElement && root.contains(listItem)) return listItem;

    const block = element.closest("p, h1, h2, h3, blockquote, pre, hr");
    return block instanceof HTMLElement && root.contains(block) ? block : null;
  }

  function findBlockAtPoint(x: number, y: number) {
    const root = rootRef.current;
    if (!root) return null;
    const ownerDocument = root.ownerDocument;
    const elements = ownerDocument.elementsFromPoint(x, y);
    for (const element of elements) {
      const block = findBlockElement(element);
      if (block) return block;
    }

    const documentWithCaret = ownerDocument as Document & {
      caretRangeFromPoint?: (x: number, y: number) => Range | null;
      caretPositionFromPoint?: (x: number, y: number) => { offsetNode: Node } | null;
    };
    const caretNode =
      documentWithCaret.caretRangeFromPoint?.(x, y)?.startContainer ??
      documentWithCaret.caretPositionFromPoint?.(x, y)?.offsetNode ??
      null;
    return findBlockElement(caretNode);
  }

  function syncRailToBlock(block: HTMLElement | null) {
    const root = rootRef.current;
    if (!root || !block) return;
    activeBlockRef.current = block;
    const rootRect = root.getBoundingClientRect();
    const blockRect = block.getBoundingClientRect();
    const style = window.getComputedStyle(block);
    const parsedLineHeight = Number.parseFloat(style.lineHeight);
    const lineHeight = Number.isFinite(parsedLineHeight) ? parsedLineHeight : Math.min(blockRect.height, 32);
    const firstLineHeight = block.matches(".tableWrapper") ? 32 : Math.min(blockRect.height || lineHeight, lineHeight);
    const lineCenter = blockRect.top + firstLineHeight / 2;
    const nextTop = Math.max(0, lineCenter - rootRect.top - 15);
    setRailTop(Math.round(nextTop * 2) / 2);
  }

  function syncRailToSelection() {
    const currentEditor = editorRef.current;
    if (!currentEditor) return;
    const { from } = currentEditor.state.selection;
    const domAtPos = currentEditor.view.domAtPos(from);
    syncRailToBlock(findBlockElement(domAtPos.node));
  }

  function closeSlashMenu() {
    showMenuRef.current = false;
    setShowMenu(false);
    setSlashQuery("");
    selectedIndexRef.current = 0;
    setSelectedIndex(0);
  }

  function syncMenuToCaret() {
    const ed = editorRef.current;
    const root = rootRef.current;
    if (!ed || !root) return;
    try {
      const { from } = ed.state.selection;
      const caret = ed.view.coordsAtPos(from);
      const rootRect = root.getBoundingClientRect();
      const spaceBelow = window.innerHeight - caret.bottom;
      const above = spaceBelow < 280 && caret.top > spaceBelow;
      setMenuPos({
        top: Math.round((above ? caret.top - 8 : caret.bottom + 8) - rootRect.top),
        left: Math.max(0, Math.round(caret.left - rootRect.left)),
        above,
      });
    } catch {
      /* keep previous position */
    }
  }

  function openSlashMenu() {
    showMenuRef.current = true;
    syncMenuToCaret();
    setShowMenu(true);
    setSlashQuery("");
    selectedIndexRef.current = 0;
    setSelectedIndex(0);
  }

  function refreshSlashQuery() {
    const query = getSlashQuery(editorRef.current);
    if (query === null) {
      closeSlashMenu();
      return;
    }
    setSlashQuery(query);
    selectedIndexRef.current = 0;
    setSelectedIndex(0);
  }

  const editor = useEditor({
    immediatelyRender: false,
    extensions: [
      StarterKit.configure({
        codeBlock: false,
        dropcursor: { color: "#2563eb", width: 2 },
        ...(collab ? { history: false } : {}),
      }),
      Placeholder.configure({
        placeholder: ({ node }) => {
          if (node.type.name === "heading") return "标题";
          return "输入 '/' 快速插入块，或直接开始写作...";
        },
      }),
      Underline,
      Highlight.configure({ multicolor: true }),
      TextColor,
      BlockAnchor,
      TextAlign.configure({ types: ["heading", "paragraph"] }),
      PreviewCodeBlock.configure({ lowlight }),
      Link.configure({ openOnClick: false, HTMLAttributes: { target: "_blank", rel: "noopener noreferrer nofollow", title: "点击打开链接；按住 Option 点击编辑，拖选可选择文字" } }),
      ResizableImage,
      AssetGallery.configure({ workspaceId }),
      DatabaseGallery.configure({ workspaceId, openPage: onOpenGalleryPage ? id => galleryOpenHandler.current?.(id) : undefined }),
      TaskList,
      TaskItem.configure({ nested: true }),
      Table.configure({ resizable: true, handleWidth: 8, cellMinWidth: 64, allowTableNodeSelection: true }),
      TableRow,
      ColoredTableCell,
      ColoredTableHeader,
      Callout,
      Toggle,
      TableOfContents,
      DrawioBlock,
      HtmlBlock,
      SvgBlock,
      MediaBlock,
      MathBlock, InlineMath, Footnote, FootnoteReference, Columns, Column, Subpage,
      SyncedBlock, Bookmark, Embed,
      EditorShortcuts,
      ...(collab && yState
        ? [
            Collaboration.configure({ document: yState.ydoc }),
            CollaborationCursor.configure({ provider: yState.provider, user: yState.user }),
          ]
        : []),
    ],
    content: collab ? undefined : content,
    onUpdate: ({ editor }) => {
      if (collabReadyRef.current) {
        onChange(editor.getHTML());
        onTextChange?.(editor.getText());
        onJsonChange?.(editor.getJSON());
      }
      // Input transactions include IME composition and paste, not only keydown.
      if (showMenuRef.current) refreshSlashQuery();
      const nextMention = getMentionQuery(editor);
      mentionRef.current = nextMention !== null;
      if (nextMention !== null) syncMenuToCaret();
      setMentionQuery(nextMention);
    },
    onSelectionUpdate: () => {
      window.setTimeout(syncRailToSelection, 0);
    },
    onFocus: () => {
      window.setTimeout(syncRailToSelection, 0);
    },
    editorProps: {
      handleClick: (view, _position, event) => handleEditorLinkClick(event, view.dom),
      attributes: {
        class: "clawnote-editor min-h-[360px] bg-transparent px-0 py-1 text-[16.5px] leading-8 outline-none",
      },
      handleKeyDown: (_view, event) => {
        if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === "f") {
          event.preventDefault();
          setFindOpen(true);
          return true;
        }
        if (mentionRef.current && !showMenuRef.current) {
          if (event.key === "Escape") {
            event.preventDefault();
            mentionRef.current = false;
            setMentionQuery(null);
            return true;
          }
          if (event.key === "ArrowDown" || event.key === "ArrowUp" || event.key === "Enter" || event.key === "Tab") {
            event.preventDefault();
            mentionKeyRef.current(event.key);
            return true;
          }
        }
        if (showMenuRef.current) {
          if (event.key === "Escape") {
            event.preventDefault();
            closeSlashMenu();
            return true;
          }
          if (event.key === "ArrowDown") {
            event.preventDefault();
            const next = Math.min(selectedIndexRef.current + 1, Math.max(0, actionsRef.current.length - 1));
            selectedIndexRef.current = next;
            setSelectedIndex(next);
            return true;
          }
          if (event.key === "ArrowUp") {
            event.preventDefault();
            const next = Math.max(selectedIndexRef.current - 1, 0);
            selectedIndexRef.current = next;
            setSelectedIndex(next);
            return true;
          }
          if (event.key === "Enter" || event.key === "Tab") {
            const item = actionsRef.current[selectedIndexRef.current];
            if (item) {
              event.preventDefault();
              run(item);
              return true;
            }
          }
          window.setTimeout(refreshSlashQuery, 0);
        }
        if (event.key === "/") window.setTimeout(openSlashMenu, 0);
        return false;
      },
      handlePaste: (_view, event) => {
        const text = event.clipboardData?.getData("text/plain") || "";
        const html = event.clipboardData?.getData("text/html");
        if (html || editorRef.current?.isActive("codeBlock") || !looksLikeMarkdown(text)) return false;
        event.preventDefault();
        return editorRef.current?.commands.insertContent(markdownToHtml(text)) || false;
      },
      handleDrop: (_view, event) => {
        const file = event.dataTransfer?.files?.[0];
        if (!file) return false;
        if (event.target instanceof Element && event.target.closest(".cn-asset-library")) return true;
        event.preventDefault();
        void uploadFile(file);
        return true;
      },
    },
  });

  useEffect(() => {
    editorRef.current = editor;
  }, [editor]);

  useEffect(() => {
    if (!editor || !collabError) return;
    collabReadyRef.current = true;
    editor.commands.setContent(content, false);
  }, [editor, collabError, content]);

  useEffect(() => {
    if (!editor) return;
    editor.setEditable(!readOnly && !collabError);
  }, [editor, readOnly, collabError]);

  useEffect(() => {
    const id = window.location.hash.replace(/^#b-/, "");
    if (!id || !editor) return;
    const target = editor.view.dom.querySelector(`[data-block-id="${CSS.escape(id)}"]`);
    target?.scrollIntoView({ block: "center" });
  }, [editor]);

  useEffect(() => {
    function openFind() { setFindOpen(true); }
    window.addEventListener("clawnote:find", openFind);
    return () => window.removeEventListener("clawnote:find", openFind);
  }, []);

  useEffect(() => {
    if (!editor) return;
    const timer = window.setTimeout(syncRailToSelection, 0);
    return () => window.clearTimeout(timer);
  }, [editor, content]);

  useEffect(() => {
    const root = rootRef.current;
    if (!editor || !root) return;
    const syncFromPointer = (event: MouseEvent | PointerEvent) => {
      syncRailToBlock(findBlockAtPoint(event.clientX, event.clientY) ?? findBlockElement(event.target));
    };
    root.addEventListener("pointermove", syncFromPointer);
    root.addEventListener("mousemove", syncFromPointer);
    return () => {
      root.removeEventListener("pointermove", syncFromPointer);
      root.removeEventListener("mousemove", syncFromPointer);
    };
  }, [editor]);

  // Block drag: render a drop indicator line at the targeted block while a
  // grip-initiated drag is in flight, and clear the dragged-block styling on end.
  useEffect(() => {
    const root = rootRef.current;
    if (!editor || !root) return;
    const clearDrag = () => {
      draggedBlockRef.current?.classList.remove("opacity-50");
      draggedBlockRef.current = null;
      setDropIndicatorTop(null);
      root.removeAttribute("data-dragging");
    };
    const onDragOver = (event: DragEvent) => {
      if (!draggedBlockRef.current) return;
      const block = findBlockAtPoint(event.clientX, event.clientY);
      if (!block) {
        setDropIndicatorTop(null);
        return;
      }
      const rootRect = root.getBoundingClientRect();
      const blockRect = block.getBoundingClientRect();
      const below = event.clientY > blockRect.top + blockRect.height / 2;
      const edge = (below ? blockRect.bottom : blockRect.top) - rootRect.top;
      setDropIndicatorTop(Math.round(edge));
    };
    root.addEventListener("dragover", onDragOver);
    root.addEventListener("drop", clearDrag);
    root.addEventListener("dragend", clearDrag);
    return () => {
      root.removeEventListener("dragover", onDragOver);
      root.removeEventListener("drop", clearDrag);
      root.removeEventListener("dragend", clearDrag);
    };
  }, [editor]);

  const contentRef = useRef(content);
  contentRef.current = content;
  // Suppress pre-sync ProseMirror initialization updates in collab mode so
  // initial "<p></p>" transactions never overwrite stored HTML before seed().
  const collabReadyRef = useRef(!collab);

  useEffect(() => {
    if (!editor || collab) return; // in collab mode the Y.Doc is the source of truth
    if (content !== editor.getHTML()) editor.commands.setContent(content, false);
  }, [content, editor, collab]);

  // Collaboration: seed the shared doc from stored HTML once (first client only),
  // and tear the provider down on unmount. Keep `content` out of deps so async body
  // loads never destroy the active Y.Doc/WebsocketProvider.
  useEffect(() => {
    if (!editor || !collab || !yState) {
      if (!collab) collabReadyRef.current = true;
      return;
    }
    collabReadyRef.current = false;
    const { provider, ydoc } = yState;
    const seed = (isSynced?: unknown) => {
      if (isSynced === false) return;
      const fragment = ydoc.getXmlFragment("default");
      // Seed only when the shared doc is empty AND we are the only connected
      // peer — prevents two first-openers from double-seeding the content.
      const peers = provider.awareness.getStates().size;
      const latestHtml = contentRef.current;
      if (fragment.length === 0 && peers <= 1 && latestHtml) {
        editor.commands.setContent(latestHtml, false);
      }
      collabReadyRef.current = true;
    };
    if (provider.synced) {
      seed(true);
    }
    provider.on("sync", seed);
    return () => {
      provider.off("sync", seed);
      provider.destroy();
      ydoc.destroy();
    };
  }, [editor, collab, yState]);

  useEffect(() => {
    function handlePointerDown(event: MouseEvent) {
      if (!rootRef.current?.contains(event.target as Node)) closeSlashMenu();
    }
    document.addEventListener("mousedown", handlePointerDown);
    return () => document.removeEventListener("mousedown", handlePointerDown);
  }, []);

  // Block handle menu: focus first item on open, close on Escape.
  useEffect(() => {
    if (!blockMenu) return;
    const focusTimer = window.setTimeout(() => {
      blockMenuRef.current?.querySelector<HTMLButtonElement>("button")?.focus();
    }, 0);
    function onKey(event: KeyboardEvent) {
      if (event.key === "Escape") {
        event.preventDefault();
        setBlockMenu(false);
      }
    }
    window.addEventListener("keydown", onKey);
    return () => {
      window.clearTimeout(focusTimer);
      window.removeEventListener("keydown", onKey);
    };
  }, [blockMenu]);

  async function uploadFile(file: File) {
    if (!editor) return;
    setUploading(true);
    setUploadError(null);
    try {
      const form = new FormData();
      form.append("file", file);
      const res = await fetch("/api/files", { method: "POST", body: form }).catch(() => null);
      const data = res ? await res.json().catch(() => ({})) : {};
      if (!res || !res.ok || !data.file) {
        setUploadError(`「${file.name}」上传失败，请重试`);
        return;
      }
      insertFiles([data.file as UploadedFile]);
    } finally {
      setUploading(false);
      if (fileInputRef.current) fileInputRef.current.value = "";
    }
  }

  // 上传并返回图片 URL（供图片弹窗使用），不直接插入
  async function uploadImageForDialog(file: File): Promise<string | null> {
    const form = new FormData();
    form.append("file", file);
    const res = await fetch("/api/files", { method: "POST", body: form }).catch(() => null);
    const data = await res?.json().catch(() => ({}));
    return data?.file?.url ?? null;
  }

  function insertFiles(files: UploadedFile[]) {
    if (!editor || editor.isDestroyed || !editor.isEditable || !files.length) return;
    const blocks = files.map(file => file.type?.startsWith("image/") ? {
      type: "image",
      attrs: { src: file.url, alt: file.name },
    } : {
      type: "paragraph",
      content: [{ type: "text", text: `附件：${file.name}`, marks: [{ type: "link", attrs: { href: file.url } }] }],
    });
    editor.chain().focus().insertContent(blocks).run();
  }

  async function createSubpage() {
    if (creatingSubpage) return;
    if (!editor || !docId || docId.startsWith("draft")) { setUploadError("请先保存当前文档，再创建子页面。"); return; }
    const title = subpageTitle.trim();
    if (!title) return;
    setCreatingSubpage(true);
    try {
      const response = await fetch("/api/documents", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ title, parentId: docId, contentHtml: "<p></p>" }) });
      const data = await response.json();
      if (!response.ok || !data.document?.id) throw new Error(data.error || "子页面创建失败");
      editor.chain().focus().setSubpage({ id: data.document.id, title: data.document.title }).run();
      setSubpageDialogOpen(false);
    } catch (error) { setUploadError(error instanceof Error ? error.message : "子页面创建失败"); }
    finally { setCreatingSubpage(false); }
  }

  function run(item: CommandItem) {
    if (!editor) return;
    const { from } = editor.state.selection;
    const query = getSlashQuery(editor);
    const range = query === null ? undefined : { from: from - query.length - 1, to: from };
    if (range && !item.replaceSlash) editor.chain().focus().deleteRange(range).run();
    closeSlashMenu();
    item.action(item.replaceSlash ? range : undefined);
  }

  // ---- Block handle operations (target the top-level block under the rail) ----
  function topBlockPos(): number | null {
    const ed = editorRef.current;
    const el = activeBlockRef.current;
    if (!ed || !el) return null;
    try {
      const pos = ed.view.posAtDOM(el, 0);
      return ed.state.doc.resolve(pos).before(1);
    } catch {
      return null;
    }
  }
  function activeNode(): { pos: number; node: PMNode } | null {
    const ed = editorRef.current;
    const pos = topBlockPos();
    if (!ed || pos == null) return null;
    const node = ed.state.doc.nodeAt(pos);
    return node ? { pos, node } : null;
  }
  function blockMove(dir: 1 | -1) {
    const ed = editorRef.current;
    const info = activeNode();
    if (!ed || !info) return;
    const { state, view } = ed;
    const { pos, node } = info;
    let tr = state.tr;
    if (dir === 1) {
      const after = pos + node.nodeSize;
      const next = state.doc.nodeAt(after);
      if (!next) return;
      tr = tr.delete(pos, after).insert(pos + next.nodeSize, node);
    } else {
      const $pos = state.doc.resolve(pos);
      const index = $pos.index(0);
      if (index === 0) return;
      const before = $pos.posAtIndex(index - 1, 0);
      tr = tr.delete(pos, pos + node.nodeSize).insert(before, node);
    }
    view.dispatch(tr.scrollIntoView());
    setBlockMenu(false);
  }
  function blockDuplicate() {
    const ed = editorRef.current;
    const info = activeNode();
    if (!ed || !info) return;
    ed.view.dispatch(ed.state.tr.insert(info.pos + info.node.nodeSize, info.node).scrollIntoView());
    setBlockMenu(false);
  }
  function blockDelete() {
    const ed = editorRef.current;
    const info = activeNode();
    if (!ed || !info) return;
    ed.view.dispatch(ed.state.tr.delete(info.pos, info.pos + info.node.nodeSize));
    setBlockMenu(false);
  }
  function blockInsertBelow() {
    const ed = editorRef.current;
    const info = activeNode();
    if (!ed || !info) return;
    const after = info.pos + info.node.nodeSize;
    ed.chain().insertContentAt(after, { type: "paragraph" }).focus(after + 1).run();
    setBlockMenu(false);
    openSlashMenu();
  }
  function blockTurnInto(kind: string) {
    const ed = editorRef.current;
    const info = activeNode();
    if (!ed || !info) return;
    const c = ed.chain().focus().setTextSelection(info.pos + 1);
    if (kind === "paragraph") c.setParagraph().run();
    else if (kind === "h1") c.setNode("heading", { level: 1 }).run();
    else if (kind === "h2") c.setNode("heading", { level: 2 }).run();
    else if (kind === "h3") c.setNode("heading", { level: 3 }).run();
    else if (kind === "bullet") c.toggleBulletList().run();
    else if (kind === "ordered") c.toggleOrderedList().run();
    else if (kind === "todo") c.toggleTaskList().run();
    else if (kind === "quote") c.toggleBlockquote().run();
    else if (kind === "code") c.toggleCodeBlock().run();
    else if (kind === "callout") c.setCallout().run();
    setBlockMenu(false);
  }
  function insertAfterActive(content: Record<string, unknown>) {
    const ed = editorRef.current;
    const info = activeNode();
    if (!ed || !info) return;
    ed.chain().focus().insertContentAt(info.pos + info.node.nodeSize, content).run();
    setBlockMenu(false);
  }
  function prepareInsert() {
    const ed = editorRef.current;
    const info = activeNode();
    if (!ed || !info) return false;
    const after = info.pos + info.node.nodeSize;
    ed.chain().insertContentAt(after, { type: "paragraph" }).focus(after + 1).run();
    setBlockMenu(false);
    return true;
  }
  function copyBlockLink() {
    const ed = editorRef.current;
    const info = activeNode();
    if (!ed || !info) return;
    let id = info.node.attrs.blockId as string | null;
    if (!id && info.node.type.spec.attrs?.blockId) {
      id = crypto.randomUUID();
      ed.view.dispatch(ed.state.tr.setNodeMarkup(info.pos, undefined, { ...info.node.attrs, blockId: id }));
    }
    const url = id
      ? `${window.location.origin}${window.location.pathname}${window.location.search}#b-${id}`
      : `${window.location.origin}${window.location.pathname}${window.location.search}`;
    void navigator.clipboard.writeText(url);
    setBlockMenu(false);
  }
  function blockHtml() {
    const ed = editorRef.current;
    const info = activeNode();
    if (!ed || !info) return "";
    const holder = document.createElement("div");
    holder.appendChild(DOMSerializer.fromSchema(ed.schema).serializeNode(info.node));
    return holder.innerHTML;
  }
  async function moveBlockTo(pageId: string) {
    const ed = editorRef.current;
    const info = activeNode();
    const html = blockHtml();
    if (!ed || !info || !html || pageId === docId) return;
    setMoving(true);
    setMoveError("");
    try {
      const loaded = await fetch(`/api/documents/${encodeURIComponent(pageId)}?view=editor`).then(response => response.ok ? response.json() : null);
      const target = loaded?.document;
      if (!target || typeof target.contentHtml !== "string") {
        setMoveError("目标页面正文还没有载入");
        return;
      }
      const saved = await fetch(`/api/documents/${encodeURIComponent(pageId)}`, {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          title: target.title,
          icon: target.icon,
          coverImage: target.coverImage,
          parentId: target.parentId,
          contentHtml: `${target.contentHtml}${html}`,
          contentText: target.contentText,
          summary: target.summary,
          tags: target.tags,
          reason: "move-block",
          expectedUpdatedAt: target.updatedAt,
        }),
      });
      if (!saved.ok) {
        setMoveError("移动失败，目标页面可能刚刚被改过");
        return;
      }
      ed.view.dispatch(ed.state.tr.delete(info.pos, info.pos + info.node.nodeSize));
      setMoveOpen(false);
    } catch {
      setMoveError("移动失败");
    } finally {
      setMoving(false);
    }
  }
  function findRanges(query: string) {
    const ed = editorRef.current;
    const ranges: { from: number; to: number }[] = [];
    if (!ed || !query) return ranges;
    const needle = query.toLowerCase();
    ed.state.doc.descendants((node, pos) => {
      if (!node.isText || !node.text) return;
      const text = node.text.toLowerCase();
      let start = 0;
      while (start < text.length) {
        const index = text.indexOf(needle, start);
        if (index < 0) break;
        ranges.push({ from: pos + index, to: pos + index + query.length });
        start = index + query.length;
      }
    });
    return ranges;
  }
  function findNext() {
    const ed = editorRef.current;
    if (!ed) return;
    const ranges = findRanges(findQuery);
    const cursor = ed.state.selection.to;
    const next = ranges.find(range => range.from >= cursor) ?? ranges[0];
    if (!next) {
      setFindStatus("没有匹配");
      return;
    }
    ed.chain().focus().setTextSelection(next).scrollIntoView().run();
    setFindStatus(`${ranges.indexOf(next) + 1} / ${ranges.length}`);
  }
  function replaceCurrent() {
    const ed = editorRef.current;
    if (!ed || !findQuery) return;
    const selected = ed.state.doc.textBetween(ed.state.selection.from, ed.state.selection.to, "");
    if (selected.toLowerCase() === findQuery.toLowerCase()) {
      ed.chain().focus().insertContent(replaceQuery).run();
    }
    findNext();
  }
  function mentionItems() {
    const query = (mentionQuery ?? "").trim().toLowerCase();
    const today = new Date();
    const dateLabel = `${today.getFullYear()}年${today.getMonth() + 1}月${today.getDate()}日`;
    const dates = [{ kind: "date" as const, title: dateLabel }, { kind: "date" as const, title: "今天" }];
    const pageItems = pages
      .filter(page => page.id !== docId && (!query || page.title.toLowerCase().includes(query)))
      .slice(0, 6)
      .map(page => ({ kind: "page" as const, id: page.id, title: page.title || "无标题" }));
    return [...dates.filter(item => !query || item.title.toLowerCase().includes(query) || (query === "date")), ...pageItems];
  }
  function insertMention(item: { kind: "page" | "date"; id?: string; title: string }) {
    const ed = editorRef.current;
    if (!ed) return;
    const from = ed.state.selection.from;
    const text = ed.state.doc.textBetween(Math.max(0, from - 40), from, "\n", "\n");
    const match = text.match(/@([^\s@]*)$/);
    if (!match) return;
    const start = from - match[0].length;
    const content = item.kind === "page"
      ? { type: "text", text: `@${item.title}`, marks: [{ type: "link", attrs: { href: `/clawnote?doc=${encodeURIComponent(item.id ?? "")}` } }] }
      : `${item.title} `;
    ed.chain().focus().deleteRange({ from: start, to: from }).insertContent(content).run();
    mentionRef.current = false;
    setMentionQuery(null);
  }
  mentionKeyRef.current = (key: string) => {
    const items = mentionItems();
    if (key === "ArrowDown") setMentionIndex(index => Math.min(index + 1, Math.max(0, items.length - 1)));
    if (key === "ArrowUp") setMentionIndex(index => Math.max(index - 1, 0));
    if ((key === "Enter" || key === "Tab") && items[mentionIndex]) insertMention(items[mentionIndex]);
  };
  async function submitInlineComment() {
    if (!docId || !commentText.trim()) return;
    const ed = editorRef.current;
    const quote = ed ? ed.state.doc.textBetween(ed.state.selection.from, ed.state.selection.to, " ").slice(0, 120) : "";
    const content = quote ? `「${quote}」\n${commentText.trim()}` : commentText.trim();
    const response = await fetch(`/api/documents/${encodeURIComponent(docId)}/comments`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ content }),
    });
    if (!response.ok) return;
    setCommentText("");
    setCommentOpen(false);
    onCommented?.();
  }
  function onGripDragStart(event: React.DragEvent) {
    const ed = editorRef.current;
    const pos = topBlockPos();
    if (!ed || pos == null) {
      event.preventDefault();
      return;
    }
    const { state, view } = ed;
    const sel = NodeSelection.create(state.doc, pos);
    view.dispatch(state.tr.setSelection(sel));
    const slice = view.state.selection.content();
    (view as unknown as { dragging: unknown }).dragging = { slice, move: true };
    event.dataTransfer.effectAllowed = "move";
    event.dataTransfer.setData("text/plain", " ");
    const block = activeBlockRef.current;
    if (block) {
      block.classList.add("opacity-50");
      draggedBlockRef.current = block;
    }
    rootRef.current?.setAttribute("data-dragging", "true");
    setBlockMenu(false);
  }

  const setLink = () => {
    if (!editor) return;
    setLinkDialogOpen(true);
  };

  const copyResetRef = useRef<number | null>(null);
  async function copySelection() {
    const ed = editorRef.current;
    if (!ed) return;
    const text = ed.state.doc.textBetween(ed.state.selection.from, ed.state.selection.to);
    let ok = false;
    try {
      if (navigator.clipboard?.writeText) {
        await navigator.clipboard.writeText(text);
        ok = true;
      } else {
        const area = document.createElement("textarea");
        area.value = text;
        area.style.position = "fixed";
        area.style.opacity = "0";
        document.body.appendChild(area);
        area.select();
        ok = document.execCommand("copy");
        document.body.removeChild(area);
      }
    } catch {
      ok = false;
    }
    if (!ok) return;
    setCopiedSelection(true);
    if (copyResetRef.current) window.clearTimeout(copyResetRef.current);
    copyResetRef.current = window.setTimeout(() => setCopiedSelection(false), 1200);
  }

  function applyLink(url: string) {
    if (!editor) return;
    const trimmed = url.trim();
    if (trimmed) editor.chain().focus().extendMarkRange("link").setLink({ href: trimmed }).run();
    else editor.chain().focus().extendMarkRange("link").unsetLink().run();
    setLinkDialogOpen(false);
  }

  function insertCompactTable(rows = 3, cols = 3, columnWidth = 104) {
    if (!editor) return;
    editor.chain().focus().insertContent({
      type: "table",
      content: Array.from({ length: rows }, (_, row) => ({
        type: "tableRow",
        content: Array.from({ length: cols }, () => ({
          type: row === 0 ? "tableHeader" : "tableCell",
          attrs: { colspan: 1, rowspan: 1, colwidth: [columnWidth] },
          content: [{ type: "paragraph" }],
        })),
      })),
    }).run();
  }

  function resizeActiveTable(columnWidth: number) {
    if (!editor) return;
    const { state, view } = editor;
    const { $from } = state.selection;
    let tableDepth = -1;

    for (let depth = $from.depth; depth > 0; depth -= 1) {
      if ($from.node(depth).type.name === "table") {
        tableDepth = depth;
        break;
      }
    }

    if (tableDepth < 0) return;
    const tableNode = $from.node(tableDepth);
    const tablePos = $from.before(tableDepth);
    let transaction = state.tr;

    tableNode.descendants((node, pos) => {
      if (node.type.name !== "tableCell" && node.type.name !== "tableHeader") return;
      transaction = transaction.setNodeMarkup(tablePos + 1 + pos, undefined, {
        ...node.attrs,
        colwidth: Array.from({ length: Number(node.attrs.colspan ?? 1) }, () => columnWidth),
      });
    });

    if (transaction.docChanged) {
      view.dispatch(transaction);
      view.focus();
    }
  }

  const actions = useMemo<CommandItem[]>(() => {
    if (!editor) return [];
    return [
      {
      label: "正文",
      hint: "转换为普通段落",
      group: "基础",
      icon: <span className="text-sm font-semibold">T</span>,
      keywords: ["paragraph", "text", "正文", "段落"],
      action: () => editor.chain().focus().setParagraph().run(),
    },
    {
      label: "标题 1",
      hint: "页面中的大标题",
      group: "基础",
      icon: <Heading1 className="h-4 w-4" />,
      keywords: ["h1", "heading", "标题", "一级标题"],
      action: () => editor.chain().focus().toggleHeading({ level: 1 }).run(),
    },
    {
      label: "标题 2",
      hint: "章节标题",
      group: "基础",
      icon: <Heading2 className="h-4 w-4" />,
      keywords: ["h2", "heading", "标题", "二级标题"],
      action: () => editor.chain().focus().toggleHeading({ level: 2 }).run(),
    },
    {
      label: "标题 3",
      hint: "小节标题",
      group: "基础",
      icon: <Heading3 className="h-4 w-4" />,
      keywords: ["h3", "heading", "标题", "三级标题"],
      action: () => editor.chain().focus().toggleHeading({ level: 3 }).run(),
    },
    {
      label: "待办",
      hint: "可勾选任务",
      group: "结构",
      icon: <CheckSquare className="h-4 w-4" />,
      keywords: ["todo", "task", "checkbox", "待办", "任务"],
      action: () => editor.chain().focus().toggleTaskList().run(),
    },
    {
      label: "列表",
      hint: "项目符号列表",
      group: "结构",
      icon: <List className="h-4 w-4" />,
      keywords: ["bullet", "list", "ul", "列表"],
      action: () => editor.chain().focus().toggleBulletList().run(),
    },
    {
      label: "编号",
      hint: "有序列表",
      group: "结构",
      icon: <ListOrdered className="h-4 w-4" />,
      keywords: ["number", "ordered", "ol", "编号", "有序"],
      action: () => editor.chain().focus().toggleOrderedList().run(),
    },
    {
      label: "引用",
      hint: "强调一段内容",
      group: "结构",
      icon: <Quote className="h-4 w-4" />,
      keywords: ["quote", "blockquote", "引用"],
      action: () => editor.chain().focus().toggleBlockquote().run(),
    },
    {
      label: "代码",
      hint: "代码块（语法高亮）",
      group: "结构",
      icon: <Code className="h-4 w-4" />,
      keywords: ["code", "代码", "syntax"],
      action: () => editor.chain().focus().toggleCodeBlock().run(),
    },
    {
      label: "分割线",
      hint: "水平分割线",
      group: "结构",
      icon: <Minus className="h-4 w-4" />,
      keywords: ["divider", "hr", "分割线", "分隔"],
      action: () => editor.chain().focus().setHorizontalRule().run(),
    },
    {
      label: "高亮块",
      hint: "Callout 强调框，可换图标",
      group: "结构",
      icon: <Info className="h-4 w-4" />,
      keywords: ["callout", "高亮块", "提示", "强调"],
      action: () => editor.chain().focus().setCallout().run(),
    },
    {
      label: "折叠",
      hint: "Toggle 可折叠内容",
      group: "结构",
      icon: <CornerDownRight className="h-4 w-4" />,
      keywords: ["toggle", "折叠", "collapse", "展开"],
      action: () => editor.chain().focus().setToggle().run(),
    },
    {
      label: "目录",
      hint: "自动汇总文档标题",
      group: "结构",
      icon: <ListTree className="h-4 w-4" />,
      keywords: ["toc", "目录", "大纲", "outline"],
      action: () => editor.chain().focus().setTableOfContents().run(),
    },
    {
      label: "表格",
      hint: "插入紧凑 3 x 3 表格，可拖动列宽",
      group: "结构",
      icon: <TableIcon className="h-4 w-4" />,
      keywords: ["table", "grid", "表格"],
      action: () => insertCompactTable(),
    },
    {
      label: "数学公式", hint: "可编辑 LaTeX 与公式预览", group: "结构", icon: <Type className="h-4 w-4" />, keywords: ["math", "latex", "公式"], action: () => { editor.chain().focus().setMath().run(); },
    },
    { label: "行内公式", hint: "插入行内 LaTeX", group: "结构", icon: <Type className="h-4 w-4" />, keywords: ["inline", "行内"], action: () => { editor.chain().focus().setInlineMath().run(); } },
    { label: "Mermaid", hint: "本地流程图预览与可编辑源码", group: "结构", icon: <Workflow className="h-4 w-4" />, keywords: ["mermaid", "流程图"], action: () => { editor.chain().focus().setMermaid().run(); } },
    { label: "脚注", hint: "引用标记与可编辑参考来源", group: "结构", icon: <Quote className="h-4 w-4" />, keywords: ["footnote", "reference", "脚注", "参考"], action: () => { editor.chain().focus().setFootnote().run(); } },
    { label: "分栏", hint: "双栏编辑，窄屏自动纵排", group: "结构", icon: <Columns3 className="h-4 w-4" />, keywords: ["columns", "分栏"], action: () => { editor.chain().focus().setColumns().run(); } },
    { label: "子页面", hint: "创建当前文档的子页面并插入链接", group: "结构", icon: <CornerDownRight className="h-4 w-4" />, keywords: ["subpage", "子页面"], action: () => { if (!docId) setUploadError("请先保存当前文档，再创建子页面。"); else setSubpageDialogOpen(true); } },
    {
      label: "绘图",
      hint: "draw.io 画布：流程图、架构图、UML",
      group: "媒体",
      icon: <Workflow className="h-4 w-4" />,
      keywords: ["drawio", "diagram", "画图", "绘图", "流程图", "架构图", "uml"],
      action: () => editor.chain().focus().setDrawio().run(),
    },
    {
      label: "脑图",
      hint: "思维导图（draw.io，含起始模板）",
      group: "媒体",
      icon: <Brain className="h-4 w-4" />,
      keywords: ["mindmap", "脑图", "思维导图", "导图"],
      action: () => editor.chain().focus().setDrawio({ xml: MINDMAP_TEMPLATE }).run(),
    },
    ...(workspaceId ? [
      { label: "数据库画廊", hint: "嵌入已有数据库的画廊视图", group: "结构" as const, icon: <LayoutGrid className="h-4 w-4" />, keywords: ["database", "gallery", "数据库", "画廊", "画册"], replaceSlash: true, action: (range?: SlashRange) => {
        const { selection, doc } = editor.state;
        setGalleryInsertion({ range: range ?? { from: selection.from, to: selection.to }, document: doc });
      } },
      { label: "素材画廊", hint: "在正文中整理一组选定的图片和文件", group: "媒体" as const, icon: <Images className="h-4 w-4" />, keywords: ["gallery", "素材", "画廊"], replaceSlash: true, action: (range?: SlashRange) => {
        const chain = editor.chain().focus();
        if (range) chain.deleteRange(range);
        chain.setAssetGallery().run();
      } },
    ] : []),
    {
      label: "图片",
      hint: "上传图片、选择已有图片，或粘贴链接",
      group: "媒体",
      icon: <ImageIcon className="h-4 w-4" />,
      keywords: ["image", "picture", "图片", "上传", "已有图片", "url"],
      action: () => setImageDialogOpen(true),
    },
    {
      label: "HTML",
      hint: "渲染任意 HTML（含 CSS / JS，沙箱运行）",
      group: "媒体",
      icon: <Code2 className="h-4 w-4" />,
      keywords: ["html", "embed", "嵌入", "代码渲染", "网页"],
      action: () => editor.chain().focus().setHtmlBlock().run(),
    },
    {
      label: "SVG 图形",
      hint: "粘贴 / 编写 SVG 源码，内联渲染矢量图",
      group: "媒体",
      icon: <Shapes className="h-4 w-4" />,
      keywords: ["svg", "矢量", "图形", "vector", "画图", "插画"],
      action: () => editor.chain().focus().setSvgBlock().run(),
    },
    {
      label: "AI 生成图片",
      hint: "输入描述，AI 文生图（接入供应商后生效）",
      group: "媒体",
      icon: <ImageIcon className="h-4 w-4" />,
      keywords: ["ai", "图片", "文生图", "生成", "image", "draw", "插图"],
      action: () => editor.chain().focus().setMediaBlock({ kind: "image" }).run(),
    },
    {
      label: "AI 生成视频",
      hint: "输入描述，AI 文生视频（接入供应商后生效）",
      group: "媒体",
      icon: <Film className="h-4 w-4" />,
      keywords: ["ai", "视频", "文生视频", "生成", "video", "短视频"],
      action: () => editor.chain().focus().setMediaBlock({ kind: "video" }).run(),
    },
    {
      label: "文件",
      hint: "上传文件或选择已有附件",
      group: "媒体",
      icon: <Paperclip className={cn("h-4 w-4", uploading && "animate-pulse")} />,
      keywords: ["file", "attach", "upload", "附件", "上传"],
      action: () => workspaceId ? setFileDialogOpen(true) : fileInputRef.current?.click(),
    },
    {
      label: "网页书签",
      hint: "把链接收成一张可点击的卡片",
      group: "媒体",
      icon: <Link2 className="h-4 w-4" />,
      keywords: ["bookmark", "书签", "链接", "预览"],
      action: () => editor.chain().focus().setBookmark().run(),
    },
    {
      label: "嵌入",
      hint: "用地址嵌入一个网页",
      group: "媒体",
      icon: <Link2 className="h-4 w-4" />,
      keywords: ["embed", "嵌入", "iframe", "网页"],
      action: () => editor.chain().focus().setEmbed().run(),
    },
    {
      label: "同步块",
      hint: "复制后，几处内容保持一致",
      group: "结构",
      icon: <Copy className="h-4 w-4" />,
      keywords: ["sync", "同步", "synced"],
      action: () => editor.chain().focus().setSyncedBlock().run(),
    },
    {
      label: "快捷键",
      hint: "查看所有键盘快捷键与 Markdown 语法",
      group: "媒体",
      icon: <Keyboard className="h-4 w-4" />,
      keywords: ["shortcut", "快捷键", "键盘", "markdown", "help", "帮助"],
      action: () => setShortcutsOpen(true),
    },
    ];
  }, [editor, uploading, docId, workspaceId]);

  const filteredActions = actions.filter((item) => {
    const query = slashQuery.trim().toLowerCase();
    if (!query) return true;
    return `${item.label} ${item.hint} ${item.keywords.join(" ")}`.toLowerCase().includes(query);
  });
  actionsRef.current = filteredActions;

  useEffect(() => {
    if (filteredActions.length === 0) return;
    if (selectedIndex < filteredActions.length) return;
    const next = filteredActions.length - 1;
    selectedIndexRef.current = next;
    setSelectedIndex(next);
  }, [filteredActions.length, selectedIndex]);

  useEffect(() => {
    if (!showMenu) return;
    slashHighlightRef.current?.scrollIntoView({ block: "nearest" });
  }, [selectedIndex, showMenu]);

  const groupedActions = filteredActions.reduce<Record<CommandGroup, CommandItem[]>>((acc, item) => {
    acc[item.group].push(item);
    return acc;
  }, { 基础: [], 结构: [], 媒体: [] });

  const currentIndexOf = (item: CommandItem) => filteredActions.findIndex((action) => action.label === item.label);

  if (!editor) return null;
  if (process.env.NODE_ENV !== "production" && typeof window !== "undefined") {
    (window as unknown as Record<string, unknown>).__clawEditor = editor;
  }

  return (
    <div
      ref={rootRef}
      className="group/editor relative"
      onMouseMove={(event) => syncRailToBlock(findBlockAtPoint(event.clientX, event.clientY) ?? findBlockElement(event.target))}
    >
      {readOnly && <p className="cn-page-lock" role="status">页面已锁定，正文只读。可在右上角更多操作里解除。</p>}
      {collabError && <p role="alert" className="mb-3 rounded border border-amber-200 bg-amber-50 p-3 text-sm text-amber-900">{collabError}</p>}
      {findOpen && (
        <form className="cn-find-bar" onSubmit={event => { event.preventDefault(); findNext(); }}>
          <Search size={16} />
          <UIInput aria-label="查找" value={findQuery} autoFocus placeholder="查找" onChange={event => setFindQuery(event.target.value)} />
          <UIInput aria-label="替换为" value={replaceQuery} placeholder="替换为" onChange={event => setReplaceQuery(event.target.value)} />
          <UIButton type="submit">下一个</UIButton>
          <UIButton type="button" onClick={replaceCurrent}>替换</UIButton>
          <span>{findStatus}</span>
          <UIButton type="button" aria-label="关闭查找" onClick={() => setFindOpen(false)}><X size={14} /></UIButton>
        </form>
      )}
      <UIInput ref={fileInputRef} type="file" className="hidden" onChange={(event) => { const file = event.target.files?.[0]; if (file) void uploadFile(file); }} />
      {subpageDialogOpen && <Dialog isOpen onOpenChange={open=>{if(!open)setSubpageDialogOpen(false)}} width={460} padding={6} aria-label="创建子页面">
        <form className="w-full max-w-sm rounded-xl bg-white p-6 shadow-xl" onSubmit={event => { event.preventDefault(); void createSubpage(); }}>
          <h2 className="mb-4 text-lg font-semibold">创建子页面</h2>
          <label className="block text-sm">子页面标题<UIInput autoFocus aria-label="子页面标题" className="mt-2 w-full rounded border p-2" value={subpageTitle} onChange={event => setSubpageTitle(event.target.value)} /></label>
          <div className="mt-4 flex justify-end gap-3"><UIButton type="button" disabled={creatingSubpage} onClick={() => setSubpageDialogOpen(false)}>取消</UIButton><UIButton type="submit" disabled={creatingSubpage || !subpageTitle.trim()} className="rounded bg-blue-600 px-4 py-2 text-white">{creatingSubpage ? "创建中" : "创建子页面"}</UIButton></div>
        </form>
      </Dialog>}

      {dropIndicatorTop !== null && (
        <div
          aria-hidden
          className="pointer-events-none absolute left-0 right-0 z-20 h-0.5 rounded-full bg-blue-500"
          style={{ top: dropIndicatorTop }}
        />
      )}

      <div
        data-block-rail
        className="absolute -left-[58px] z-10 hidden h-8 items-center gap-0.5 opacity-0 transition-opacity group-hover/editor:flex group-hover/editor:opacity-100"
        style={{ top: railTop }}
      >
        <UIButton
          type="button"
          title="下方插入块"
          onMouseDown={(event) => {
            event.preventDefault();
            editor.chain().focus().createParagraphNear().run();
            openSlashMenu();
          }}
          className="inline-flex h-8 w-7 items-center justify-center rounded-lg text-slate-300 transition hover:bg-slate-100 hover:text-slate-800"
        >
          <Plus className="h-3.5 w-3.5" />
        </UIButton>
        <UIButton
          type="button"
          title="拖动重排 · 点击打开菜单"
          draggable
          onDragStart={onGripDragStart}
          onClick={() => setBlockMenu((v) => !v)}
          className="inline-flex h-8 w-7 cursor-grab items-center justify-center rounded-lg text-slate-300 transition hover:bg-slate-100 hover:text-slate-700 active:cursor-grabbing"
        >
          <GripVertical className="h-3.5 w-3.5" />
        </UIButton>
      </div>

      {blockMenu && rootRef.current && createPortal(
        <>
          <div className="fixed inset-0 z-[55]" onMouseDown={() => setBlockMenu(false)} />
          <div
            ref={blockMenuRef}
            role="menu"
            aria-label="块操作"
            className="cn-block-menu fixed z-[56]"
            style={{
              top: rootRef.current.getBoundingClientRect().top + railTop + 28,
              left: Math.max(12, rootRef.current.getBoundingClientRect().left - 18),
            }}
          >
            <AstryxList density="compact" edge="flush">
              <ListItem label="下方插入" startContent={<Plus size={16} strokeWidth={1.5} />} onClick={blockInsertBelow} />
              <ListItem label="复制块" startContent={<Copy size={16} strokeWidth={1.5} />} onClick={blockDuplicate} />
              <ListItem label="上移" startContent={<MoveUp size={16} strokeWidth={1.5} />} onClick={() => blockMove(-1)} />
              <ListItem label="下移" startContent={<MoveDown size={16} strokeWidth={1.5} />} onClick={() => blockMove(1)} />
              <ListItem label="删除块" startContent={<Trash2 size={16} strokeWidth={1.5} />} data-tone="danger" onClick={blockDelete} />
            </AstryxList>
            <Text type="supporting">转换为</Text>
            <AstryxList density="compact" edge="flush">
              <ListItem label="正文" startContent={<Type size={16} strokeWidth={1.5} />} onClick={() => blockTurnInto("paragraph")} />
              <ListItem label="标题 1" startContent={<Heading1 size={16} strokeWidth={1.5} />} onClick={() => blockTurnInto("h1")} />
              <ListItem label="标题 2" startContent={<Heading2 size={16} strokeWidth={1.5} />} onClick={() => blockTurnInto("h2")} />
              <ListItem label="标题 3" startContent={<Heading3 size={16} strokeWidth={1.5} />} onClick={() => blockTurnInto("h3")} />
              <ListItem label="列表" startContent={<List size={16} strokeWidth={1.5} />} onClick={() => blockTurnInto("bullet")} />
              <ListItem label="编号" startContent={<ListOrdered size={16} strokeWidth={1.5} />} onClick={() => blockTurnInto("ordered")} />
              <ListItem label="待办" startContent={<CheckSquare size={16} strokeWidth={1.5} />} onClick={() => blockTurnInto("todo")} />
              <ListItem label="引用" startContent={<Quote size={16} strokeWidth={1.5} />} onClick={() => blockTurnInto("quote")} />
              <ListItem label="代码" startContent={<Code size={16} strokeWidth={1.5} />} onClick={() => blockTurnInto("code")} />
              <ListItem label="高亮块" startContent={<Info size={16} strokeWidth={1.5} />} onClick={() => blockTurnInto("callout")} />
            </AstryxList>
            <Text type="supporting">插入</Text>
            <AstryxList density="compact" edge="flush">
              <ListItem label="分割线" startContent={<Minus size={16} strokeWidth={1.5} />} onClick={() => insertAfterActive({ type: "horizontalRule" })} />
              <ListItem label="折叠" startContent={<ChevronDown size={16} strokeWidth={1.5} />} onClick={() => { if (prepareInsert()) editor.chain().focus().setToggle().run(); }} />
              <ListItem label="目录" startContent={<ListTree size={16} strokeWidth={1.5} />} onClick={() => { if (prepareInsert()) editor.chain().focus().setTableOfContents().run(); }} />
              <ListItem label="表格" startContent={<TableIcon size={16} strokeWidth={1.5} />} onClick={() => { if (prepareInsert()) insertCompactTable(); }} />
              <ListItem label="分栏" startContent={<Columns3 size={16} strokeWidth={1.5} />} onClick={() => { if (!editor.chain().focus().addColumn().run() && prepareInsert()) editor.chain().focus().setColumns().run(); }} />
              <ListItem label="公式" startContent={<Code size={16} strokeWidth={1.5} />} onClick={() => { if (prepareInsert()) editor.chain().focus().setMath().run(); }} />
              <ListItem label="图片" startContent={<ImageIcon size={16} strokeWidth={1.5} />} onClick={() => { if (prepareInsert()) setImageDialogOpen(true); }} />
              <ListItem label="文件" startContent={<Paperclip size={16} strokeWidth={1.5} />} onClick={() => { if (prepareInsert()) workspaceId ? setFileDialogOpen(true) : fileInputRef.current?.click(); }} />
              <ListItem label="子页面" startContent={<CornerDownRight size={16} strokeWidth={1.5} />} onClick={() => { if (prepareInsert()) setSubpageDialogOpen(true); }} />
              <ListItem label="书签" startContent={<Link2 size={16} strokeWidth={1.5} />} onClick={() => insertAfterActive({ type: "bookmark", attrs: { url: "https://" } })} />
              <ListItem label="嵌入" startContent={<Link2 size={16} strokeWidth={1.5} />} onClick={() => insertAfterActive({ type: "embed", attrs: { url: "https://" } })} />
              <ListItem label="同步块" startContent={<Copy size={16} strokeWidth={1.5} />} onClick={() => insertAfterActive({ type: "syncedBlock", attrs: { syncId: crypto.randomUUID() }, content: [{ type: "paragraph", content: [{ type: "text", text: "这里的修改会同步到同一份内容" }] }] })} />
            </AstryxList>
            <Text type="supporting">页面</Text>
            <AstryxList density="compact" edge="flush">
              <ListItem label="复制块链接" startContent={<Link2 size={16} strokeWidth={1.5} />} onClick={copyBlockLink} />
              <ListItem label="查找替换" startContent={<Search size={16} strokeWidth={1.5} />} onClick={() => { setBlockMenu(false); setFindOpen(true); }} />
              <ListItem label="移到其他页面" startContent={<CornerDownRight size={16} strokeWidth={1.5} />} onClick={() => { setBlockMenu(false); setMoveError(""); setMoveOpen(true); }} />
            </AstryxList>
          </div>
        </>,
        document.body,
      )}

      <div data-bubble-menu-host="text"><BubbleMenu
        editor={editor}
        pluginKey="clawnoteTextBubbleMenu"
        tippyOptions={{ duration: 120 }}
        shouldShow={({ editor }) => !editor.state.selection.empty && !editor.isActive("table") && !editor.isActive("image") && !editor.isActive("drawio")}
        className="claw-solid flex items-center gap-0.5 rounded-xl border border-slate-200 bg-white p-1 shadow-xl"
      >
        <Button onClick={() => editor.chain().focus().toggleBold().run()} active={editor.isActive("bold")} title="加粗"><Bold className="h-4 w-4" /></Button>
        <Button onClick={() => editor.chain().focus().toggleItalic().run()} active={editor.isActive("italic")} title="斜体"><Italic className="h-4 w-4" /></Button>
        <Button onClick={() => editor.chain().focus().toggleUnderline().run()} active={editor.isActive("underline")} title="下划线"><UnderlineIcon className="h-4 w-4" /></Button>
        <Button onClick={() => editor.chain().focus().toggleStrike().run()} active={editor.isActive("strike")} title="删除线"><Strikethrough className="h-4 w-4" /></Button>
        <Button onClick={() => editor.chain().focus().toggleCode().run()} active={editor.isActive("code")} title="行内代码"><Code className="h-4 w-4" /></Button>
        <Button onClick={() => editor.chain().focus().toggleHighlight().run()} active={editor.isActive("highlight")} title="高亮"><Highlighter className="h-4 w-4" /></Button>
        <span className="cn-color-dots" aria-label="文字颜色">{TEXT_COLORS.map(color => <AstryxButton key={color} type="button" variant="ghost" className="cn-color-swatch" label={`文字颜色 ${color}`} isIconOnly icon={<span aria-hidden="true" />} tooltip="文字颜色" style={{ background: color }} onMouseDown={event => event.preventDefault()} onClick={() => editor.chain().focus().setTextColor(color).run()} />)}</span>
        <span className="cn-color-dots" aria-label="背景颜色">{BACKGROUND_COLORS.map(color => <AstryxButton key={color} type="button" variant="ghost" className="cn-color-swatch" label={`背景颜色 ${color}`} isIconOnly icon={<span aria-hidden="true" />} tooltip="背景颜色" style={{ background: color }} onMouseDown={event => event.preventDefault()} onClick={() => editor.chain().focus().setHighlight({ color }).run()} />)}</span>
        <Button onClick={() => setCommentOpen(true)} title="评论这段文字"><MessageSquare className="h-4 w-4" /></Button>
        <span className="mx-0.5 h-5 w-px bg-slate-200" />
        <Button onClick={() => editor.chain().focus().toggleHeading({ level: 1 }).run()} active={editor.isActive("heading", { level: 1 })} title="标题 1">H1</Button>
        <Button onClick={() => editor.chain().focus().toggleHeading({ level: 2 }).run()} active={editor.isActive("heading", { level: 2 })} title="标题 2">H2</Button>
        <Button onClick={() => editor.chain().focus().toggleBulletList().run()} active={editor.isActive("bulletList")} title="列表"><List className="h-4 w-4" /></Button>
        <Button onClick={setLink} active={editor.isActive("link")} title="链接"><Link2 className="h-4 w-4" /></Button>
        <span className="mx-0.5 h-5 w-px bg-slate-200" />
        <Button onClick={() => editor.chain().focus().setTextAlign("left").run()} active={editor.isActive({ textAlign: "left" })} title="左对齐"><AlignLeft className="h-4 w-4" /></Button>
        <Button onClick={() => editor.chain().focus().setTextAlign("center").run()} active={editor.isActive({ textAlign: "center" })} title="居中"><AlignCenter className="h-4 w-4" /></Button>
        <Button onClick={() => editor.chain().focus().setTextAlign("right").run()} active={editor.isActive({ textAlign: "right" })} title="右对齐"><AlignRight className="h-4 w-4" /></Button>
        <Button onClick={copySelection} active={copiedSelection} title={copiedSelection ? "已复制" : "复制选中内容"}>{copiedSelection ? <Check className="h-4 w-4" /> : <Copy className="h-4 w-4" />}</Button>
      </BubbleMenu></div>

      <div data-bubble-menu-host="table"><BubbleMenu
        editor={editor}
        pluginKey="clawnoteTableBubbleMenu"
        tippyOptions={{ duration: 120, placement: "top-start", offset: [0, 8], maxWidth: "none" }}
        shouldShow={({ editor }) => editor.isActive("table")}
        className="claw-solid flex w-max max-w-[calc(100vw-2rem)] flex-nowrap items-center gap-1 overflow-x-auto whitespace-nowrap rounded-xl border border-slate-200 bg-white p-1 shadow-xl"
      >
        <TableButton title="表头行" onClick={() => editor.chain().focus().toggleHeaderRow().run()}>表头</TableButton>
        <span className="cn-color-dots" aria-label="单元格颜色">{BACKGROUND_COLORS.map(color => <AstryxButton key={color} type="button" variant="ghost" className="cn-color-swatch" label={`单元格颜色 ${color}`} isIconOnly icon={<span aria-hidden="true" />} tooltip="单元格颜色" style={{ background: color }} onMouseDown={event => event.preventDefault()} onClick={() => editor.chain().focus().setCellAttribute("backgroundColor", color).run()} />)}</span>
        <TableButton title="紧凑宽度" onClick={() => resizeActiveTable(104)}><Minimize2 className="h-3.5 w-3.5" />紧凑</TableButton>
        <TableButton title="放宽列宽" onClick={() => resizeActiveTable(164)}><Maximize2 className="h-3.5 w-3.5" />放宽</TableButton>
        <span className="mx-0.5 h-5 w-px shrink-0 bg-slate-200" />
        <TableButton title="右侧加列" onClick={() => editor.chain().focus().addColumnAfter().run()}><Columns3 className="h-3.5 w-3.5" />列+</TableButton>
        <TableButton title="下方加行" onClick={() => editor.chain().focus().addRowAfter().run()}><Rows3 className="h-3.5 w-3.5" />行+</TableButton>
        <TableButton title="删除当前列" onClick={() => editor.chain().focus().deleteColumn().run()}>删列</TableButton>
        <TableButton title="删除当前行" onClick={() => editor.chain().focus().deleteRow().run()}>删行</TableButton>
        <TableButton title="删除表格" tone="danger" onClick={() => editor.chain().focus().deleteTable().run()}><Trash2 className="h-3.5 w-3.5" /></TableButton>
        <span className="hidden shrink-0 px-2 text-[11px] text-slate-400 xl:inline">拖列边调整宽度</span>
      </BubbleMenu></div>

      {showMenu && (
        <div
          role="listbox"
          aria-label="快速插入块"
          aria-activedescendant={filteredActions[selectedIndex] ? `slash-option-${selectedIndex}` : undefined}
          style={{ top: menuPos.top, left: menuPos.left, transform: menuPos.above ? "translateY(-100%)" : undefined }}
          className="cn-caret-menu"
        >
          <VStack gap={2}>
            <HStack vAlign="center" justify="between">
              <VStack gap={0}>
                <Text type="label" weight="medium">快速插入</Text>
                {slashQuery ? <Text type="supporting">搜索：{slashQuery}</Text> : null}
              </VStack>
              <Text type="supporting">ESC</Text>
            </HStack>
            <div className="cn-caret-scroll">
              {filteredActions.length === 0 && <Text type="supporting">没有找到这个块，试试“标题”“表格”或“上传”。</Text>}
              {(["基础", "结构", "媒体"] as CommandGroup[]).map((group) => (
                <CommandRows
                  key={group}
                  title={group}
                  rows={groupedActions[group].map((item) => {
                    const index = currentIndexOf(item);
                    return {
                      id: `slash-option-${index}`,
                      label: item.label,
                      description: item.hint,
                      icon: item.icon,
                      selected: index === selectedIndex,
                      itemRef: index === selectedIndex ? slashHighlightRef : undefined,
                      onMouseEnter: () => {
                        selectedIndexRef.current = index;
                        setSelectedIndex(index);
                      },
                      onMouseDown: (event) => {
                        event.preventDefault();
                        run(item);
                      },
                    };
                  })}
                />
              ))}
            </div>
            <HStack vAlign="center" justify="between">
              <Text type="supporting">↑↓ 选择 · Enter 插入</Text>
              <Text type="supporting">只保留文档块</Text>
            </HStack>
          </VStack>
        </div>
      )}
      {mentionQuery !== null && (
        <div role="listbox" aria-label="提及" className="cn-mention-menu" style={{ top: menuPos.top, left: menuPos.left }}>
          {mentionItems().length === 0 && <Text type="supporting">没有匹配的页面或日期</Text>}
          <AstryxList density="compact" edge="flush">
            {mentionItems().map((item, index) => (
              <ListItem
                key={`${item.kind}-${item.title}`}
                role="option"
                aria-selected={index === mentionIndex}
                label={item.title}
                description={item.kind === "page" ? "页面" : "日期"}
                isSelected={index === mentionIndex}
                onMouseDown={event => { event.preventDefault(); insertMention(item); }}
              />
            ))}
          </AstryxList>
        </div>
      )}
      <EditorContent editor={editor} />
      {commentOpen && <Dialog isOpen onOpenChange={open => { if (!open) setCommentOpen(false); }} width={420} padding={6} aria-label="评论选区">
        <form onSubmit={event => { event.preventDefault(); void submitInlineComment(); }}>
          <VStack gap={3}>
            <Heading level={2}>评论这段文字</Heading>
            <UIInput aria-label="评论内容" value={commentText} autoFocus placeholder="写下评论" onChange={event => setCommentText(event.target.value)} />
            <HStack gap={2} justify="end">
              <AstryxButton type="button" label="取消" variant="ghost" onClick={() => setCommentOpen(false)} />
              <AstryxButton type="submit" label="发送" variant="primary" isDisabled={!commentText.trim()} />
            </HStack>
          </VStack>
        </form>
      </Dialog>}
      {moveOpen && <Dialog isOpen onOpenChange={open => { if (!open) setMoveOpen(false); }} width={420} padding={6} aria-label="移到其他页面">
        <VStack gap={3}>
          <Heading level={2}>移到其他页面</Heading>
          <AstryxList density="compact" edge="flush">
            {pages.filter(page => page.id !== docId).map(page => (
              <ListItem key={page.id} label={page.title || "无标题"} isDisabled={moving} onClick={() => void moveBlockTo(page.id)} />
            ))}
          </AstryxList>
          {moveError && <Text role="alert">{moveError}</Text>}
        </VStack>
      </Dialog>}

      {galleryInsertion && workspaceId && createPortal(
        <DatabaseGalleryPicker
          key={workspaceId}
          workspaceId={workspaceId}
          onClose={() => setGalleryInsertion(null)}
          onInsert={selection => {
            if (!editor.isEditable || !editor.state.doc.eq(galleryInsertion.document)) return false;
            const inserted = editor.chain().focus().insertContentAt(galleryInsertion.range, [
              { type: "databaseGallery", attrs: selection },
              { type: "paragraph" },
            ]).run();
            if (inserted) setGalleryInsertion(null);
            return inserted;
          }}
        />,
        document.body,
      )}

      {fileDialogOpen && workspaceId && createPortal(
        <ExistingAssetChooser
          workspaceId={workspaceId}
          onClose={() => setFileDialogOpen(false)}
          onChoose={files => {
            insertFiles(files.map(file => ({ name: file.name, url: file.url, type: file.mime })));
            setFileDialogOpen(false);
          }}
          onUpload={() => { fileInputRef.current?.click(); setFileDialogOpen(false); }}
        />,
        document.body,
      )}

      {imageDialogOpen &&
        createPortal(
          <ImageDialog
            workspaceId={workspaceId}
            uploading={uploading}
            setUploading={setUploading}
            uploadImage={uploadImageForDialog}
            onInsert={(src, alt) => {
              editor.chain().focus().setImage({ src, alt: alt || "image" }).run();
              setImageDialogOpen(false);
            }}
            onClose={() => setImageDialogOpen(false)}
          />,
          document.body,
        )}

      {linkDialogOpen &&
        createPortal(
          <LinkDialog
            initialUrl={editor.getAttributes("link").href || ""}
            onSubmit={applyLink}
            onClose={() => setLinkDialogOpen(false)}
          />,
          document.body,
        )}

      {shortcutsOpen && createPortal(<ShortcutsModal onClose={() => setShortcutsOpen(false)} />, document.body)}

      {uploadError &&
        createPortal(
          <div className="fixed bottom-6 left-1/2 z-[120] -translate-x-1/2" role="status" aria-live="polite">
            <div className="flex items-center gap-3 rounded-xl border border-red-200 bg-white px-4 py-2.5 text-sm text-red-600 shadow-2xl">
              <span>{uploadError}</span>
              <UIButton
                type="button"
                onClick={() => setUploadError(null)}
                className="rounded-md p-1 text-red-400 hover:bg-red-50 hover:text-red-600"
                aria-label="关闭提示"
              >
                <X className="h-4 w-4" />
              </UIButton>
            </div>
          </div>,
          document.body,
        )}
    </div>
  );
}

function ShortcutsModal({ onClose }: { onClose: () => void }) {
  const mac = typeof navigator !== "undefined" && /Mac|iP(hone|ad)/.test(navigator.platform);
  const mod = mac ? "⌘" : "Ctrl";
  const alt = mac ? "⌥" : "Alt";

  useEffect(() => {
    function onKey(e: KeyboardEvent) {
      if (e.key === "Escape") onClose();
    }
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onClose]);

  const groups: { title: string; rows: [string, string][] }[] = [
    {
      title: "文字格式",
      rows: [
        ["加粗", `${mod} B`],
        ["斜体", `${mod} I`],
        ["下划线", `${mod} U`],
        ["删除线", `${mod} ⇧ S`],
        ["行内代码", `${mod} E`],
        ["高亮", `${mod} ⇧ H`],
        ["链接", `${mod} K（选区气泡菜单）`],
      ],
    },
    {
      title: "块与结构",
      rows: [
        ["标题 1 / 2 / 3", `${mod} ${alt} 1 / 2 / 3`],
        ["无序列表", `${mod} ⇧ 8`],
        ["有序列表", `${mod} ⇧ 7`],
        ["引用", `${mod} ⇧ B`],
        ["代码块", `${mod} ${alt} C`],
        ["插入块菜单", `/`],
      ],
    },
    {
      title: "块操作",
      rows: [
        ["上移 / 下移块", `${mod} ⇧ ↑ / ↓`],
        ["复制块", `${mod} ⇧ D`],
        ["删除块", `${mod} ⇧ ⌫`],
        ["命令面板", `${mod} K`],
      ],
    },
    {
      title: "Markdown 即时转换（行首输入）",
      rows: [
        ["标题", `# / ## / ###`],
        ["无序 / 有序列表", `- / 1.`],
        ["待办", `[]`],
        ["引用", `>`],
        ["分割线", `---`],
        ["代码块", "``` "],
        ["高亮", `==文字==`],
      ],
    },
  ];

  return (
    <Dialog isOpen onOpenChange={open=>{if(!open)onClose()}} width={640} padding={0} aria-label="快捷键与 Markdown">
      <div className="max-h-[80vh] w-full max-w-2xl overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-2xl" onMouseDown={(e) => e.stopPropagation()}>
        <div className="flex items-center justify-between border-b border-slate-100 px-5 py-3">
          <h2 className="flex items-center gap-2 text-sm font-semibold text-slate-800">
            <Keyboard className="h-4 w-4" /> 快捷键与 Markdown
          </h2>
          <UIButton onClick={onClose} className="rounded-md p-1 text-slate-400 hover:bg-slate-100 hover:text-slate-700">
            <X className="h-4 w-4" />
          </UIButton>
        </div>
        <div className="grid max-h-[calc(80vh-3.5rem)] gap-x-8 gap-y-5 overflow-y-auto p-5 sm:grid-cols-2">
          {groups.map((g) => (
            <div key={g.title}>
              <div className="mb-2 text-xs font-semibold uppercase text-slate-400">{g.title}</div>
              <div className="space-y-1">
                {g.rows.map(([label, keys]) => (
                  <div key={label} className="flex items-center justify-between gap-3 text-sm">
                    <span className="text-slate-600">{label}</span>
                    <kbd className="shrink-0 rounded-md border border-slate-200 bg-slate-50 px-2 py-0.5 font-mono text-xs text-slate-500">{keys}</kbd>
                  </div>
                ))}
              </div>
            </div>
          ))}
        </div>
      </div>
    </Dialog>
  );
}

function LinkDialog({ initialUrl, onSubmit, onClose }: { initialUrl: string; onSubmit: (url: string) => void; onClose: () => void }) {
  const [url, setUrl] = useState(initialUrl);
  const inputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    inputRef.current?.focus();
    inputRef.current?.select();
    function onKey(e: KeyboardEvent) {
      if (e.key === "Escape") onClose();
    }
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onClose]);

  return (
    <Dialog isOpen onOpenChange={open=>{if(!open)onClose()}} width={460} padding={0} aria-label="编辑链接">
      <div className="w-full max-w-md overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-2xl" onMouseDown={(e) => e.stopPropagation()}>
        <div className="flex items-center justify-between border-b border-slate-100 px-4 py-3">
          <h2 className="text-sm font-semibold text-slate-800">{initialUrl ? "编辑链接" : "添加链接"}</h2>
          <UIButton onClick={onClose} className="rounded-md p-1 text-slate-400 hover:bg-slate-100 hover:text-slate-700">
            <X className="h-4 w-4" />
          </UIButton>
        </div>
        <div className="p-4">
          <div className="flex items-center gap-2 rounded-lg border border-slate-200 px-3 py-2 focus-within:border-slate-400">
            <Link2 className="h-4 w-4 shrink-0 text-slate-400" />
            <UIInput
              ref={inputRef}
              value={url}
              onChange={(e) => setUrl(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === "Enter") onSubmit(url);
              }}
              placeholder="粘贴或输入链接，如 https://…"
              className="min-w-0 flex-1 bg-transparent text-sm outline-none"
            />
          </div>
          <div className="mt-3 flex items-center justify-between">
            {initialUrl ? (
              <UIButton onClick={() => onSubmit("")} className="rounded-lg px-2.5 py-1.5 text-sm text-red-500 hover:bg-red-50">
                移除链接
              </UIButton>
            ) : (
              <span />
            )}
            <div className="flex items-center gap-2">
              <UIButton onClick={onClose} className="rounded-lg px-3 py-1.5 text-sm text-slate-600 hover:bg-slate-100">
                取消
              </UIButton>
              <UIButton onClick={() => onSubmit(url)} className="rounded-lg bg-slate-900 px-4 py-1.5 text-sm font-medium text-white hover:bg-slate-700">
                {initialUrl ? "更新" : "添加"}
              </UIButton>
            </div>
          </div>
        </div>
      </div>
    </Dialog>
  );
}

function ImageDialog({
  workspaceId,
  uploading,
  setUploading,
  uploadImage,
  onInsert,
  onClose,
}: {
  workspaceId?: string;
  uploading: boolean;
  setUploading: (v: boolean) => void;
  uploadImage: (file: File) => Promise<string | null>;
  onInsert: (src: string, alt?: string) => void;
  onClose: () => void;
}) {
  const [tab, setTab] = useState<"upload" | "url" | "assets">("upload");
  const [url, setUrl] = useState("");
  const [dragOver, setDragOver] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const fileRef = useRef<HTMLInputElement>(null);

  const dialog = useRef<HTMLDivElement>(null);

  async function handleFile(file: File | undefined | null) {
    if (!file) return;
    if (!file.type.startsWith("image/")) {
      setError("请选择图片文件");
      return;
    }
    setError(null);
    setUploading(true);
    const src = await uploadImage(file);
    setUploading(false);
    if (src) onInsert(src, file.name);
    else setError("上传失败，请重试");
  }

  return (
    <Dialog isOpen onOpenChange={open=>{if(!open)onClose()}} width={680} padding={0} aria-label="插入图片">
      <div
        ref={dialog}
          aria-label="插入图片" tabIndex={-1}
        className="cn-asset-dialog cn-asset-image-dialog" data-library={tab === "assets"}
        onMouseDown={(e) => e.stopPropagation()}
      >
        <header>
          <h2>插入图片</h2>
          <UIButton type="button" onClick={onClose} aria-label="关闭插图窗口" className="cn-asset-button cn-asset-subtle">
            <X className="h-4 w-4" />
          </UIButton>
        </header>

        <div className="cn-asset-filters cn-asset-image-tabs">
          <UIButton
            onClick={() => setTab("upload")}
            aria-pressed={tab === "upload"}
          >
            上传
          </UIButton>
          <UIButton
            onClick={() => setTab("url")}
            aria-pressed={tab === "url"}
          >
            嵌入链接
          </UIButton>
          {workspaceId && <UIButton type="button" aria-pressed={tab === "assets"} onClick={() => { setError(null); setTab("assets"); }}>已有图片</UIButton>}
        </div>

        <div className="cn-asset-image-content">
          {tab === "assets" && workspaceId ? <AssetPicker workspaceId={workspaceId} onInsert={onInsert} /> : tab === "upload" ? (
            <div
              onClick={() => !uploading && fileRef.current?.click()}
              onDragOver={(e) => {
                e.preventDefault();
                setDragOver(true);
              }}
              onDragLeave={() => setDragOver(false)}
              onDrop={(e) => {
                e.preventDefault();
                setDragOver(false);
                void handleFile(e.dataTransfer.files?.[0]);
              }}
              className={cn(
                "flex cursor-pointer flex-col items-center justify-center gap-2 rounded-xl border-2 border-dashed py-10 text-sm transition-colors",
                dragOver ? "border-blue-400 bg-blue-50 text-blue-600" : "border-slate-200 text-slate-400 hover:border-slate-300 hover:text-slate-600",
              )}
            >
              {uploading ? (
                <>
                  <Loader2 className="h-6 w-6 animate-spin" />
                  正在上传…
                </>
              ) : (
                <>
                  <ImageIcon className="h-6 w-6" />
                  点击选择，或把图片拖到这里
                  <span className="text-xs text-slate-400">支持 JPG / PNG / GIF / WebP</span>
                </>
              )}
              <UIInput ref={fileRef} type="file" accept="image/*" className="hidden" onChange={(e) => void handleFile(e.target.files?.[0])} />
            </div>
          ) : (
            <div className="space-y-3">
              <UIInput
                autoFocus
                value={url}
                onChange={(e) => setUrl(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === "Enter" && url.trim()) onInsert(url.trim());
                }}
                placeholder="粘贴图片 URL，如 https://…/photo.png"
                className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm outline-none focus:border-slate-400"
              />
              {url.trim() && (
                <div className="overflow-hidden rounded-lg border border-slate-100 bg-slate-50">
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img src={url} alt="预览" className="max-h-48 w-full object-contain" onError={() => setError("无法加载该图片链接")} onLoad={() => setError(null)} />
                </div>
              )}
              <div className="flex justify-end">
                <UIButton
                  onClick={() => url.trim() && onInsert(url.trim())}
                  disabled={!url.trim()}
                  className="rounded-lg bg-slate-900 px-4 py-1.5 text-sm font-medium text-white hover:bg-slate-700 disabled:opacity-40"
                >
                  插入
                </UIButton>
              </div>
            </div>
          )}
          {error && <p className="mt-2 text-xs text-red-500">{error}</p>}
        </div>
      </div>
    </Dialog>
  );
}

function Button({ children, onClick, active, title }: { children: React.ReactNode; onClick: () => void; active?: boolean; title?: string }) {
  return (
    <UIButton
      type="button"
      title={title}
      onClick={onClick}
      className={cn("inline-flex h-8 min-w-8 items-center justify-center rounded-md px-2 text-sm text-slate-500 transition-colors hover:bg-slate-100 hover:text-slate-950", active && "bg-slate-100 text-slate-950")}
    >
      {children}
    </UIButton>
  );
}

function TableButton({
  children,
  onClick,
  title,
  tone = "default",
}: {
  children: React.ReactNode;
  onClick: () => void;
  title: string;
  tone?: "default" | "danger";
}) {
  return (
    <UIButton
      type="button"
      title={title}
      onClick={onClick}
      className={cn(
        "inline-flex h-8 shrink-0 items-center justify-center gap-1 whitespace-nowrap rounded-lg px-2.5 text-xs font-medium text-slate-500 transition-colors hover:bg-slate-100 hover:text-slate-950",
        tone === "danger" && "text-red-500 hover:bg-red-50 hover:text-red-600"
      )}
    >
      {children}
    </UIButton>
  );
}
