import React, { useEffect, useRef, useState } from "react";
import { GripVertical } from "lucide-react";
import type { EditorComponent, StyleProperties } from "@/types/editor";
import { canvasElement } from "./canvasFrame";
import { type Placement, findComponent, isContainerNode, locate, moveTo } from "./tree";

/* Drag to move and resize on the frame canvas (spec 0017). Moves follow the page flow through
   `moveTo`; resize writes a percent width and a px height for the device being viewed. */

type Box = { top: number; left: number; width: number; height: number };
type Mark = { placement: Placement; box: Box; edge: "top" | "bottom" | "inside" };
type Guide = { x: number; top: number; height: number; label: string };
type Edge = "e" | "s" | "se";

const SNAP_PX = 6;
const STOPS = [25, 100 / 3, 50, 200 / 3, 75, 100];
const FIXED_HEIGHT_TAGS = new Set(["img", "video", "iframe", "picture", "svg", "canvas"]);
const round = (n: number) => Math.round(n * 100) / 100;

export const CanvasHandles: React.FC<{
  frame: HTMLIFrameElement | null;
  components: EditorComponent[];
  selected: EditorComponent;
  box: Box;
  onMove: (id: string, to: Placement) => void;
  onResize: (id: string, patch: Partial<StyleProperties>) => void;
}> = ({ frame, components, selected, box, onMove, onResize }) => {
  const [mode, setMode] = useState<"move" | Edge | null>(null);
  const [mark, setMark] = useState<Mark | null>(null);
  const [live, setLive] = useState<Box | null>(null);
  const [guide, setGuide] = useState<Guide | null>(null);
  const latest = useRef({ components, selected, onMove, onResize });
  latest.current = { components, selected, onMove, onResize };
  const cleanup = useRef<(() => void) | null>(null);
  useEffect(() => () => cleanup.current?.(), []);

  const toFrame = (e: PointerEvent | React.PointerEvent) => {
    const r = frame!.getBoundingClientRect();
    return { x: e.clientX - r.left, y: e.clientY - r.top };
  };

  /** Where the dragged element would land under a frame point, or null when it can't go there (AC-1). */
  const placementAt = (x: number, y: number): Mark | null => {
    const { components: comps, selected: moving } = latest.current;
    const doc = frame?.contentDocument;
    const id = doc?.elementFromPoint(x, y)?.closest("[data-editor-id]")?.getAttribute("data-editor-id") ?? null;
    if (!id || id === moving.id) return null;
    const node = findComponent(comps, id);
    const loc = locate(comps, id);
    const el = canvasElement(id);
    if (!node || !loc || !el) return null;
    const r = el.getBoundingClientRect();
    const b = { top: r.top, left: r.left, width: r.width, height: r.height };
    const ratio = (y - b.top) / Math.max(b.height, 1);
    let m: Mark = isContainerNode(node) && ratio > 0.25 && ratio < 0.75
      ? { placement: { parentId: id, index: node.children.length }, box: b, edge: "inside" }
      : { placement: { parentId: loc.parentId, index: loc.index + (ratio >= 0.5 ? 1 : 0) }, box: b, edge: ratio >= 0.5 ? "bottom" : "top" };
    // `moveTo` removes first, so a later slot in the same parent shifts down by one.
    const from = locate(comps, moving.id);
    if (from && from.parentId === m.placement.parentId && from.index < m.placement.index) m = { ...m, placement: { ...m.placement, index: m.placement.index - 1 } };
    if (from && from.parentId === m.placement.parentId && from.index === m.placement.index) return null;
    return moveTo(comps, moving.id, m.placement.parentId, m.placement.index) === comps ? null : m;
  };

  const start = (kind: "move" | Edge) => (e: React.PointerEvent) => {
    if (!frame || e.button !== 0) return;
    e.preventDefault();
    e.stopPropagation();
    const el = canvasElement(selected.id) as HTMLElement | null;
    if (!el) return;
    const origin = toFrame(e);
    const startBox = { ...box };
    const parent = el.parentElement;
    const ps = parent ? frame.contentWindow!.getComputedStyle(parent) : null;
    const pr = parent?.getBoundingClientRect();
    const padL = ps ? parseFloat(ps.paddingLeft) || 0 : 0;
    const padR = ps ? parseFloat(ps.paddingRight) || 0 : 0;
    const parentLeft = pr ? pr.left + padL : 0;
    const parentWidth = pr ? Math.max(pr.width - padL - padR, 1) : frame.clientWidth;
    // Snap targets in px: the percent stops, then sibling widths.
    const targets = STOPS.map(p => ({ w: parentWidth * p / 100, label: `${Math.round(p)}%` }));
    for (const sib of Array.from(parent?.children ?? [])) {
      if (sib === el || !sib.hasAttribute("data-editor-id")) continue;
      const w = sib.getBoundingClientRect().width;
      if (w > 0) targets.push({ w, label: `${Math.round(w / parentWidth * 100)}% · same as sibling` });
    }
    const prevWidth = el.style.getPropertyValue("width");
    const prevHeight = el.style.getPropertyValue("height");
    let result: { width?: number; height?: number } = {};
    let target: Mark | null = null;
    setMode(kind);

    const restore = () => {
      el.style.removeProperty("width"); el.style.removeProperty("height");
      if (prevWidth) el.style.setProperty("width", prevWidth);
      if (prevHeight) el.style.setProperty("height", prevHeight);
    };
    const move = (ev: PointerEvent) => {
      const p = toFrame(ev);
      if (kind === "move") { target = placementAt(p.x, p.y); setMark(target); return; }
      const next = { ...startBox };
      if (kind !== "s") {
        let w = Math.max(20, startBox.width + p.x - origin.x);
        const hit = targets.find(t => Math.abs(t.w - w) <= SNAP_PX);
        if (hit) w = hit.w;
        next.width = w;
        result.width = w;
        setGuide({ x: parentLeft + w, top: pr?.top ?? 0, height: pr?.height ?? frame.clientHeight, label: hit ? hit.label : `${Math.round(w / parentWidth * 100)}%` });
        el.style.setProperty("width", `${w}px`, "important");
      }
      if (kind !== "e") {
        const h = Math.max(10, startBox.height + p.y - origin.y);
        next.height = h;
        result.height = h;
        el.style.setProperty("height", `${h}px`, "important");
      }
      setLive(next);
    };
    const end = (commit: boolean) => {
      cleanup.current?.();
      const { selected: comp, onMove: moveFn, onResize: resizeFn } = latest.current;
      if (kind === "move") { if (commit && target) moveFn(comp.id, target.placement); return; }
      restore();
      if (!commit || (result.width === undefined && result.height === undefined)) return;
      const patch: Partial<StyleProperties> = {};
      if (result.width !== undefined) {
        patch.width = `${round(Math.min(result.width / parentWidth * 100, 100))}%`;
        patch.maxWidth = "100%";
      }
      if (result.height !== undefined) {
        const tag = comp.type === "element" ? (comp.tag ?? "") : comp.type === "image" ? "img" : "";
        patch[FIXED_HEIGHT_TAGS.has(tag) ? "height" : "minHeight"] = `${Math.round(result.height)}px`;
      }
      resizeFn(comp.id, patch);
    };
    const up = () => end(true);
    const key = (ev: KeyboardEvent) => { if (ev.key === "Escape") { ev.preventDefault(); end(false); } };
    window.addEventListener("pointermove", move);
    window.addEventListener("pointerup", up);
    window.addEventListener("keydown", key, true);
    cleanup.current = () => {
      window.removeEventListener("pointermove", move);
      window.removeEventListener("pointerup", up);
      window.removeEventListener("keydown", key, true);
      cleanup.current = null;
      setMode(null); setMark(null); setLive(null); setGuide(null);
    };
  };

  const b = live ?? box;
  const handle = "absolute w-2.5 h-2.5 bg-white border-2 border-purple-500 rounded-sm pointer-events-auto";
  return (
    <>
      {/* While dragging, a cover keeps every pointer event in this document, even over the frame. */}
      {mode && <div className="absolute inset-0 pointer-events-auto" style={{ cursor: mode === "move" ? "grabbing" : mode === "e" ? "ew-resize" : mode === "s" ? "ns-resize" : "nwse-resize" }} />}
      <div className="absolute" style={b}>
        <button type="button" aria-label="Drag to move" title="Drag to move"
          onPointerDown={start("move")}
          className="absolute left-0.5 bottom-0.5 p-0.5 rounded bg-purple-600 text-white cursor-grab pointer-events-auto">
          <GripVertical className="w-3.5 h-3.5" />
        </button>
        <span aria-label="Resize width" className={`${handle} cursor-ew-resize`} style={{ right: 0, top: "50%", marginTop: -5 }} onPointerDown={start("e")} />
        <span aria-label="Resize height" className={`${handle} cursor-ns-resize`} style={{ bottom: 0, left: "50%", marginLeft: -5 }} onPointerDown={start("s")} />
        <span aria-label="Resize" className={`${handle} cursor-nwse-resize`} style={{ right: 0, bottom: 0 }} onPointerDown={start("se")} />
        {live && <span className="absolute bottom-3 right-3 px-1.5 py-0.5 rounded bg-purple-600 text-[10px] text-white whitespace-nowrap">{Math.round(live.width)} × {Math.round(live.height)}</span>}
      </div>
      {guide && (
        <>
          <div className="absolute border-l border-dashed border-pink-500" style={{ left: guide.x, top: guide.top, height: guide.height }} />
          <span className="absolute px-1.5 py-0.5 rounded bg-pink-500 text-[10px] text-white whitespace-nowrap" style={{ left: guide.x + 4, top: guide.top + 4 }}>{guide.label}</span>
        </>
      )}
      {mark && (mark.edge === "inside"
        ? <div className="absolute outline outline-2 outline-purple-400 bg-purple-500/10" style={mark.box} />
        : <div className="absolute h-0.5 bg-purple-500" style={{ left: mark.box.left, width: mark.box.width, top: mark.edge === "bottom" ? mark.box.top + mark.box.height : mark.box.top }} />)}
    </>
  );
};
