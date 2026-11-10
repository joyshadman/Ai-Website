import React, { useState, useEffect } from "react";
import { ArrowUpToLine, ArrowUp, ArrowDown, Copy, Trash2 } from "lucide-react";
import { canvasDocument, canvasRect } from "./canvasFrame";

export const crumbText = (text: string) => text.length > 16 ? `${text.slice(0, 15)}…` : text;

/* ===================================================================
   SELECTION TOOLBAR: a fixed overlay, so element styles never touch it (AC-2)
   =================================================================== */
export const SelectionToolbar: React.FC<{
  targetId: string; scrollEl: HTMLElement | null; watch: unknown;
  canParent: boolean; canUp: boolean; canDown: boolean;
  onParent: () => void; onUp: () => void; onDown: () => void; onDuplicate: () => void; onDelete: () => void;
}> = ({ targetId, scrollEl, watch, canParent, canUp, canDown, onParent, onUp, onDown, onDuplicate, onDelete }) => {
  const [pos, setPos] = useState<{ top: number; left: number; above: boolean } | null>(null);
  useEffect(() => {
    const place = () => {
      const r = canvasRect(targetId);
      if (!r || !scrollEl) return setPos(null);
      const view = scrollEl.getBoundingClientRect();
      if (r.bottom < view.top || r.top > view.bottom) return setPos(null);
      const above = r.top - 30 >= view.top;
      setPos({ top: above ? r.top - 4 : r.bottom + 4, left: Math.max(r.right, view.left + 140), above });
    };
    place();
    scrollEl?.addEventListener("scroll", place, { passive: true });
    const frameDoc = canvasDocument();
    frameDoc?.addEventListener("scroll", place, true);
    window.addEventListener("resize", place);
    // Device switches and content changes resize the canvas.
    const canvas = scrollEl?.querySelector(".editor-canvas");
    const observer = canvas ? new ResizeObserver(place) : null;
    if (canvas) observer?.observe(canvas);
    return () => { scrollEl?.removeEventListener("scroll", place); frameDoc?.removeEventListener("scroll", place, true); window.removeEventListener("resize", place); observer?.disconnect(); };
  }, [targetId, scrollEl, watch]);
  if (!pos) return null;
  const actions = [
    { title: "Select parent (Esc)", icon: <ArrowUpToLine className="w-3 h-3" />, onClick: onParent, enabled: canParent },
    { title: "Move up (Alt+Up)", icon: <ArrowUp className="w-3 h-3" />, onClick: onUp, enabled: canUp },
    { title: "Move down (Alt+Down)", icon: <ArrowDown className="w-3 h-3" />, onClick: onDown, enabled: canDown },
    { title: "Duplicate (Ctrl+D)", icon: <Copy className="w-3 h-3" />, onClick: onDuplicate, enabled: true },
    { title: "Delete (Del)", icon: <Trash2 className="w-3 h-3" />, onClick: onDelete, enabled: true },
  ];
  return (
    <div className="fixed z-40 flex items-center gap-0.5 bg-purple-600 rounded-md px-0.5 py-0.5 shadow-lg shadow-black/40"
      style={{ top: pos.top, left: pos.left, transform: `translate(-100%, ${pos.above ? "-100%" : "0"})` }}
      onPointerDown={e => e.stopPropagation()} onClick={e => e.stopPropagation()}>
      {actions.map(a => (
        <button key={a.title} type="button" title={a.title} aria-label={a.title} disabled={!a.enabled}
          onPointerDown={e => e.stopPropagation()}
          onClick={e => { e.stopPropagation(); a.onClick(); }}
          className="p-1 rounded text-white hover:bg-white/20 disabled:opacity-35 disabled:hover:bg-transparent transition-colors">
          {a.icon}
        </button>
      ))}
    </div>
  );
};
