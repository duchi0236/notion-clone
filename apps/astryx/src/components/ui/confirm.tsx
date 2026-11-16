"use client";

import {UIButton} from '@/components/clawnote/ui/controls';
import {Dialog} from "@astryxdesign/core/Dialog";
import { createRoot, type Root } from "react-dom/client";
import { useModalA11y } from "@/hooks/useModalA11y";

export type ConfirmOptions = {
  title: string;
  body?: string;
  confirmText?: string;
  cancelText?: string;
  /** Style the confirm button as destructive (red). */
  danger?: boolean;
};

function ConfirmModal({ opts, onResolve }: { opts: ConfirmOptions; onResolve: (v: boolean) => void }) {
  return <Dialog isOpen onOpenChange={open=>{if(!open)onResolve(false)}} width={400} padding={6} aria-label={opts.title}>
    <h2 className="text-lg font-semibold">{opts.title}</h2>{opts.body&&<p className="mt-3 text-sm leading-6">{opts.body}</p>}
    <div className="mt-6 flex justify-end gap-2"><UIButton onClick={()=>onResolve(false)}>{opts.cancelText??'取消'}</UIButton><UIButton onClick={()=>onResolve(true)} className={opts.danger?'cn-confirm-danger':'cn-confirm-primary'}>{opts.confirmText??'确定'}</UIButton></div>
  </Dialog>;
}

/**
 * Promise-based confirmation that matches the app's glass styling and manages
 * focus (trap + restore) — a drop-in replacement for window.confirm():
 *   if (await confirm({ title: "清空回收站？", danger: true })) { ... }
 * Self-mounts into a detached portal; no provider wiring required.
 */
export function confirm(opts: ConfirmOptions): Promise<boolean> {
  if (typeof document === "undefined") return Promise.resolve(false);
  return new Promise((resolve) => {
    const host = document.createElement("div");
    document.body.appendChild(host);
    const root: Root = createRoot(host);
    let settled = false;
    const finish = (v: boolean) => {
      if (settled) return;
      settled = true;
      resolve(v);
      // defer unmount so useModalA11y's cleanup can restore focus first
      requestAnimationFrame(() => {
        root.unmount();
        host.remove();
      });
    };
    root.render(<ConfirmModal opts={opts} onResolve={finish} />);
  });
}
