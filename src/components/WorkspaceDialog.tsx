"use client";

import { useEffect, useRef, type ReactNode } from "react";
import { X } from "lucide-react";

export function WorkspaceDialog({ title, close, drawer, children }: {
  title: string;
  close: () => void;
  drawer?: boolean;
  children: ReactNode;
}) {
  const ref = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    const dialog = ref.current!;
    const trigger = document.activeElement;
    dialog.showModal();
    dialog.querySelector("input")?.focus();
    return () => {
      dialog.close();
      if (trigger instanceof HTMLElement) trigger.focus({preventScroll: true});
    };
  }, []);
  return (
    <dialog ref={ref} aria-label={title} onCancel={close}
      onClick={e => { if (e.target === ref.current) close(); }}
      className={"workspace-dialog " + (drawer ? "drawer" : "palette")}>
      <div className="min-h-full space-y-5 p-5 sm:p-6">
        <div className="flex items-center justify-between gap-3">
          <h2 className="text-xl font-semibold tracking-tight">{title}</h2>
          <button aria-label="Close" className="rounded-full border border-slate-200 p-2" onClick={close}><X size={17}/></button>
        </div>
        {children}
      </div>
    </dialog>
  );
}
