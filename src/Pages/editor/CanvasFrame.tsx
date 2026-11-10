import React, { useEffect, useLayoutEffect, useRef, useState } from "react";
import { Link2, Sparkles } from "lucide-react";
import type { ComponentType, EditorComponent } from "@/types/editor";
import { cleanMarkup, elementKind } from "@/lib/siteStyles";
import { hasOwnLink } from "@/lib/links";
import { COMPONENT_LABELS, defaultProps } from "./constants";
import { canvasElement, setCanvasFrame, syncFrame } from "./canvasFrame";
import { type Placement, findComponent, isContainerNode, locate, moveAllowed } from "./tree";

type Box = { top: number; left: number; width: number; height: number };
type DropMark = { placement: Placement; box: Box; edge: "top" | "bottom" | "inside" | "end" };

const boxOf = (el: Element | null): Box | null => {
  if (!el) return null;
  const r = el.getBoundingClientRect();
  return { top: r.top, left: r.left, width: r.width, height: r.height };
};

const labelOf = (c: EditorComponent) => c.type === "element" ? (c.tag ?? "element") : (COMPONENT_LABELS[c.type] || c.type);

/* The site as it publishes, in a frame where its scripts never run, with selection drawn above it (AC-6, AC-7). */
export const CanvasFrame: React.FC<{
  html: string;
  components: EditorComponent[];
  selectedId: string | null;
  onSelect: (id: string | null) => void;
  onUpdate: (comp: EditorComponent) => void;
  onDropNew: (type: ComponentType, at: Placement) => void;
}> = ({ html, components, selectedId, onSelect, onUpdate, onDropNew }) => {
  const frameRef = useRef<HTMLIFrameElement>(null);
  const [firstHtml] = useState(html);
  const [ready, setReady] = useState(false);
  const [hoverId, setHoverId] = useState<string | null>(null);
  const [drop, setDrop] = useState<DropMark | null>(null);
  const [boxes, setBoxes] = useState<{ selected: Box | null; hover: Box | null }>({ selected: null, hover: null });
  const [tick, setTick] = useState(0);
  const editing = useRef<{ el: HTMLElement; id: string; original: string } | null>(null);
  const latest = useRef({ components, onSelect, onUpdate, onDropNew });
  latest.current = { components, onSelect, onUpdate, onDropNew };

  useEffect(() => () => setCanvasFrame(null), []);

  // Every load wires the frame once; its handlers read the latest props through a ref.
  const handleLoad = () => {
    const frame = frameRef.current;
    const doc = frame?.contentDocument;
    if (!frame || !doc) return;
    setCanvasFrame(frame);
    const remeasure = () => setTick(t => t + 1);
    const idAt = (target: EventTarget | null) => (target as Element | null)?.closest?.("[data-editor-id]")?.getAttribute("data-editor-id") ?? null;

    const finishEdit = (save: boolean) => {
      const edit = editing.current;
      if (!edit) return;
      editing.current = null;
      edit.el.removeAttribute("contenteditable");
      if (save) {
        const node = findComponent(latest.current.components, edit.id);
        const next = cleanMarkup(edit.el.innerHTML, "inline");
        if (node && next !== node.props.html) latest.current.onUpdate({ ...node, props: { ...node.props, html: next } });
      } else edit.el.innerHTML = edit.original;
      edit.el.blur();
      // Focus returns to the editor, so its keyboard shortcuts keep working.
      window.focus();
    };

    const startEdit = (id: string, el: HTMLElement) => {
      el.setAttribute("contenteditable", "true");
      editing.current = { el, id, original: el.innerHTML };
      el.focus();
      const selection = doc.getSelection();
      selection?.selectAllChildren(el);
      selection?.collapseToEnd();
    };

    const insideEdit = (target: EventTarget | null) => !!editing.current && editing.current.el.contains(target as Node);

    // Keeping the press from landing keeps focus in the editor, and stops fields and menus opening.
    doc.addEventListener("mousedown", e => {
      if (insideEdit(e.target)) return;
      finishEdit(true);
      e.preventDefault();
    }, true);
    doc.addEventListener("click", e => {
      if (insideEdit(e.target)) return;
      e.preventDefault();
      e.stopPropagation();
      latest.current.onSelect(idAt(e.target));
    }, true);
    doc.addEventListener("dblclick", e => {
      if (insideEdit(e.target)) return;
      e.preventDefault();
      const id = idAt(e.target);
      const node = id ? findComponent(latest.current.components, id) : null;
      if (!id || !node || node.type !== "element" || elementKind(node) !== "text") return;
      const el = canvasElement(id);
      if (el) startEdit(id, el as HTMLElement);
    }, true);
    doc.addEventListener("submit", e => e.preventDefault(), true);
    doc.addEventListener("focusout", e => { if (insideEdit(e.target)) finishEdit(true); }, true);
    doc.addEventListener("keydown", e => {
      if (!editing.current) return;
      if (e.key === "Enter") { e.preventDefault(); finishEdit(true); }
      if (e.key === "Escape") { e.preventDefault(); finishEdit(false); }
    }, true);
    // Pasted text arrives plain, so outside formatting never gets in.
    doc.addEventListener("paste", e => {
      if (!insideEdit(e.target)) return;
      e.preventDefault();
      doc.execCommand("insertText", false, e.clipboardData?.getData("text/plain") ?? "");
    }, true);
    doc.addEventListener("mousemove", e => setHoverId(idAt(e.target)), true);
    doc.documentElement.addEventListener("mouseleave", () => setHoverId(null));
    doc.addEventListener("scroll", remeasure, true);

    // New components dropped from the Add tab: over the middle of a box goes inside it, else beside the element.
    const placementAt = (e: DragEvent): DropMark | null => {
      const { components: comps } = latest.current;
      const id = idAt(e.target);
      const node = id ? findComponent(comps, id) : null;
      const end: DropMark = { placement: { parentId: null, index: comps.length }, box: { top: 0, left: 0, width: doc.documentElement.clientWidth, height: 0 }, edge: "end" };
      if (!id || !node) return end;
      const box = boxOf(canvasElement(id));
      const loc = locate(comps, id);
      if (!box || !loc) return end;
      const ratio = (e.clientY - box.top) / Math.max(box.height, 1);
      if (isContainerNode(node) && ratio > 0.25 && ratio < 0.75) return { placement: { parentId: id, index: node.children.length }, box, edge: "inside" };
      return { placement: { parentId: loc.parentId, index: loc.index + (ratio >= 0.5 ? 1 : 0) }, box, edge: ratio >= 0.5 ? "bottom" : "top" };
    };
    const allowedHere = (at: Placement) => {
      const parent = at.parentId ? findComponent(latest.current.components, at.parentId) : null;
      return moveAllowed({ type: "container" } as EditorComponent, null, parent);
    };
    doc.addEventListener("dragover", e => {
      const mark = placementAt(e);
      if (!mark || !allowedHere(mark.placement)) { setDrop(null); return; }
      e.preventDefault();
      setDrop(mark);
    }, true);
    doc.documentElement.addEventListener("dragleave", e => { if (!e.relatedTarget) setDrop(null); });
    doc.addEventListener("drop", e => {
      e.preventDefault();
      setDrop(null);
      const type = e.dataTransfer?.getData("text/plain") ?? "";
      const mark = placementAt(e);
      if (mark && type in defaultProps && allowedHere(mark.placement)) latest.current.onDropNew(type as ComponentType, mark.placement);
    }, true);

    const observer = new ResizeObserver(remeasure);
    observer.observe(frame);
    observer.observe(doc.documentElement);
    setReady(true);
  };

  useEffect(() => {
    const doc = frameRef.current?.contentDocument;
    if (ready && doc) syncFrame(doc, html, editing.current?.el ?? null);
  }, [html, ready]);

  useLayoutEffect(() => {
    if (!ready) return;
    setBoxes({
      selected: selectedId ? boxOf(canvasElement(selectedId)) : null,
      hover: hoverId && hoverId !== selectedId ? boxOf(canvasElement(hoverId)) : null,
    });
  }, [ready, selectedId, hoverId, html, tick]);

  const selected = selectedId ? findComponent(components, selectedId) : null;
  const hovered = hoverId ? findComponent(components, hoverId) : null;
  const chip = "absolute left-0 top-0 px-1.5 py-0.5 text-[9px] font-medium text-white bg-purple-600 rounded-br";

  return (
    <div className="relative w-full h-full" onClick={e => e.stopPropagation()}>
      <iframe ref={frameRef} title="Site canvas" srcDoc={firstHtml} sandbox="allow-same-origin" onLoad={handleLoad} className="w-full h-full border-0 bg-white" />
      <div aria-hidden className="absolute inset-0 overflow-hidden pointer-events-none">
        {boxes.hover && (
          <div className="absolute outline outline-1 outline-purple-400/60" style={boxes.hover}>
            {hovered && <span className={chip}>{labelOf(hovered)}</span>}
          </div>
        )}
        {boxes.selected && (
          <div className="absolute outline outline-2 outline-purple-500" style={boxes.selected}>
            {selected && <span className={chip}>{labelOf(selected)}</span>}
            <div className="absolute top-1 right-1 flex gap-1">
              {selected && hasOwnLink(selected) && <span className="p-0.5 rounded bg-purple-600/90 text-white"><Link2 className="w-2.5 h-2.5" /></span>}
              {selected?.animation && <span className="p-0.5 rounded bg-purple-600/90 text-white"><Sparkles className="w-2.5 h-2.5" /></span>}
            </div>
          </div>
        )}
        {drop && (drop.edge === "inside"
          ? <div className="absolute outline outline-2 outline-purple-400 bg-purple-500/10" style={drop.box} />
          : <div className="absolute h-0.5 bg-purple-500" style={{ left: drop.box.left, width: drop.box.width, top: drop.edge === "bottom" ? drop.box.top + drop.box.height : drop.box.top }} />)}
      </div>
    </div>
  );
};
