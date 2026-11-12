/* The frame canvas (spec 0013): one place to find an element, whichever canvas is showing it. */
let frame: HTMLIFrameElement | null = null;

export function setCanvasFrame(next: HTMLIFrameElement | null) {
  frame = next;
}

export function canvasDocument(): Document | null {
  return frame?.contentDocument ?? null;
}

export function canvasElement(id: string): Element | null {
  const selector = `[data-editor-id="${window.CSS.escape(id)}"]`;
  return canvasDocument()?.querySelector(selector) ?? document.querySelector(selector);
}

/** An element's box in the editor window's coordinates, or null when it is scrolled out of the frame. */
export function canvasRect(id: string): DOMRect | null {
  const el = canvasElement(id);
  if (!el) return null;
  const r = el.getBoundingClientRect();
  if (el.ownerDocument === document || !frame) return r;
  const f = frame.getBoundingClientRect();
  if (r.bottom < 0 || r.top > f.height) return null;
  return new DOMRect(r.left + f.left, r.top + f.top, r.width, r.height);
}

const SYNCED_STYLES = ["data-apexium-site", "data-apexium-elements", "data-apexium-anim"];

function syncHead(doc: Document, next: Document) {
  for (const attr of SYNCED_STYLES) {
    const have = doc.head.querySelector(`style[${attr}]`);
    const want = next.head.querySelector(`style[${attr}]`);
    if (!want) have?.remove();
    else if (!have) doc.head.appendChild(doc.importNode(want, true));
    else if (have.textContent !== want.textContent) have.textContent = want.textContent;
  }
}

function syncAttributes(have: Element, want: Element) {
  for (const { name } of Array.from(have.attributes)) if (!want.hasAttribute(name)) have.removeAttribute(name);
  for (const { name, value } of Array.from(want.attributes)) if (have.getAttribute(name) !== value) have.setAttribute(name, value);
}

const sameNode = (a: Node, b: Node) => a.nodeType === b.nodeType && a.nodeName === b.nodeName
  && (a.nodeType !== 1 || (a as Element).getAttribute("data-editor-id") === (b as Element).getAttribute("data-editor-id"));

function syncChildren(doc: Document, have: Node, want: Node, skip: Element | null) {
  const wanted = Array.from(want.childNodes);
  wanted.forEach((node, index) => {
    const current = have.childNodes[index];
    if (!current) have.appendChild(doc.importNode(node, true));
    else if (!sameNode(current, node)) have.replaceChild(doc.importNode(node, true), current);
    else if (current.nodeType !== 1) { if (current.nodeValue !== node.nodeValue) current.nodeValue = node.nodeValue; }
    else if (current !== skip) {
      syncAttributes(current as Element, node as Element);
      syncChildren(doc, current, node, skip);
    }
  });
  while (have.childNodes.length > wanted.length) have.removeChild(have.lastChild as ChildNode);
}

/* The canvas frame never runs the site's scripts (spec 0013 AC-7). Taking them out before the frame sees them keeps
   the console free of "Blocked script execution" errors, one per script tag or inline handler. */
function dropScripts(doc: Document): Document {
  doc.querySelectorAll("script").forEach(el => el.remove());
  doc.querySelectorAll("*").forEach(el => {
    for (const { name } of Array.from(el.attributes)) if (name.toLowerCase().startsWith("on")) el.removeAttribute(name);
  });
  return doc;
}

/** The site HTML with every script and inline handler removed, for a frame whose scripts are blocked anyway. */
export function scriptFreeHtml(html: string): string {
  const doc = dropScripts(new DOMParser().parseFromString(html, "text/html"));
  return `<!DOCTYPE html>${doc.documentElement.outerHTML}`;
}

/** Brings the frame in step with new HTML, changing only what differs, so nothing flickers or scrolls. */
export function syncFrame(doc: Document, html: string, skip: Element | null) {
  const next = dropScripts(new DOMParser().parseFromString(html, "text/html"));
  syncHead(doc, next);
  syncChildren(doc, doc.body, next.body, skip);
}

/* Typing in place (spec 0015): the open edit session, so editor actions can save it first (AC-13). */
let finishEdit: (() => boolean) | null = null;

export function registerCanvasEdit(finish: (() => boolean) | null) {
  finishEdit = finish;
}

/** Saves typing in progress on the frame canvas as its own undo step. True when an edit was open. */
export function finishCanvasEdit(): boolean {
  return finishEdit ? finishEdit() : false;
}
