import type { EditorComponent, ElementLink, LinkKind, NavItem, Page } from "@/types/editor";

/**
 * Typed links on editor elements (spec 0002). The URL rules, slug and anchor rules,
 * import rules, and page switcher script mirror `Ai-Website-API/lib/links.ts`;
 * keep the two in step.
 */

/** Element types that can carry a `link`; also the section link target list. */
export const LINKABLE_TYPES: ReadonlySet<string> = new Set([
  "button", "text", "heading", "image", "icon", "card", "container", "section", "row", "column", "element",
]);

/** Types whose built in CTA button takes `ctaLink`. */
export const CTA_TYPES: ReadonlySet<string> = new Set(["hero", "pricing"]);

/** An uploaded file's URL; anything else publishes no File link (spec 0009 AC-11). */
const MEDIA_FILE_RE = /^\/media\/projects\/[A-Za-z0-9_-]{1,64}\/[A-Za-z0-9-]{1,64}\.[a-z0-9]{1,5}$/;

export function isMediaFileUrl(value: unknown): boolean {
  return typeof value === "string" && MEDIA_FILE_RE.test(value);
}

/**
 * The "Save as" name (spec 0009 AC-2): unsafe and direction override characters out, ends trimmed,
 * any typed extension replaced by the real one from `url`, at most 200 characters in all.
 */
export function cleanDownloadName(name: unknown, url: string): string {
  const ext = /\.([a-z0-9]{1,5})$/.exec(url)?.[1] ?? "";
  const trimEnds = (s: string) => s.replace(/^[\s.]+|[\s.]+$/g, "");
  let base = trimEnds((typeof name === "string" ? name : "").replace(/[\\/:*?"<>|\u0000-\u001f\u007f‪-‮⁦-⁩]/g, ""));
  base = trimEnds(base.replace(/\.[A-Za-z0-9]{1,5}$/, ""));
  base = trimEnds(base.slice(0, 200 - (ext ? ext.length + 1 : 0)));
  if (!base) return "";
  return ext ? `${base}.${ext}` : base;
}

/** The name the Link control shows: the Save as name, else the last part of the URL. */
export function fileLinkLabel(link: ElementLink | undefined): string {
  if (!link || link.kind !== "file") return "";
  if (typeof link.fileName === "string" && link.fileName) return link.fileName;
  return (link.url ?? "").split("/").pop() ?? "";
}

const ALLOWED_SCHEMES = new Set(["http", "https", "mailto", "tel"]);
const ANCHOR_RE = /^[a-z0-9-]+$/;

/** Normalizes a typed or imported URL; `null` when it is not allowed. */
export function normalizeUrl(input: string): string | null {
  const text = input.trim();
  if (!text) return null;
  const scheme = /^([a-z][a-z0-9+.-]*):/i.exec(text);
  if (scheme) {
    const name = scheme[1].toLowerCase();
    if (!ALLOWED_SCHEMES.has(name)) return null;
    return name + text.slice(name.length);
  }
  if (text.includes("@") && !text.includes("/")) return `mailto:${text.toLowerCase()}`;
  if (text.startsWith("//")) return `https:${text}`;
  if (/^[a-z0-9-]+(\.[a-z0-9-]+)+(:\d+)?([/?#].*)?$/i.test(text)) return `https://${text}`;
  return null;
}

export function defaultNewTab(kind: LinkKind, url?: string): boolean {
  return kind === "url" && /^https?:/i.test(url ?? "");
}

/** Lowercase `[a-z0-9-]`, spaces as `-`; empty becomes `fallback`. */
export function slugify(text: string, fallback: string): string {
  const s = text.toLowerCase().trim().replace(/\s+/g, "-").replace(/[^a-z0-9-]/g, "").replace(/-+/g, "-").replace(/^-|-$/g, "");
  return s || fallback;
}

export function isValidAnchor(value: string): boolean {
  return ANCHOR_RE.test(value);
}

/** Escapes a value for a double quoted HTML attribute. */
export function escapeAttr(value: string): string {
  return value.replace(/&/g, "&amp;").replace(/"/g, "&quot;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
}

export function walkComponents(components: EditorComponent[], visit: (c: EditorComponent) => void): void {
  for (const c of components) {
    visit(c);
    walkComponents(c.children || [], visit);
  }
}

/** Anchor → the element and page that carry it. */
export function collectAnchors(pages: Page[]): Map<string, { id: string; pageId: string }> {
  const anchors = new Map<string, { id: string; pageId: string }>();
  for (const page of pages) {
    walkComponents(page.components || [], c => {
      if (c.anchor && !anchors.has(c.anchor)) anchors.set(c.anchor, { id: c.id, pageId: page.id });
    });
  }
  return anchors;
}

/** Maps a raw `href` to a link by the import rules (AC-11). */
export function linkFromHref(
  href: string | null | undefined,
  pages: Page[],
  anchorOwners: Map<string, { id: string; pageId: string }>,
  downloadName?: string | null
): ElementLink | null {
  const raw = (href ?? "").trim();
  if (!raw || raw === "#") return null;
  // Uploads before the slug rule, so `/media/...` never becomes a Page link (spec 0009 AC-10).
  if (isMediaFileUrl(raw)) return { kind: "file", url: raw, fileName: cleanDownloadName(downloadName ?? "", raw), newTab: false };
  if (raw.startsWith("/media/")) {
    const url = normalizeUrl(raw);
    return url ? { kind: "url", url, newTab: defaultNewTab("url", url) } : null;
  }
  const slugMatch = /^#?(\/(?!\/)[^#?]*)$/.exec(raw);
  if (slugMatch) {
    const slug = slugMatch[1].toLowerCase();
    const page = pages.find(p => p.slug === slug);
    return { kind: "page", pageId: page ? page.id : "", newTab: false };
  }
  if (raw.startsWith("#")) {
    const owner = anchorOwners.get(raw.slice(1).toLowerCase());
    return owner ? { kind: "section", pageId: owner.pageId, targetId: owner.id, newTab: false } : null;
  }
  const url = normalizeUrl(raw);
  return url ? { kind: "url", url, newTab: defaultNewTab("url", url) } : null;
}

/** A page or section link whose target page or element no longer exists. */
export function isBrokenLink(link: ElementLink | undefined, pages: Page[]): boolean {
  // URL links can't break this way, and File links have their own "Choose a file" hint (spec 0009).
  if (!link || link.kind === "url" || link.kind === "file") return false;
  const page = pages.find(p => p.id === link.pageId);
  if (!page) return true;
  if (link.kind === "section") {
    let found = false;
    walkComponents(page.components, c => { if (c.id === link.targetId) found = true; });
    return !found;
  }
  return false;
}

/** Whether the element carries any link of its own (link, CTA link, or a linked nav item). */
export function hasOwnLink(comp: EditorComponent): boolean {
  return !!comp.link || !!comp.ctaLink || !!comp.navItems?.some(i => i.link);
}

export function hasLinkedDescendant(comp: EditorComponent): boolean {
  return comp.children.some(c => hasOwnLink(c) || hasLinkedDescendant(c));
}

/** Whether some ancestor of `id` carries a `link` (which makes `id` unable to link, AC-8). */
export function hasLinkedAncestor(components: EditorComponent[], id: string): boolean {
  const search = (list: EditorComponent[], linkedAbove: boolean): boolean | null => {
    for (const c of list) {
      if (c.id === id) return linkedAbove;
      const found = search(c.children, linkedAbove || !!c.link);
      if (found !== null) return found;
    }
    return null;
  };
  return search(components, false) ?? false;
}

/** A readable anchor from `name`, unique across all pages. */
export function uniqueAnchor(name: string, pages: Page[]): string {
  const taken = collectAnchors(pages);
  const base = slugify(name, "section");
  let anchor = base;
  for (let n = 2; taken.has(anchor); n++) anchor = `${base}-${n}`;
  return anchor;
}

/** Slug normal form: `/` for home, else `/` plus lowercase `[a-z0-9-]`, unique among `pages`. */
export function uniqueSlug(text: string, pages: Page[], selfId: string): string {
  if (text === "/") return "/";
  const base = `/${slugify(text.replace(/^\/+/, ""), "page")}`;
  const taken = new Set(pages.filter(p => p.id !== selfId).map(p => p.slug));
  let slug = base;
  for (let n = 2; taken.has(slug); n++) slug = `${base}-${n}`;
  return slug;
}

/** Copies keep their links but never their anchors (the copy and everything inside it). */
export function stripAnchors(comp: EditorComponent): EditorComponent {
  const { anchor: _anchor, ...rest } = comp;
  return { ...rest, children: comp.children.map(stripAnchors) };
}

/**
 * Brings loaded pages to the current shape: slug normal form, legacy button
 * `props.link` strings to `link`, legacy navbar `props.links` strings to `navItems`.
 */
export function normalizeLoadedPages(loaded: Page[]): { pages: Page[]; changed: boolean } {
  let changed = false;
  const pages: Page[] = [];
  for (const page of loaded) {
    const slug = page.slug === "/" ? "/" : uniqueSlug(page.slug || page.name, pages, page.id);
    if (slug !== page.slug) changed = true;
    pages.push({ ...page, slug });
  }
  const anchors = collectAnchors(pages);
  const convert = (c: EditorComponent): EditorComponent => {
    let next: EditorComponent = { ...c, children: c.children.map(convert) };
    if (typeof next.props.link === "string") {
      const { link: legacy, ...props } = next.props;
      const link = next.type === "button" ? linkFromHref(legacy, pages, anchors) : null;
      next = { ...next, props, ...(link && !next.link ? { link } : {}) };
      changed = true;
    }
    if (next.type === "navbar" && !next.navItems) {
      const { links: legacy, ...props } = next.props;
      const navItems: NavItem[] = String(legacy ?? "").split(",").map(l => l.trim()).filter(Boolean)
        .map((label, i) => ({ id: `${next.id}-nav-${i}`, label }));
      next = { ...next, props, navItems };
      changed = true;
    }
    return next;
  };
  return { pages: pages.map(p => ({ ...p, components: (p.components || []).map(convert) })), changed };
}

/**
 * Inline script for multipage published sites. Shows one `data-apexium-page` at a
 * time, handles `#/<slug>` and `#<anchor>` clicks before the preview link guard
 * (registered first, `preventDefault` only), reads the start hash from the
 * `apexium-start` meta, and talks to a parent page through `postMessage`.
 */
export const PAGE_SWITCHER_SCRIPT = `<script data-apexium-pages>(function(){
function ps(){return document.querySelectorAll("[data-apexium-page]")}
function bySlug(s){var a=ps();for(var i=0;i<a.length;i++)if(a[i].getAttribute("data-apexium-page")===s)return a[i];return null}
function home(){return bySlug("/")||ps()[0]}
function show(p){var a=ps();for(var i=0;i<a.length;i++){if(a[i]===p)a[i].removeAttribute("hidden");else a[i].setAttribute("hidden","")}}
function resolve(h){if(!h||h.charAt(0)!=="#"||h==="#")return null;
if(h.charAt(1)==="/"){var p=bySlug(h.slice(1).toLowerCase());return{page:p||home(),el:null}}
var id=h.slice(1);try{id=decodeURIComponent(id)}catch(e){}
var el=document.getElementById(id);var pg=el&&el.closest?el.closest("[data-apexium-page]"):null;return pg?{page:pg,el:el}:null}
function apply(h,smooth){var r=resolve(h);if(!r||!r.page)return false;show(r.page);
if(r.el)r.el.scrollIntoView({behavior:smooth?"smooth":"auto",block:"start"});else window.scrollTo(0,0);return true}
document.addEventListener("click",function(e){if(e.defaultPrevented||e.button!==0)return;
var a=e.target&&e.target.closest?e.target.closest("a[href^='#']"):null;if(!a||a.getAttribute("target")==="_blank")return;
var h=a.getAttribute("href");if(!apply(h,true))return;e.preventDefault();
try{if(window.parent!==window)window.parent.postMessage({type:"apexium-nav",hash:h},"*")}catch(err){}});
window.addEventListener("message",function(e){var d=e.data;if(e.source===window.parent&&d&&d.type==="apexium-go"&&typeof d.hash==="string"){if(!apply(d.hash||"#/",false))apply("#/",false)}});
function init(){var m=document.querySelector('meta[name="apexium-start"]');var h=(m&&m.getAttribute("content"))||location.hash;if(h)apply(h,false)}
if(document.readyState==="loading")document.addEventListener("DOMContentLoaded",init);else init();
})();</script>`;

/** Adds the start page meta the switcher reads (used by the public view and the editor Preview). */
export function withStartHash(html: string, hash: string): string {
  if (!hash || !hash.startsWith("#")) return html;
  const meta = `<meta name="apexium-start" content="${escapeAttr(hash)}">`;
  return /<head[^>]*>/i.test(html) ? html.replace(/<head[^>]*>/i, m => m + meta) : meta + html;
}
