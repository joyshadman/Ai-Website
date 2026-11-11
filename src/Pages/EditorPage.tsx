import React, { useState, useReducer, useRef, useCallback, useMemo, useEffect } from "react";
import { useParams, useNavigate } from "react-router-dom";
import type { Page, Device, EditorComponent, SiteStyles, MediaAsset, ComponentType, StyleProperties } from "@/types/editor";
import { historyReducer } from "./editor/history";
import { type PickerMode, MediaPicker } from "./editor/MediaPicker";
import type { ChooseImage, ChooseFile, SectionTarget } from "./editor/elementEditors";
import { canvasStyle, editorFontLinks } from "@/lib/siteStyles";
import { canvasElement, finishCanvasEdit } from "./editor/canvasFrame";
import { CanvasFrame } from "./editor/CanvasFrame";
import { findComponent, locate, ancestorsOf, replaceComponent, insertionPoint, linkConflict, LINK_REFUSAL, moveAllowed, insertAt, type Placement, moveTo, removeComponent, cloneComponents, cloneWithNewIds, isEditorComponent, sanitizePasted, applyImageSwap } from "./editor/tree";
import { useSensors, useSensor, PointerSensor, type DragStartEvent, type DragEndEvent, DndContext, closestCenter, DragOverlay } from "@dnd-kit/core";
import { uniqueAnchor, hasLinkedAncestor, LINKABLE_TYPES, hasLinkedDescendant, uniqueSlug, normalizeLoadedPages, walkComponents } from "@/lib/links";
import { toast } from "sonner";
import { uid, defaultProps, COMPONENT_LABELS, CONTAINER_TYPES, DEVICE_WIDTHS } from "./editor/constants";
import api from "@/configs/axios";
import { setPublished } from "@/lib/publish";
import { applyStylePatch } from "./editor/stylePatch";
import { generateHtml } from "./editor/renderHtml";
import { Loader2, X, AlertTriangle, FileText, Layers, Plus, Settings, ChevronRight, Globe, Copy, Trash2 } from "lucide-react";
import { countMediaUses } from "./editor/mediaUtils";
import { EditorToolbar } from "./editor/EditorToolbar";
import { PreviewMode } from "./editor/PreviewMode";
import { PagesPanel } from "./editor/PagesPanel";
import { LayersPanel } from "./editor/LayersPanel";
import { ComponentsPanel } from "./editor/ComponentsPanel";
import { SortableContext, verticalListSortingStrategy } from "@dnd-kit/sortable";
import { SortableItem } from "./editor/SortableItem";
import { SelectionToolbar, crumbText } from "./editor/SelectionToolbar";
import { StylesPanel } from "./editor/StylesPanel";

const MOVE_REFUSAL = "That can't go there";

/** Gives each section link target an anchor if it has none, on whichever page it sits (spec 0002, spec 0015 AC-8). */
function withAnchors(pages: Page[], targets: SectionTarget[]): Page[] {
  let next = pages;
  for (const target of targets) {
    next = next.map(p => p.id !== target.pageId ? p : {
      ...p,
      components: replaceComponent(p.components, target.targetId, c => c.anchor ? c : { ...c, anchor: uniqueAnchor(c.name || c.type, next) }),
    });
  }
  return next;
}

const isTypingTarget =(target: EventTarget | null): boolean =>
  target instanceof HTMLElement && (["INPUT", "TEXTAREA", "SELECT"].includes(target.tagName) || target.isContentEditable);

/* Canvas hover outline and name chip, pure CSS on the innermost hovered element (AC-1). */
const CANVAS_HOVER_CSS = `
.editor-canvas:not(.editor-dragging) [data-editor-id]:hover:not(:has([data-editor-id]:hover)):not([data-selected]) { outline: 1px solid rgba(167,139,250,.6); outline-offset: 1px; }
.editor-canvas:not(.editor-dragging) [data-editor-id]:hover:not(:has([data-editor-id]:hover)):not([data-selected])::after {
  content: attr(data-editor-label); position: absolute; top: 0; left: 0; pointer-events: none; z-index: 25;
  font: 500 9px/1 system-ui, sans-serif; letter-spacing: 0; text-transform: none; color: #fff; background: rgba(124,58,237,.9);
  padding: 2px 5px; border-radius: 0 0 4px 0;
}`;

/* ===================================================================
   MAIN EDITOR COMPONENT
   =================================================================== */
const EditorPage: React.FC = () => {
  const { projectId = "" } = useParams<{ projectId: string }>();
  const navigate = useNavigate();

  const [pages, setPages] = useState<Page[]>([]);
  const [activePageId, setActivePageId] = useState<string>("page-1");
  const [websiteName, setWebsiteName] = useState("Untitled");
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [history, dispatchHistory] = useReducer(historyReducer, {});
  const [device, setDevice] = useState<Device>("desktop");
  const [preview, setPreview] = useState(false);
  const [typing, setTyping] = useState(false);
  const [leftTab, setLeftTab] = useState<"pages" | "layers" | "add">("layers");
  const [layersDragging, setLayersDragging] = useState(false);
  const [canvasScrollEl, setCanvasScrollEl] = useState<HTMLDivElement | null>(null);
  // The last copied element, for when the system clipboard cannot be read.
  const clipboardRef = useRef<EditorComponent | null>(null);
  const [saving, setSaving] = useState(false);
  const [saved, setSaved] = useState(true);
  // A failed save stays visible with a retry until a save succeeds (scope feature 11).
  const [saveFailed, setSaveFailed] = useState(false);
  const [isPublished, setIsPublished] = useState(false);
  const [publishing, setPublishing] = useState(false);
  // The latest pages and name, so a save can tell whether edits landed while it was running.
  const latestRef = useRef<{ pages: unknown; name: string }>({ pages: null, name: "" });
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [dragId, setDragId] = useState<string | null>(null);
  // Read only here: the residual sheet, fonts, script, and body styles of a plain CSS site (spec 0003).
  const [siteStyles, setSiteStyles] = useState<SiteStyles>({});
  // A site that could not be imported shows as generated and cannot be edited by hand (spec 0013 AC-12).
  const [readOnlyCode, setReadOnlyCode] = useState("");
  // The favicon is the one site style the editor writes (spec 0006); a change marks it for the next save.
  const [faviconDirty, setFaviconDirty] = useState(false);
  const faviconRef = useRef("");
  faviconRef.current = siteStyles.favicon ?? "";
  // The media picker hands its pick to whichever field opened it.
  const [picker, setPicker] = useState<{ onPick: (asset: MediaAsset) => void; mode: PickerMode } | null>(null);
  const openPicker = useCallback<ChooseImage>(onPick => setPicker({ onPick, mode: "image" }), []);
  const openFilePicker = useCallback<ChooseFile>(onPick => setPicker({ onPick, mode: "link" }), []);

  const activePage = pages.find(p => p.id === activePageId);
  // The canvas root shows the site's body background, text color, and font; the residual sheet never enters this document.
  const canvasBodyStyle = useMemo(
    () => siteStyles.mode === "css" ? canvasStyle({ desktop: siteStyles.body ?? {}, tablet: {}, mobile: {} }, "desktop") : {},
    [siteStyles]
  );

  // The site's Google Fonts load into the editor document while it is open (AC-5).
  useEffect(() => {
    const links = editorFontLinks(siteStyles).map(href => {
      const link = document.createElement("link");
      link.rel = "stylesheet";
      link.href = href;
      link.dataset.apexiumFont = "";
      document.head.appendChild(link);
      return link;
    });
    return () => links.forEach(l => l.remove());
  }, [siteStyles]);
  const components = activePage?.components || [];
  // Sites made of real elements draw in the frame canvas; older projects keep the original canvas (spec 0013).
  const usesFrame = useMemo(() => {
    let found = false;
    walkComponents(components, c => { if (c.type === "element") found = true; });
    return found;
  }, [components]);
  const selected = selectedId ? findComponent(components, selectedId) : null;
  const pageHistory = history[activePageId];
  const canUndo = !!pageHistory && pageHistory.index > 0;
  const canRedo = !!pageHistory && pageHistory.index < pageHistory.entries.length - 1;
  const selectedLoc = selectedId ? locate(components, selectedId) : null;
  // Breadcrumb: ancestors then the selection; more than 4 ancestors collapse the middle (null marks the gap).
  const breadcrumb = useMemo<(EditorComponent | null)[]>(() => {
    if (!selected) return [];
    const ancestors = ancestorsOf(components, selected.id);
    const shown = ancestors.length > 4 ? [ancestors[0], null, ...ancestors.slice(-2)] : ancestors;
    return [...shown, selected];
  }, [components, selected]);


  const sensors = useSensors(
    useSensor(PointerSensor, { activationConstraint: { distance: 5 } })
  );

  const setActivePageComponents = useCallback((compsOrUpdater: EditorComponent[] | ((prev: EditorComponent[]) => EditorComponent[])) => {
    setPages(prev => prev.map(p => {
      if (p.id !== activePageId) return p;
      const newComps = typeof compsOrUpdater === 'function' ? compsOrUpdater(p.components) : compsOrUpdater;
      return { ...p, components: newComps };
    }));
  }, [activePageId]);

  // Every component change lands here: it updates the active page and records one undo step on that page only.
  const commit = useCallback((next: EditorComponent[], description: string, mergeKey?: string) => {
    setActivePageComponents(next);
    dispatchHistory({ type: "push", pageId: activePageId, components: next, description, mergeKey, now: Date.now() });
    setSaved(false);
  }, [activePageId, setActivePageComponents]);

  // A selection whose element is gone (undo, delete elsewhere) clears, so shortcuts never act on a stale id.
  useEffect(() => {
    if (selectedId && !selected) setSelectedId(null);
  }, [selectedId, selected]);

  // A page gets its undo stack the first time it is shown.
  useEffect(() => {
    if (activePage && !history[activePage.id]) dispatchHistory({ type: "init", pageId: activePage.id, components: activePage.components, now: Date.now() });
  }, [activePage, history]);

  const handleUpdateComponent = useCallback((updated: EditorComponent) => {
    commit(replaceComponent(components, updated.id, () => updated), "Edit", `edit:${updated.id}`);
  }, [components, commit]);

  // Link edits: update the element, give a newly chosen section target its anchor
  // (on any page), and record an undo step (AC-5, AC-13).
  const handleLinkUpdate = useCallback((updated: EditorComponent, target?: { pageId: string; targetId: string }) => {
    let next = pages.map(p => p.id !== activePageId ? p : { ...p, components: replaceComponent(p.components, updated.id, () => updated) });
    if (target) next = withAnchors(next, [target]);
    setPages(next);
    const active = next.find(p => p.id === activePageId);
    if (active) dispatchHistory({ type: "push", pageId: activePageId, components: active.components, description: "Link", mergeKey: `edit:${updated.id}`, now: Date.now() });
    setSaved(false);
  }, [pages, activePageId]);

  // Typing on the canvas (spec 0015): one session saves as one new step with its section anchors (AC-6, AC-8).
  const editSessions = useRef(0);
  const handleTextSave = useCallback((id: string, html: string, pendingAnchors: SectionTarget[]) => {
    const next = withAnchors(pages.map(p => p.id !== activePageId ? p : {
      ...p, components: replaceComponent(p.components, id, c => ({ ...c, props: { ...c.props, html } })),
    }), pendingAnchors);
    setPages(next);
    const active = next.find(p => p.id === activePageId);
    if (active) dispatchHistory({ type: "push", pageId: activePageId, components: active.components, description: "Edit", mergeKey: `edit:${id}:${++editSessions.current}`, now: Date.now() });
    setSaved(false);
  }, [pages, activePageId]);

  // AC-8: no link inside a linked box, and no link on a box that holds a linked element.
  const linkBlockedReason = useMemo(() => {
    if (!selected) return null;
    if (hasLinkedAncestor(components, selected.id)) return "This sits inside a linked box. Remove that box's link to link something inside it.";
    if (LINKABLE_TYPES.has(selected.type) && !selected.link && hasLinkedDescendant(selected)) return "Something inside this box already has a link. Remove the inner links to link the whole box.";
    return null;
  }, [selected, components]);

  const handleSelect = useCallback((id: string | null) => setSelectedId(id), []);

  // New and pasted elements land at the selection (AC-5) and become the selection.
  const insertComponent = useCallback((comp: EditorComponent, description: string, at?: Placement) => {
    const { parentId, index } = at ?? insertionPoint(components, selectedId);
    if (linkConflict(components, comp, parentId)) { toast.error(LINK_REFUSAL); return; }
    if (!moveAllowed(comp, null, parentId ? findComponent(components, parentId) : null)) { toast.error(MOVE_REFUSAL); return; }
    commit(insertAt(components, parentId, index, comp), description);
    setSelectedId(comp.id);
  }, [components, selectedId, commit]);

  // Moves through `moveTo`; a refused move changes nothing and records no step (AC-7, AC-13).
  const placeComponent = useCallback((id: string, to: Placement, description: string) => {
    const from = locate(components, id);
    const moving = findComponent(components, id);
    if (!from || !moving || (from.parentId === to.parentId && from.index === to.index)) return;
    const next = moveTo(components, id, to.parentId, to.index);
    if (next === components) {
      toast.error(linkConflict(removeComponent(components, id), moving, to.parentId) ? LINK_REFUSAL : MOVE_REFUSAL);
      return;
    }
    commit(next, description);
  }, [components, commit]);

  // Drag and resize on the frame canvas (spec 0017): one undo step each, resize for this device only.
  const handleCanvasMove = useCallback((id: string, to: Placement) => placeComponent(id, to, "Move"), [placeComponent]);
  const handleCanvasResize = useCallback((id: string, patch: Partial<StyleProperties>) => {
    const comp = findComponent(components, id);
    if (comp) commit(replaceComponent(components, id, () => applyStylePatch(comp, device, patch)), "Resize");
  }, [components, device, commit]);

  const handleAddComponent = useCallback((type: ComponentType, at?: Placement) => {
    const id = uid();
    const def = defaultProps[type];
    const newComp: EditorComponent = {
      id, type, name: COMPONENT_LABELS[type] || type,
      props: { ...def.props },
      styles: { desktop: { ...def.styles }, tablet: {}, mobile: {} },
      children: [],
      editable: true, draggable: true, deletable: true, droppable: CONTAINER_TYPES.has(type),
      ...(type === "navbar" ? { navItems: ["Home", "About", "Contact"].map(label => ({ id: uid(), label })) } : {}),
    };
    insertComponent(newComp, `Added ${type}`, at);
  }, [insertComponent]);

  const handleDelete = useCallback((id: string) => {
    commit(removeComponent(components, id), "Deleted");
    setSelectedId(null);
  }, [components, commit]);

  const handleDragStart = useCallback((event: DragStartEvent) => {
    setDragId(event.active.id as string);
  }, []);

  // Canvas drag reorders within a parent or drops before the target in its parent; it never nests.
  const handleDragEnd = useCallback((event: DragEndEvent) => {
    setDragId(null);
    const { active, over } = event;
    if (!over || active.id === over.id) return;
    const to = locate(components, over.id as string);
    if (to) placeComponent(active.id as string, { parentId: to.parentId, index: to.index }, "Moved");
  }, [components, placeComponent]);

  const handleUndo = useCallback(() => {
    if (!pageHistory || pageHistory.index === 0) return;
    dispatchHistory({ type: "undo", pageId: activePageId });
    setActivePageComponents(cloneComponents(pageHistory.entries[pageHistory.index - 1].components));
    setSaved(false);
  }, [pageHistory, activePageId, setActivePageComponents]);

  const handleRedo = useCallback(() => {
    if (!pageHistory || pageHistory.index >= pageHistory.entries.length - 1) return;
    dispatchHistory({ type: "redo", pageId: activePageId });
    setActivePageComponents(cloneComponents(pageHistory.entries[pageHistory.index + 1].components));
    setSaved(false);
  }, [pageHistory, activePageId, setActivePageComponents]);

  // Resolves true when everything on screen is stored. `quiet` skips the toast (used by auto save).
  const handleSave = useCallback(async (quiet = false): Promise<boolean> => {
    if (!projectId || readOnlyCode) return true;
    setSaving(true);
    let ok = false;
    try {
      // globalStyles is left out so the server keeps the stored site styles (spec 0003 AC-10);
      // only a changed favicon is sent, and the server merges it by key (spec 0006).
      const favicon = siteStyles.favicon ?? "";
      const sendFavicon = faviconDirty;
      await api.put(`/api/websites/${projectId}`, {
        pageData: sendFavicon ? { pages, globalStyles: { favicon } } : { pages },
        name: websiteName,
      });
      // A favicon changed again while this save ran stays dirty for the next one.
      if (sendFavicon) setFaviconDirty(dirty => dirty && faviconRef.current !== favicon);
      // Edits made while this request ran stay unsaved, so the next auto save picks them up.
      const unchanged = latestRef.current.pages === pages && latestRef.current.name === websiteName;
      if (unchanged) setSaved(true);
      setSaveFailed(false);
      ok = unchanged;
      if (!quiet) toast.success("Saved");
    } catch {
      setSaveFailed(true);
      toast.error("Save failed. Your changes are still here, use Retry to try again.");
    }
    setSaving(false);
    return ok;
  }, [projectId, pages, websiteName, siteStyles.favicon, faviconDirty, readOnlyCode]);

  // Spec 0016: save first so the live site is what you see, then use the shared publish action.
  const handlePublish = useCallback(async () => {
    if (!projectId || publishing) return;
    setPublishing(true);
    if (!isPublished && !saved && !(await handleSave(true))) {
      toast.error("Save failed, so nothing was published. Retry the save first.");
    } else {
      const next = await setPublished(projectId, !isPublished);
      if (next !== null) setIsPublished(next);
    }
    setPublishing(false);
  }, [projectId, publishing, isPublished, saved, handleSave]);

  // The copy goes right after the original in the same parent (AC-6, AC-8).
  const handleDuplicate = useCallback(() => {
    if (!selected || !selectedLoc) return;
    const copy = cloneWithNewIds(selected);
    commit(insertAt(components, selectedLoc.parentId, selectedLoc.index + 1, copy), "Duplicated");
    setSelectedId(copy.id);
  }, [selected, selectedLoc, components, commit]);

  const handleCopy = useCallback(() => {
    if (!selected) return;
    clipboardRef.current = selected;
    navigator.clipboard?.writeText(JSON.stringify(selected)).catch(() => {});
    toast.success("Copied");
  }, [selected]);

  // Pasted text is untrusted: it must be an editor element, then it is cleaned and given new ids.
  const handlePaste = useCallback((text: string) => {
    let value: unknown = clipboardRef.current;
    if (text.trim()) {
      try { value = JSON.parse(text); } catch { value = null; }
    }
    if (!isEditorComponent(value)) { toast.error("Nothing to paste"); return; }
    insertComponent(cloneWithNewIds(sanitizePasted(value)), "Pasted");
  }, [insertComponent]);

  const handleMoveBy = useCallback((delta: 1 | -1) => {
    if (!selectedId || !selectedLoc) return;
    const index = selectedLoc.index + delta;
    if (index < 0 || index >= selectedLoc.siblings.length) return;
    placeComponent(selectedId, { parentId: selectedLoc.parentId, index }, "Moved");
  }, [selectedId, selectedLoc, placeComponent]);

  const handleSelectParent = useCallback(() => {
    if (selectedLoc) setSelectedId(selectedLoc.parentId);
  }, [selectedLoc]);

  const handleAddPage = useCallback(() => {
    const id = uid();
    const name = `Page ${pages.length + 1}`;
    const newPage: Page = { id, name, slug: pages.length === 0 ? "/" : uniqueSlug(name, pages, id), components: [] };
    setPages(prev => [...prev, newPage]);
    setActivePageId(id);
    setSelectedId(null);
  }, [pages]);

  const handleRenamePage = useCallback((id: string, name: string) => {
    // The home page keeps "/"; other slugs follow the name. Links point by id, so they survive.
    setPages(prev => prev.map(p => p.id === id ? { ...p, name, slug: p.slug === "/" ? "/" : uniqueSlug(name, prev, id) } : p));
    setSaved(false);
  }, []);

  const handleDeletePage = useCallback((id: string) => {
    if (pages.length <= 1) return;
    setPages(prev => prev.filter(p => p.id !== id));
    dispatchHistory({ type: "drop", pageId: id });
    if (activePageId === id) {
      const remaining = pages.filter(p => p.id !== id);
      setActivePageId(remaining[0]?.id || "page-1");
      setSelectedId(null);
    }
    setSaved(false);
  }, [pages, activePageId]);

  const handleSwitchPage = useCallback((id: string) => {
    if (!pages.some(p => p.id === id)) return;
    finishCanvasEdit();
    setActivePageId(id);
    setSelectedId(null);
  }, [pages]);

  // A site setting, not a component edit, so it records no undo step (spec 0006).
  const handleFaviconChange = useCallback((favicon: string) => {
    setSiteStyles(s => ({ ...s, favicon }));
    setFaviconDirty(true);
    setSaved(false);
  }, []);

  const handleRenameWebsite = useCallback((name: string) => {
    setWebsiteName(name);
    setSaved(false);
  }, []);

  latestRef.current = { pages, name: websiteName };

  // Auto save 3 seconds after the last change. A failed save waits for Retry instead of looping.
  useEffect(() => {
    if (saved || saving || saveFailed) return;
    const timer = setTimeout(() => { void handleSave(true); }, 3000);
    return () => clearTimeout(timer);
  }, [saved, saving, saveFailed, handleSave]);

  // Closing the tab or reloading with unsaved changes asks first.
  const hasUnsaved = !saved || saving;
  useEffect(() => {
    if (!hasUnsaved) return;
    const warn = (e: BeforeUnloadEvent) => { e.preventDefault(); e.returnValue = ""; };
    window.addEventListener("beforeunload", warn);
    return () => window.removeEventListener("beforeunload", warn);
  }, [hasUnsaved]);

  // The back button saves first; if that fails, it asks before leaving.
  const handleBack = useCallback(async () => {
    if (!saved && !readOnlyCode && !(await handleSave(true))
      && !window.confirm("Your latest changes are not saved. Leave anyway?")) return;
    navigate(-1);
  }, [saved, readOnlyCode, handleSave, navigate]);

  // Load website data from API
  useEffect(() => {
    (async () => {
      try {
        const { data } = await api.get(`/api/editor/${projectId}`);

        setWebsiteName(data.name || "Untitled");
        setIsPublished(Boolean(data.isPublished));
        setSiteStyles(data.globalStyles && typeof data.globalStyles === "object" ? data.globalStyles : {});
        setReadOnlyCode(data.globalStyles?.importFailed ? String(data.current_code ?? "") : "");

        const rawPages: Page[] = data.pages && data.pages.length > 0 ? data.pages : [{ id: "page-1", name: "Home", slug: "/", components: [] }];
        // Old button link strings and comma navbars convert here; the next auto save stores the new shape.
        const { pages: loadedPages, changed } = normalizeLoadedPages(rawPages);
        if (changed) setSaved(false);

        setPages(loadedPages);
        setActivePageId(loadedPages[0].id);
        const initialComps = loadedPages[0].components || [];
      } catch (err: any) {
        const msg = err?.response?.data?.error || "Failed to load website";
        console.error("[DEBUG] Fetch Error:", err?.response?.status, err?.response?.data || err.message);
        setError(msg);
        toast.error(msg);
      }
      setLoading(false);
    })();
  }, [projectId]);

  // Generate HTML for preview
  // Preview renders every page, like the published site, opening on the page being edited.
  const previewHtml = useMemo(() => generateHtml(pages, `#${activePage?.slug ?? "/"}`, siteStyles), [pages, activePage?.slug, siteStyles]);
  // The frame canvas shows one page, as it will publish, with an id on every element.
  const canvasHtml = useMemo(() => usesFrame && activePage ? generateHtml([activePage], "", siteStyles, { editor: true }) : "", [usesFrame, activePage, siteStyles]);

  // Spec 0015 AC-13: typing in progress saves first. Its commit lands on the next render, so the action
  // then runs from the latest handlers, with history and pages that include the typing.
  const typingActions = useRef({ save: () => handleSave(), undo: handleUndo, redo: handleRedo, publish: handlePublish });
  typingActions.current = { save: () => handleSave(), undo: handleUndo, redo: handleRedo, publish: handlePublish };
  const afterTyping = useCallback((action: "save" | "undo" | "redo" | "publish") => {
    if (finishCanvasEdit()) setTimeout(() => typingActions.current[action](), 0);
    else typingActions.current[action]();
  }, []);

  // Ctrl/Cmd+S inside the frame: the frame already saved the typing, so the save waits for that commit to render.
  const saveAfterFrameEdit = useCallback(() => { setTimeout(() => typingActions.current.save(), 0); }, []);

  // Spec 0015 AC-12: double clicking an image on the canvas swaps it through the media picker.
  const handleImageSwap = useCallback((id: string) => {
    openPicker(asset => commit(applyImageSwap(components, id, asset), "Image changed", `image:${id}:${Date.now()}`));
  }, [openPicker, components, commit]);

  // Shortcuts listen on window, so they survive focus loss after a delete or toolbar action (AC-6).
  const keyHandlerRef = useRef<(e: KeyboardEvent) => void>(() => {});
  keyHandlerRef.current = (e: KeyboardEvent) => {
    const mod = e.ctrlKey || e.metaKey;
    const key = e.key.toLowerCase();
    if (mod && key === "s") { e.preventDefault(); afterTyping("save"); return; }
    // The media picker is a modal: editor shortcuts and paste wait until it closes.
    if (preview || picker || isTypingTarget(e.target)) return;
    if (mod && key === "z") { e.preventDefault(); afterTyping(e.shiftKey ? "redo" : "undo"); return; }
    if (mod && key === "d") { e.preventDefault(); handleDuplicate(); return; }
    // Native copy wins while text is selected.
    if (mod && key === "c") { if (!window.getSelection()?.toString() && selected) { e.preventDefault(); handleCopy(); } return; }
    if (!selectedId) return;
    if (e.altKey && (e.key === "ArrowUp" || e.key === "ArrowDown")) { e.preventDefault(); handleMoveBy(e.key === "ArrowUp" ? -1 : 1); return; }
    if (e.key === "Escape") { handleSelectParent(); return; }
    if (e.key === "Delete" || e.key === "Backspace") { e.preventDefault(); handleDelete(selectedId); }
  };
  const pasteHandlerRef = useRef<(e: ClipboardEvent) => void>(() => {});
  pasteHandlerRef.current = (e: ClipboardEvent) => {
    // The media picker is a modal: editor shortcuts and paste wait until it closes.
    if (preview || picker || isTypingTarget(e.target)) return;
    e.preventDefault();
    handlePaste(e.clipboardData?.getData("text") ?? "");
  };
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => keyHandlerRef.current(e);
    const onPaste = (e: ClipboardEvent) => pasteHandlerRef.current(e);
    window.addEventListener("keydown", onKey);
    window.addEventListener("paste", onPaste);
    return () => { window.removeEventListener("keydown", onKey); window.removeEventListener("paste", onPaste); };
  }, []);

  // The selection scrolls into view on the canvas and in the Layers list (AC-5).
  useEffect(() => {
    if (!selectedId) return;
    const frame = requestAnimationFrame(() => {
      const id = window.CSS.escape(selectedId);
      canvasElement(selectedId)?.scrollIntoView({ block: "nearest" });
      document.querySelector(`[data-layer-id="${id}"]`)?.scrollIntoView({ block: "nearest" });
    });
    return () => cancelAnimationFrame(frame);
  }, [selectedId, leftTab]);

  if (loading) return (
    <div className="h-screen bg-[#030712] flex items-center justify-center">
      <Loader2 className="w-6 h-6 animate-spin text-purple-400" />
    </div>
  );

  if (error) return (
    <div className="h-screen bg-[#030712] flex items-center justify-center flex-col gap-4">
      <div className="w-14 h-14 rounded-2xl bg-red-500/10 border border-red-500/20 flex items-center justify-center text-red-400">
        <X className="w-6 h-6" />
      </div>
      <p className="text-sm text-gray-400">{error}</p>
      <p className="text-xs text-gray-600">Project ID: {projectId}</p>
      <button onClick={() => navigate(-1)} className="px-4 py-2 rounded-lg bg-white/5 border border-white/10 text-xs text-gray-400 hover:text-white transition-colors">Go Back</button>
    </div>
  );

  // Debug panel shown only when no page loaded; an empty page shows the empty canvas (AC-5)
  if (!loading && pages.length === 0) {
    return (
      <div className="h-screen bg-[#030712] flex items-center justify-center flex-col gap-4 p-8">
        <div className="w-14 h-14 rounded-2xl bg-yellow-500/10 border border-yellow-500/20 flex items-center justify-center text-yellow-400">
          <AlertTriangle className="w-6 h-6" />
        </div>
        <h3 className="text-sm font-semibold text-gray-300">No Components Loaded</h3>
        <div className="bg-black/40 border border-white/10 rounded-xl p-6 max-w-lg w-full space-y-2 font-mono text-xs">
          <div className="text-purple-400 font-bold mb-3">🔍 Debug Panel</div>
          {[
            { label: "Project ID", value: projectId },
            { label: "Fetch Success", value: String(!loading && !error) },
            { label: "API Error", value: error || "none" },
            { label: "Pages Count", value: String(pages.length) },
            { label: "Components Count", value: String(components.length) },
            { label: "Pages Data", value: JSON.stringify(pages.map((p: any) => ({ id: p.id, name: p.name, slug: p.slug, comps: p.components?.length || 0 })), null, 2) },
          ].map(d => (
            <div key={d.label} className="flex justify-between gap-4">
              <span className="text-gray-500">{d.label}:</span>
              <span className="text-gray-300 text-right max-w-[60%] truncate">{d.value}</span>
            </div>
          ))}
        </div>
        <button onClick={() => window.location.reload()} className="px-4 py-2 rounded-lg bg-purple-600 hover:bg-purple-500 text-xs text-white font-semibold transition-colors">
          Reload Page
        </button>
      </div>
    );
  }

  if (readOnlyCode) return (
    <div className="h-screen flex flex-col bg-[#030712] text-gray-100 overflow-hidden">
      <div className="px-4 py-3 border-b border-white/10 bg-black/30 flex items-center justify-between gap-4 shrink-0" role="status">
        <div className="flex items-start gap-3 min-w-0">
          <AlertTriangle className="w-4 h-4 text-yellow-400 shrink-0 mt-0.5" />
          <div className="min-w-0">
            <p className="text-sm font-semibold text-white truncate">{websiteName} can't be edited by hand</p>
            <p className="text-xs text-gray-400">This page shows exactly as it was generated. You can still change it by asking in the AI chat.</p>
          </div>
        </div>
        <button onClick={() => navigate(`/project/${projectId}`)} className="px-3 py-1.5 rounded-lg bg-purple-600 hover:bg-purple-500 text-xs font-semibold text-white transition-colors shrink-0">Open AI chat</button>
      </div>
      <iframe title="Generated site" srcDoc={readOnlyCode} sandbox="" className="flex-1 w-full border-0 bg-white" />
    </div>
  );

  return (
    <div className="h-screen flex flex-col bg-[#030712] text-gray-100 overflow-hidden selection:bg-purple-500/30">
      <style>{CANVAS_HOVER_CSS}</style>
      <MediaPicker projectId={projectId} open={picker !== null} mode={picker?.mode ?? "image"} onClose={() => setPicker(null)}
        onPick={asset => { picker?.onPick(asset); setPicker(null); }}
        usesOf={url => countMediaUses(pages, siteStyles, url)} />
      <EditorToolbar
        device={device} onDeviceChange={d => { finishCanvasEdit(); setDevice(d); }}
        onUndo={() => afterTyping("undo")} onRedo={() => afterTyping("redo")} canUndo={canUndo} canRedo={canRedo}
        onSave={() => afterTyping("save")} saving={saving} saved={saved} saveFailed={saveFailed}
        preview={preview} onPreviewToggle={() => { finishCanvasEdit(); setPreview(p => !p); }}
        projectName={websiteName} onBack={() => { void handleBack(); }}
      />

      {preview ? (
        <PreviewMode html={previewHtml} device={device} />
      ) : (
        <div className="flex flex-1 overflow-hidden">
          {/* Left: Pages, Layers, and Add tabs (AC-4) */}
          <div className="w-52 border-r border-white/10 bg-black/20 shrink-0 overflow-hidden flex flex-col">
            <div className="flex border-b border-white/5 shrink-0" role="tablist">
              {([
                { key: "pages" as const, label: "Pages", icon: <FileText className="w-3 h-3" /> },
                { key: "layers" as const, label: "Layers", icon: <Layers className="w-3 h-3" /> },
                { key: "add" as const, label: "Add", icon: <Plus className="w-3 h-3" /> },
              ]).map(t => (
                <button key={t.key} role="tab" aria-selected={leftTab === t.key} onClick={() => setLeftTab(t.key)}
                  className={`flex-1 flex items-center justify-center gap-1 py-2 text-[10px] font-semibold uppercase tracking-wider transition-colors ${leftTab === t.key ? "text-purple-400 border-b-2 border-purple-500" : "text-gray-600 hover:text-gray-400 border-b-2 border-transparent"}`}>
                  {t.icon}{t.label}
                </button>
              ))}
            </div>
            <div className="flex-1 min-h-0">
              {leftTab === "pages" ? (
                <PagesPanel pages={pages} activePageId={activePageId} websiteName={websiteName}
                  onSwitchPage={handleSwitchPage} onAddPage={handleAddPage}
                  onRenamePage={handleRenamePage} onDeletePage={handleDeletePage}
                  onRenameWebsite={handleRenameWebsite}
                  favicon={siteStyles.favicon ?? ""} onFaviconChange={handleFaviconChange} onChooseImage={openPicker} />
              ) : leftTab === "layers" ? (
                <LayersPanel components={components} selectedId={selectedId} onSelect={handleSelect} onDelete={handleDelete}
                  onMove={(id, to) => placeComponent(id, to, "Moved")} onDraggingChange={setLayersDragging} />
              ) : (
                <ComponentsPanel onAddComponent={handleAddComponent} />
              )}
            </div>
          </div>

          {/* Center: Canvas with @dnd-kit */}
          <div ref={setCanvasScrollEl} className="flex-1 overflow-auto bg-gray-950" style={{ scrollbarWidth: "thin" }}
            onClick={() => setSelectedId(null)}
          >
            <div className="min-h-full flex items-start justify-center p-6">
              <div style={{ ...(usesFrame ? { height: "calc(100vh - 150px)" } : { ...canvasBodyStyle, minHeight: "calc(100vh - 100px)" }), width: DEVICE_WIDTHS[device], maxWidth: "100%", transition: "width 0.3s" }}
                className={`editor-canvas relative bg-transparent ${dragId || layersDragging ? "editor-dragging" : ""}`}>
                {usesFrame ? (
                  <CanvasFrame key={activePageId} html={canvasHtml} components={components} pages={pages} selectedId={selectedId}
                    onSelect={handleSelect} onTextSave={handleTextSave} onDropNew={handleAddComponent}
                    onSave={saveAfterFrameEdit} onImageSwap={handleImageSwap} onChooseFile={openFilePicker} onTypingChange={setTyping}
                    onMove={handleCanvasMove} onResize={handleCanvasResize} />
                ) : components.length === 0 ? (
                  <div className="flex flex-col items-center justify-center h-[60vh] text-center border-2 border-dashed border-white/10 rounded-2xl p-8">
                    <div className="w-14 h-14 rounded-2xl bg-purple-500/10 border border-purple-500/20 flex items-center justify-center text-purple-400 mb-4">
                      <Plus className="w-6 h-6" />
                    </div>
                    <h3 className="text-sm font-semibold text-gray-300 mb-1">Canvas is empty</h3>
                    <p className="text-xs text-gray-600 max-w-xs mb-4">Click a component from the left panel to add it here.</p>
                    <div className="flex gap-2">
                      {["container", "heading", "button", "image"].map(t => (
                        <button key={t} onClick={() => handleAddComponent(t as ComponentType)}
                          className="px-3 py-1.5 rounded-lg bg-white/5 border border-white/10 text-xs text-gray-400 hover:text-white hover:border-purple-500/30 transition-colors">
                          + {COMPONENT_LABELS[t]}
                        </button>
                      ))}
                    </div>
                  </div>
                ) : (
                  <DndContext sensors={sensors} collisionDetection={closestCenter}
                    onDragStart={handleDragStart} onDragEnd={handleDragEnd}>
                    <SortableContext items={components.map(c => c.id)} strategy={verticalListSortingStrategy}>
                      {components.map(comp => (
                        <SortableItem key={comp.id} component={comp} depth={0}
                          selectedId={selectedId} device={device} parentId="__root__"
                          onSelect={handleSelect} onUpdate={handleUpdateComponent} />
                      ))}
                    </SortableContext>
                    <DragOverlay>
                      {dragId ? (
                        <div className="p-2 rounded-lg bg-purple-500/20 border border-purple-500/30 text-xs text-purple-300">
                          Moving...
                        </div>
                      ) : null}
                    </DragOverlay>
                  </DndContext>
                )}
              </div>
            </div>
          </div>
          {selectedId && selectedLoc && !dragId && !layersDragging && !typing && (
            <SelectionToolbar targetId={selectedId} scrollEl={canvasScrollEl} watch={components}
              canParent={selectedLoc.parentId !== null} canUp={selectedLoc.index > 0} canDown={selectedLoc.index < selectedLoc.siblings.length - 1}
              onParent={handleSelectParent} onUp={() => handleMoveBy(-1)} onDown={() => handleMoveBy(1)}
              onDuplicate={handleDuplicate} onDelete={() => handleDelete(selectedId)} />
          )}

          {/* Right: Styles Panel */}
          <div className="w-64 border-l border-white/10 bg-black/20 shrink-0 overflow-hidden flex flex-col">
            {selected ? (
              <StylesPanel component={selected} device={device} onUpdate={handleUpdateComponent}
                pages={pages} linkBlockedReason={linkBlockedReason} onLinkUpdate={handleLinkUpdate} onChooseImage={openPicker} onChooseFile={openFilePicker} />
            ) : (
              <div className="flex items-center justify-center h-full text-xs text-gray-600 p-6 text-center">
                <div><Settings className="w-8 h-8 mx-auto mb-2 opacity-30" />Select a component to edit its styles</div>
              </div>
            )}
          </div>
        </div>
      )}

      <div className="h-8 border-t border-white/10 bg-black/30 px-4 flex items-center justify-between shrink-0">
        <div className="flex items-center gap-3">
          <span className="text-[10px] text-gray-600">
            {components.length} component{components.length !== 1 ? "s" : ""}
          </span>
          {activePage && (
            <nav aria-label="Selection path" className="flex items-center gap-0.5 text-[10px] min-w-0">
              <button onClick={() => setSelectedId(null)} className="text-purple-400 hover:text-purple-300 transition-colors">{crumbText(activePage.name)}</button>
              {breadcrumb.map((c, i) => (
                <React.Fragment key={c ? c.id : `gap-${i}`}>
                  <ChevronRight className="w-2.5 h-2.5 text-gray-700 shrink-0" />
                  {c ? (
                    <button onClick={() => setSelectedId(c.id)} aria-current={c.id === selectedId ? "true" : undefined}
                      className={`transition-colors ${c.id === selectedId ? "text-white" : "text-gray-500 hover:text-gray-300"}`}>
                      {crumbText(c.name || COMPONENT_LABELS[c.type] || c.type)}
                    </button>
                  ) : <span className="text-gray-600">…</span>}
                </React.Fragment>
              ))}
            </nav>
          )}
        </div>
        <div className="flex items-center gap-3">
          <button onClick={() => afterTyping("publish")} disabled={publishing}
            title={isPublished ? "Your site is live. Click to unpublish." : "Save and publish your site"}
            className={`flex items-center gap-1 text-[10px] disabled:opacity-50 transition-colors ${isPublished ? "text-green-400 hover:text-red-400" : "text-gray-500 hover:text-purple-400"}`}>
            {publishing ? <Loader2 className="w-3 h-3 animate-spin" /> : <Globe className="w-3 h-3" />}{isPublished ? "Live · Unpublish" : "Publish"}
          </button>
          <button onClick={handleDuplicate} disabled={!selected} className="flex items-center gap-1 text-[10px] text-gray-500 hover:text-white disabled:opacity-30 transition-colors">
            <Copy className="w-3 h-3" />Duplicate
          </button>
          {selected && (
            <button onClick={() => handleDelete(selected.id)} className="flex items-center gap-1 text-[10px] text-red-400 hover:text-red-300 transition-colors">
              <Trash2 className="w-3 h-3" />Delete
            </button>
          )}
        </div>
      </div>
    </div>
  );
};

export default EditorPage;
