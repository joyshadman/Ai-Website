import type { EditorComponent, MediaAsset } from "@/types/editor";
import { hasOwnLink, hasLinkedAncestor, hasLinkedDescendant, stripAnchors } from "@/lib/links";
import { CONTAINER_TYPES, uid, COMPONENT_LABELS, defaultProps } from "./constants";
import { sanitizeAnimation } from "@/lib/animations";
import { elementKind } from "@/lib/siteStyles";

export function findComponent(root: EditorComponent[], id: string): EditorComponent | null {
  for (const c of root) { if (c.id === id) return c; const f = findComponent(c.children, id); if (f) return f; }
  return null;
}

export function cloneComponents(comps: EditorComponent[]): EditorComponent[] {
  return JSON.parse(JSON.stringify(comps));
}

export function replaceComponent(root: EditorComponent[], id: string, updater: (comp: EditorComponent) => EditorComponent): EditorComponent[] {
  return root.map(c => {
    if (c.id === id) return updater(c);
    return { ...c, children: replaceComponent(c.children, id, updater) };
  });
}

export function removeComponent(root: EditorComponent[], id: string): EditorComponent[] {
  return root.filter(c => c.id !== id).map(c => ({ ...c, children: removeComponent(c.children, id) }));
}

/** Whether this node can hold children: a container type, or an `element` that is a box or link (spec 0013). */
export function isContainerNode(comp: EditorComponent): boolean {
  if (comp.type !== "element") return CONTAINER_TYPES.has(comp.type);
  const kind = elementKind(comp);
  return kind === "box" || kind === "link";
}

const LISTS = new Set(["ul", "ol", "menu"]);
const TABLE_TAGS = new Set(["table", "thead", "tbody", "tfoot", "tr"]);
const MEDIA_PARENTS = new Set(["picture", "video", "audio"]);
const STAYS_IN_PARENT = new Set(["thead", "tbody", "tfoot", "tr", "td", "th", "caption", "colgroup", "col", "option", "source", "track", "summary"]);
const tagOf = (comp: EditorComponent | null) => comp?.type === "element" ? (comp.tag ?? "") : "";

/** AC-10: list items stay in lists, table parts and the like keep their parent tag, and strict parents take nothing else. */
export function moveAllowed(moving: EditorComponent, from: EditorComponent | null, to: EditorComponent | null): boolean {
  const child = tagOf(moving);
  const target = tagOf(to);
  if (child === "li") return LISTS.has(target);
  if (STAYS_IN_PARENT.has(child)) return target === tagOf(from);
  return !LISTS.has(target) && !TABLE_TAGS.has(target) && !MEDIA_PARENTS.has(target);
}

/* Tree helpers (spec 0005): every move, insert, duplicate, and paste goes through these. */
type Location = { parentId: string | null; index: number; siblings: EditorComponent[] };
export type Placement = { parentId: string | null; index: number };

export const LINK_REFUSAL = "Can't place a link inside a linked element";

/** Where `id` sits; `parentId` null means the page root. */
export function locate(comps: EditorComponent[], id: string, parentId: string | null = null): Location | null {
  for (let i = 0; i < comps.length; i++) {
    if (comps[i].id === id) return { parentId, index: i, siblings: comps };
    const found = locate(comps[i].children, id, comps[i].id);
    if (found) return found;
  }
  return null;
}

/** The selected element's ancestors, outermost first. */
export function ancestorsOf(comps: EditorComponent[], id: string): EditorComponent[] {
  const chain: EditorComponent[] = [];
  let parentId = locate(comps, id)?.parentId ?? null;
  while (parentId) {
    const parent = findComponent(comps, parentId);
    if (!parent) break;
    chain.unshift(parent);
    parentId = locate(comps, parentId)?.parentId ?? null;
  }
  return chain;
}

export function containsId(comp: EditorComponent, id: string): boolean {
  return comp.id === id || comp.children.some(c => containsId(c, id));
}

export function insertAt(comps: EditorComponent[], parentId: string | null, index: number, comp: EditorComponent): EditorComponent[] {
  if (parentId === null) { const next = [...comps]; next.splice(index, 0, comp); return next; }
  return replaceComponent(comps, parentId, p => { const children = [...p.children]; children.splice(index, 0, comp); return { ...p, children }; });
}

/** Spec 0002 rule: no link may end up inside a linked element. */
export function linkConflict(comps: EditorComponent[], comp: EditorComponent, parentId: string | null): boolean {
  if (parentId === null) return false;
  const parent = findComponent(comps, parentId);
  if (!parent) return false;
  const linkedAbove = hasOwnLink(parent) || hasLinkedAncestor(comps, parentId);
  return linkedAbove && (hasOwnLink(comp) || hasLinkedDescendant(comp));
}

/**
 * Moves `id` to `index` in the target list after removal. Returns `comps` unchanged when the target
 * is the element or inside it, a new parent is not a container type, or a link would nest.
 */
export function moveTo(comps: EditorComponent[], id: string, parentId: string | null, index: number): EditorComponent[] {
  const moving = findComponent(comps, id);
  const from = locate(comps, id);
  if (!moving || !from) return comps;
  if (parentId !== null) {
    if (containsId(moving, parentId)) return comps;
    // Reordering inside the current parent is always allowed; a new parent must be a container.
    const parent = findComponent(comps, parentId);
    if (!parent || (parentId !== from.parentId && !isContainerNode(parent))) return comps;
  }
  if (parentId !== from.parentId) {
    const fromParent = from.parentId ? findComponent(comps, from.parentId) : null;
    const toParent = parentId ? findComponent(comps, parentId) : null;
    if (!moveAllowed(moving, fromParent, toParent)) return comps;
  }
  const without = removeComponent(comps, id);
  if (linkConflict(without, moving, parentId)) return comps;
  return insertAt(without, parentId, index, moving);
}

/** AC-5: inside a selected container, else right after the selection, else at the end of the page. */
export function insertionPoint(comps: EditorComponent[], selectedId: string | null): Placement {
  const selected = selectedId ? findComponent(comps, selectedId) : null;
  if (!selected) return { parentId: null, index: comps.length };
  if (isContainerNode(selected)) return { parentId: selected.id, index: selected.children.length };
  const loc = locate(comps, selected.id)!;
  return { parentId: loc.parentId, index: loc.index + 1 };
}

/** Deep copy with new ids everywhere, no anchors, links kept, " (Copy)" on the top name only. */
export function cloneWithNewIds(comp: EditorComponent): EditorComponent {
  const renew = (c: EditorComponent): EditorComponent => ({
    ...c,
    id: uid(),
    ...(c.navItems ? { navItems: c.navItems.map(item => ({ ...item, id: uid() })) } : {}),
    children: c.children.map(renew),
  });
  const copy = renew(stripAnchors(cloneComponents([comp])[0]));
  return { ...copy, name: `${copy.name || COMPONENT_LABELS[copy.type] || copy.type} (Copy)` };
}

const isPlainObject = (x: unknown): x is Record<string, unknown> => !!x && typeof x === "object" && !Array.isArray(x);

/** Pasted clipboard text is untrusted: only a well formed editor element passes. */
export function isEditorComponent(value: unknown): value is EditorComponent {
  if (!isPlainObject(value)) return false;
  const { type, id, props, styles, children } = value;
  return typeof type === "string" && type in defaultProps && typeof id === "string" && isPlainObject(props)
    && isPlainObject(styles) && isPlainObject(styles.desktop) && isPlainObject(styles.tablet) && isPlainObject(styles.mobile)
    && Array.isArray(children) && children.every(isEditorComponent);
}

/** Pasted elements get a string name and only valid Motion presets (spec 0004). */
export function sanitizePasted(comp: EditorComponent): EditorComponent {
  const { animation, ...rest } = comp;
  const clean = sanitizeAnimation(animation, comp.type);
  return {
    ...rest,
    name: typeof comp.name === "string" ? comp.name : COMPONENT_LABELS[comp.type],
    ...(clean ? { animation: clean } : {}),
    children: comp.children.map(sanitizePasted),
  };
}

/** Alt text from a file name: only the last extension goes (`photo.final.png` gives `photo.final`). */
export function altFromFileName(fileName: string): string {
  const dot = fileName.lastIndexOf(".");
  return dot > 0 ? fileName.slice(0, dot) : fileName;
}

/**
 * Spec 0015 AC-12: a new source for an image element. `srcset` and `sizes` go so the new image shows,
 * an empty alt is filled from the file name, and a `picture` parent loses its `source` children.
 */
export function applyImageSwap(comps: EditorComponent[], id: string, asset: Pick<MediaAsset, "url" | "fileName">): EditorComponent[] {
  const node = findComponent(comps, id);
  if (!node || node.type !== "element") return comps;
  const attrs: Record<string, string> = {};
  let altKey: string | null = null;
  for (const [name, value] of Object.entries(node.attrs ?? {})) {
    const lower = name.toLowerCase();
    if (lower === "srcset" || lower === "sizes" || lower === "src") continue;
    if (lower === "alt") altKey = name;
    attrs[name] = value;
  }
  attrs.src = asset.url;
  if (!altKey || !attrs[altKey].trim()) attrs[altKey ?? "alt"] = altFromFileName(asset.fileName);
  let next = replaceComponent(comps, id, c => ({ ...c, attrs }));
  const parentId = locate(next, id)?.parentId;
  const parent = parentId ? findComponent(next, parentId) : null;
  if (parent?.type === "element" && parent.tag === "picture") {
    next = replaceComponent(next, parent.id, p => ({ ...p, children: p.children.filter(c => !(c.type === "element" && c.tag === "source")) }));
  }
  return next;
}
