import React, { useEffect, useLayoutEffect, useRef, useState } from "react";
import { SITE_CANVAS } from "./constants";
import { Link2, Sparkles } from "lucide-react";
import type { ComponentType, EditorComponent, ElementLink, Page, StyleProperties } from "@/types/editor";
import { CanvasHandles } from "./CanvasHandles";
import { cleanMarkup, elementKind } from "@/lib/siteStyles";
import { cleanDownloadName, collectAnchors, hasOwnLink, linkFromHref, normalizeUrl, walkComponents } from "@/lib/links";
import { COMPONENT_LABELS, defaultProps } from "./constants";
import { canvasElement, registerCanvasEdit, scriptFreeHtml, setCanvasFrame, syncFrame } from "./canvasFrame";
import { type Placement, findComponent, isContainerNode, locate, moveAllowed } from "./tree";
import { type FormatBarState, type LinkDraft, CanvasFormatBar } from "./CanvasFormatBar";
import type { ChooseFile, SectionTarget } from "./elementEditors";

type Box = { top: number; left: number; width: number; height: number };
type DropMark = { placement: Placement; box: Box; edge: "top" | "bottom" | "inside" | "end" };

/** One typing session on one text block (spec 0015). */
type EditSession = {
  el: HTMLElement;
  id: string;
  original: string;
  /** Section targets that get an anchor when this edit saves (AC-8). */
  anchors: SectionTarget[];
  /** The link popover is open: focus loss and outside clicks don't end the edit (AC-7). */
  linking: boolean;
  range: Range | null;
  linkEl: HTMLAnchorElement | null;
};

/** The temporary address `createLink` writes before the real attributes go on (spec 0015). */
const LINK_MARKER = "#apx-link-pending";
const LINK_ATTRS = ["href", "target", "rel", "download", "data-link-page", "data-link-section"];
const CLEARED_TAGS = "b, i, u, s, strong, em, span[style]";

const boxOf = (el: Element | null): Box | null => {
  if (!el) return null;
  const r = el.getBoundingClientRect();
  return { top: r.top, left: r.left, width: r.width, height: r.height };
};

const labelOf = (c: EditorComponent) => c.type === "element" ? (c.tag ?? "element") : (COMPONENT_LABELS[c.type] || c.type);

const isTextBlock = (node: EditorComponent | null): node is EditorComponent => !!node && node.type === "element" && elementKind(node) === "text" && node.tag !== "#text";

/** Replaces an element with its own children. */
function unwrap(el: Element) {
  const parent = el.parentNode;
  if (!parent) return;
  while (el.firstChild) parent.insertBefore(el.firstChild, el);
  parent.removeChild(el);
}

/** AC-11: markup with no text and nothing but `br` saves as empty. */
function blankIfEmpty(html: string): string {
  const rest = html.replace(/<br\s*\/?>/gi, "");
  if (rest.includes("<")) return html;
  return rest.replace(/&nbsp;|&#160;| /g, " ").trim() === "" ? "" : html;
}

/** The caret at a point, from whichever API the browser has, only when it falls inside `el` (AC-2). */
function caretAt(doc: Document, x: number, y: number, el: HTMLElement): Range | null {
  const d = doc as Document & {
    caretPositionFromPoint?: (x: number, y: number) => { offsetNode: Node; offset: number } | null;
    caretRangeFromPoint?: (x: number, y: number) => Range | null;
  };
  let range: Range | null = null;
  if (typeof d.caretPositionFromPoint === "function") {
    const pos = d.caretPositionFromPoint(x, y);
    if (pos) { range = doc.createRange(); range.setStart(pos.offsetNode, pos.offset); range.collapse(true); }
  } else if (typeof d.caretRangeFromPoint === "function") range = d.caretRangeFromPoint(x, y);
  return range && el.contains(range.startContainer) ? range : null;
}

/** The `<a>` holding `node`, without leaving the edited element. */
function linkAround(node: Node | null, root: HTMLElement): HTMLAnchorElement | null {
  let at: Node | null = node;
  while (at && at !== root) {
    if (at.nodeType === 1 && (at as Element).tagName === "A") return at as HTMLAnchorElement;
    at = at.parentNode;
  }
  return null;
}

/** Writes a chosen link onto an `<a>` (AC-8): ids for pages and sections, never a slug or anchor. */
function setLinkAttrs(a: Element, link: ElementLink) {
  for (const name of LINK_ATTRS) a.removeAttribute(name);
  if (link.kind === "url") {
    const url = normalizeUrl(link.url ?? "");
    if (url) a.setAttribute("href", url);
  } else if (link.kind === "file") {
    const url = link.url ?? "";
    a.setAttribute("href", url);
    a.setAttribute("download", cleanDownloadName(link.fileName, url));
  } else if (link.kind === "page") a.setAttribute("data-link-page", link.pageId ?? "");
  else {
    a.setAttribute("data-link-section", link.targetId ?? "");
    a.setAttribute("data-link-page", link.pageId ?? "");
  }
  if (link.newTab && link.kind !== "file") {
    a.setAttribute("target", "_blank");
    a.setAttribute("rel", "noopener noreferrer");
  }
}

/* The site as it publishes, in a frame where its scripts never run, with selection drawn above it (spec 0013 AC-6, AC-7),
   and typing in place with a format bar, links, and image swaps (spec 0015). */
export const CanvasFrame: React.FC<{
  html: string;
  components: EditorComponent[];
  pages: Page[];
  selectedId: string | null;
  onSelect: (id: string | null) => void;
  /** One save per typing session, with any section anchors it needs (AC-6, AC-8). */
  onTextSave: (id: string, html: string, pendingAnchors: SectionTarget[]) => void;
  onDropNew: (type: ComponentType, at: Placement) => void;
  /** Ctrl/Cmd+S pressed while typing, after the edit is saved (AC-13). */
  onSave: () => void;
  onImageSwap: (id: string) => void;
  onChooseFile?: ChooseFile;
  onTypingChange: (typing: boolean) => void;
  /** Drag and resize (spec 0017). */
  onMove: (id: string, to: Placement) => void;
  onResize: (id: string, patch: Partial<StyleProperties>) => void;
}> = ({ html, components, pages, selectedId, onSelect, onTextSave, onDropNew, onSave, onImageSwap, onChooseFile, onTypingChange, onMove, onResize }) => {
  const frameRef = useRef<HTMLIFrameElement>(null);
  const [firstHtml] = useState(() => scriptFreeHtml(html));
  const [ready, setReady] = useState(false);
  const [hoverId, setHoverId] = useState<string | null>(null);
  const [drop, setDrop] = useState<DropMark | null>(null);
  const [boxes, setBoxes] = useState<{ selected: Box | null; hover: Box | null }>({ selected: null, hover: null });
  const [tick, setTick] = useState(0);
  const [typingId, setTypingId] = useState<string | null>(null);
  const [bar, setBar] = useState<FormatBarState | null>(null);
  const [barTick, setBarTick] = useState(0);
  const [linking, setLinking] = useState<{ initial: ElementLink | undefined } | null>(null);
  const editing = useRef<EditSession | null>(null);
  const latest = useRef({ components, pages, selectedId, onSelect, onTextSave, onDropNew, onSave, onImageSwap, onTypingChange });
  latest.current = { components, pages, selectedId, onSelect, onTextSave, onDropNew, onSave, onImageSwap, onTypingChange };
  // Commands the format bar calls, wired to the frame's document on load.
  const commands = useRef<{ bold: () => void; italic: () => void; clear: () => void; openLink: () => void; closeLink: (draft: LinkDraft | null) => void } | null>(null);

  useEffect(() => () => { setCanvasFrame(null); registerCanvasEdit(null); }, []);

  // Every load wires the frame once; its handlers read the latest props through a ref.
  const handleLoad = () => {
    const frame = frameRef.current;
    const doc = frame?.contentDocument;
    if (!frame || !doc) return;
    setCanvasFrame(frame);
    const remeasure = () => setTick(t => t + 1);
    const refreshBar = () => setBarTick(t => t + 1);
    const idAt = (target: EventTarget | null) => (target as Element | null)?.closest?.("[data-editor-id]")?.getAttribute("data-editor-id") ?? null;
    const exec = (command: string, value?: string): boolean => { try { return doc.execCommand(command, false, value); } catch { return false; } };

    const finishEdit = (save: boolean): boolean => {
      const edit = editing.current;
      if (!edit) return false;
      editing.current = null;
      setLinking(null);
      setTypingId(null);
      latest.current.onTypingChange(false);
      edit.el.removeAttribute("contenteditable");
      if (save) {
        // A link the popover never finished can't be stored.
        edit.el.querySelectorAll(`a[href="${LINK_MARKER}"]`).forEach(unwrap);
        const node = findComponent(latest.current.components, edit.id);
        const next = blankIfEmpty(cleanMarkup(edit.el.innerHTML, "inline"));
        if (node && (next !== node.props.html || edit.anchors.length > 0)) latest.current.onTextSave(edit.id, next, edit.anchors);
      } else edit.el.innerHTML = edit.original;
      edit.el.blur();
      // Focus returns to the editor, so its keyboard shortcuts keep working.
      window.focus();
      return true;
    };
    registerCanvasEdit(() => finishEdit(true));

    const startEdit = (id: string, el: HTMLElement, point?: { x: number; y: number }, word = false) => {
      if (editing.current) finishEdit(true);
      el.setAttribute("contenteditable", "true");
      editing.current = { el, id, original: el.innerHTML, anchors: [], linking: false, range: null, linkEl: null };
      el.focus();
      // Bold and italic write tags, never style spans.
      exec("styleWithCSS", "false");
      const selection = doc.getSelection();
      const caret = point ? caretAt(doc, point.x, point.y, el) : null;
      if (selection && caret) {
        selection.removeAllRanges();
        selection.addRange(caret);
        if (word) {
          const modify = (selection as Selection & { modify?: (a: string, d: string, g: string) => void }).modify;
          if (modify) { modify.call(selection, "move", "backward", "word"); modify.call(selection, "extend", "forward", "word"); }
        }
      } else {
        selection?.selectAllChildren(el);
        selection?.collapseToEnd();
      }
      setTypingId(id);
      latest.current.onTypingChange(true);
      refreshBar();
    };

    const insideEdit = (target: EventTarget | null) => !!editing.current && editing.current.el.contains(target as Node);

    // Links (AC-7, AC-8): the popover edits a draft; nothing touches the text until Apply.
    const readLink = (a: HTMLAnchorElement): ElementLink | undefined => {
      const newTab = a.getAttribute("target") === "_blank";
      const section = a.getAttribute("data-link-section");
      const page = a.getAttribute("data-link-page");
      if (section) return { kind: "section", pageId: page ?? "", targetId: section, newTab };
      if (page) return { kind: "page", pageId: page, newTab };
      const { pages: all } = latest.current;
      const link = linkFromHref(a.getAttribute("href"), all, collectAnchors(all), a.getAttribute("download"));
      if (!link) return undefined;
      return link.kind === "file" ? link : { ...link, newTab };
    };

    const openLink = () => {
      const edit = editing.current;
      const selection = doc.getSelection();
      if (!edit || edit.linking || !selection || selection.rangeCount === 0) return;
      const range = selection.getRangeAt(0);
      if (!edit.el.contains(range.commonAncestorContainer)) return;
      const a = linkAround(range.startContainer, edit.el);
      if (range.collapsed && !a) return;
      edit.linking = true;
      edit.range = range.cloneRange();
      edit.linkEl = a;
      setLinking({ initial: a ? readLink(a) : undefined });
    };

    const closeLink = (draft: LinkDraft | null) => {
      const edit = editing.current;
      setLinking(null);
      if (!edit) return;
      edit.linking = false;
      edit.el.focus();
      const selection = doc.getSelection();
      if (selection && edit.range) { selection.removeAllRanges(); selection.addRange(edit.range); }
      if (draft && selection) {
        const existing = edit.linkEl && edit.el.contains(edit.linkEl) ? edit.linkEl : null;
        if (existing) {
          const whole = doc.createRange();
          whole.selectNodeContents(existing);
          selection.removeAllRanges();
          selection.addRange(whole);
        }
        if (!draft.link) {
          if (existing) exec("unlink");
        } else {
          exec("createLink", LINK_MARKER);
          edit.el.querySelectorAll(`a[href="${LINK_MARKER}"]`).forEach(a => setLinkAttrs(a, draft.link as ElementLink));
          if (draft.link.kind === "section" && draft.target) edit.anchors.push(draft.target);
        }
      }
      edit.range = null;
      edit.linkEl = null;
      refreshBar();
    };

    // Clear keeps links and meaning tags (sub, sup, code, mark, small, abbr); it removes looks only (AC-4).
    const clear = () => {
      const edit = editing.current;
      const selection = doc.getSelection();
      if (!edit || !selection || selection.rangeCount === 0) return;
      for (const command of ["bold", "italic", "underline", "strikeThrough"]) { let on = false; try { on = doc.queryCommandState(command); } catch { /* not supported */ } if (on) exec(command); }
      const range = selection.getRangeAt(0);
      edit.el.querySelectorAll(CLEARED_TAGS).forEach(el => { if (range.intersectsNode(el)) unwrap(el); });
      refreshBar();
    };

    commands.current = {
      bold: () => { exec("bold"); refreshBar(); },
      italic: () => { exec("italic"); refreshBar(); },
      clear,
      openLink,
      closeLink,
    };

    // Keeping the press from landing keeps focus in the editor, and stops fields and menus opening.
    doc.addEventListener("mousedown", e => {
      if (insideEdit(e.target)) return;
      e.preventDefault();
      if (editing.current?.linking) return;
      finishEdit(true);
    }, true);
    doc.addEventListener("click", e => {
      if (insideEdit(e.target)) return;
      e.preventDefault();
      e.stopPropagation();
      if (editing.current?.linking) return;
      const id = idAt(e.target);
      const node = id ? findComponent(latest.current.components, id) : null;
      const el = id ? canvasElement(id) as HTMLElement | null : null;
      // A second click on a selected text block types where it lands; a double click picks the word (AC-2).
      if (id && el && isTextBlock(node) && (id === latest.current.selectedId || e.detail >= 2)) {
        startEdit(id, el, { x: e.clientX, y: e.clientY }, e.detail >= 2);
        return;
      }
      latest.current.onSelect(id);
    }, true);
    doc.addEventListener("dblclick", e => {
      if (insideEdit(e.target)) return;
      e.preventDefault();
      if (editing.current?.linking) return;
      const id = idAt(e.target);
      const node = id ? findComponent(latest.current.components, id) : null;
      if (!id || !node || node.type !== "element") return;
      if (elementKind(node) === "image") { latest.current.onSelect(id); latest.current.onImageSwap(id); return; }
      const el = canvasElement(id);
      if (isTextBlock(node) && el && !editing.current) startEdit(id, el as HTMLElement, { x: e.clientX, y: e.clientY }, true);
    }, true);
    doc.addEventListener("submit", e => e.preventDefault(), true);
    doc.addEventListener("focusout", e => { if (insideEdit(e.target) && !editing.current?.linking) finishEdit(true); }, true);
    doc.addEventListener("keydown", e => {
      const edit = editing.current;
      if (!edit) return;
      const mod = e.ctrlKey || e.metaKey;
      const key = e.key.toLowerCase();
      const own = () => { e.preventDefault(); e.stopPropagation(); };
      // Ctrl/Cmd+Z stays with the browser, so undo inside the text is native (AC-6).
      if (mod && key === "b") { own(); commands.current?.bold(); return; }
      if (mod && key === "i") { own(); commands.current?.italic(); return; }
      if (mod && key === "k") { own(); openLink(); return; }
      if (mod && key === "s") { own(); finishEdit(true); latest.current.onSave(); return; }
      if (e.key === "Enter" && e.shiftKey) { e.preventDefault(); if (!exec("insertLineBreak")) exec("insertHTML", "<br>"); return; }
      if (e.key === "Enter") { e.preventDefault(); finishEdit(true); return; }
      if (e.key === "Escape") { e.preventDefault(); finishEdit(false); }
    }, true);
    // Pasted text arrives plain, so outside formatting never gets in.
    doc.addEventListener("paste", e => {
      if (!insideEdit(e.target)) return;
      e.preventDefault();
      exec("insertText", e.clipboardData?.getData("text/plain") ?? "");
    }, true);
    doc.addEventListener("selectionchange", () => { if (editing.current) refreshBar(); });
    doc.addEventListener("input", () => { if (editing.current) refreshBar(); }, true);
    doc.addEventListener("mousemove", e => setHoverId(idAt(e.target)), true);
    doc.documentElement.addEventListener("mouseleave", () => setHoverId(null));
    doc.addEventListener("scroll", () => { remeasure(); if (editing.current) refreshBar(); }, true);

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

  // AC-11: empty text blocks show a hint on the canvas only, so they stay visible and clickable.
  useEffect(() => {
    const doc = frameRef.current?.contentDocument;
    if (!ready || !doc) return;
    const ids: string[] = [];
    walkComponents(components, c => { if (isTextBlock(c) && c.props.html === "") ids.push(c.id); });
    let sheet = doc.head.querySelector("style[data-apexium-editor-hint]");
    if (!sheet) {
      sheet = doc.createElement("style");
      sheet.setAttribute("data-apexium-editor-hint", "");
      doc.head.appendChild(sheet);
    }
    const selector = ids.map(id => `[data-editor-id="${CSS.escape(id)}"]:empty::before`).join(",");
    sheet.textContent = selector ? `${selector}{content:"Empty text";opacity:.4;font-style:italic;pointer-events:none}` : "";
  }, [components, ready]);

  useLayoutEffect(() => {
    if (!ready) return;
    setBoxes({
      selected: selectedId ? boxOf(canvasElement(selectedId)) : null,
      hover: hoverId && hoverId !== selectedId ? boxOf(canvasElement(hoverId)) : null,
    });
  }, [ready, selectedId, hoverId, html, tick]);

  // The format bar follows the selection while typing (AC-3).
  useLayoutEffect(() => {
    const edit = editing.current;
    const frame = frameRef.current;
    const doc = frame?.contentDocument;
    if (!typingId || !edit || !frame || !doc) { setBar(null); return; }
    const selection = doc.getSelection();
    const range = selection && selection.rangeCount > 0 && edit.el.contains(selection.getRangeAt(0).commonAncestorContainer) ? selection.getRangeAt(0) : null;
    const rects = range ? range.getClientRects() : null;
    const r = rects && rects.length > 0 ? rects[0] : edit.el.getBoundingClientRect();
    const f = frame.getBoundingClientRect();
    const inLink = range ? !!linkAround(range.startContainer, edit.el) : false;
    const state = (command: string) => { try { return doc.queryCommandState(command); } catch { return false; } };
    setBar({
      top: f.top + Math.max(r.top, 0),
      bottom: f.top + Math.min(r.bottom, f.height),
      left: f.left + r.left,
      bold: state("bold"),
      italic: state("italic"),
      canLink: !!range && (!range.collapsed || inLink),
    });
  }, [typingId, barTick, tick]);

  const selected = selectedId ? findComponent(components, selectedId) : null;
  const hovered = hoverId ? findComponent(components, hoverId) : null;
  const chip = "absolute left-0 top-0 px-1.5 py-0.5 text-[10px] font-medium text-on-accent bg-accent rounded-br";

  return (
    <div className="relative w-full h-full" onClick={e => e.stopPropagation()}>
      <iframe ref={frameRef} title="Site canvas" srcDoc={firstHtml} sandbox="allow-same-origin" onLoad={handleLoad} className="w-full h-full border-0" style={{ background: SITE_CANVAS }} />
      <div aria-hidden className="absolute inset-0 overflow-hidden pointer-events-none">
        {boxes.hover && (
          <div className="absolute outline outline-1 outline-accent-text" style={boxes.hover}>
            {hovered && <span className={chip}>{labelOf(hovered)}</span>}
          </div>
        )}
        {boxes.selected && (
          <div className="absolute outline outline-2 outline-accent-text" style={boxes.selected}>
            {selected && <span className={chip}>{labelOf(selected)}</span>}
            <div className="absolute top-1 right-1 flex gap-1">
              {selected && hasOwnLink(selected) && <span className="p-0.5 rounded bg-accent text-on-accent"><Link2 className="w-2.5 h-2.5" /></span>}
              {selected?.animation && <span className="p-0.5 rounded bg-accent text-on-accent"><Sparkles className="w-2.5 h-2.5" /></span>}
            </div>
          </div>
        )}
        {drop && (drop.edge === "inside"
          ? <div className="absolute outline outline-2 outline-accent-text bg-accent-subtle" style={drop.box} />
          : <div className="absolute h-0.5 bg-accent" style={{ left: drop.box.left, width: drop.box.width, top: drop.edge === "bottom" ? drop.box.top + drop.box.height : drop.box.top }} />)}
      </div>
      {boxes.selected && selected && !typingId && (
        <div className="absolute inset-0 overflow-hidden pointer-events-none">
          <CanvasHandles frame={frameRef.current} components={components} selected={selected} box={boxes.selected} onMove={onMove} onResize={onResize} />
        </div>
      )}
      {typingId && bar && commands.current && (
        <CanvasFormatBar bar={bar} linking={linking} pages={pages} selfId={typingId} onChooseFile={onChooseFile}
          onBold={commands.current.bold} onItalic={commands.current.italic} onClear={commands.current.clear}
          onLink={commands.current.openLink}
          onApply={draft => commands.current?.closeLink(draft)} onDismiss={() => commands.current?.closeLink(null)} />
      )}
    </div>
  );
};
