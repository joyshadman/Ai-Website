import React, { useState, useEffect, useRef, useCallback, useMemo, useReducer } from "react";
import { useParams, useNavigate } from "react-router-dom";
import {
  ArrowLeft, Monitor, Tablet, Smartphone, Undo2, Redo2, Save,
  Eye, EyeOff, Layers, Box, Type, Image, Video, Grid3X3,
  Columns, Square, Minus, Disc, Layout, Menu, X, Copy, Trash2,
  Plus, ChevronRight, ChevronDown, GripVertical, Palette,
  Settings, Globe, Check, Loader2, Sparkles,
  Bold, Italic, Underline, AlignLeft, AlignCenter, AlignRight,
  Upload, Link2, Search, PanelRight, FileText, Edit3, AlertTriangle,
  ArrowUpToLine, ArrowUp, ArrowDown, RotateCcw,
  FileSpreadsheet, FileArchive, Presentation, File as FileIcon
} from "lucide-react";
import { toast } from "sonner";
import { isAxiosError } from "axios";
import { AnimatePresence, motion } from "framer-motion";
import api from "@/configs/axios";
import { withPreviewLinkGuard } from "@/lib/previewLinks";
import {
  CTA_TYPES, LINKABLE_TYPES, PAGE_SWITCHER_SCRIPT, cleanDownloadName, defaultNewTab, escapeAttr, fileLinkLabel, hasLinkedAncestor, hasLinkedDescendant,
  hasOwnLink, isBrokenLink, isMediaFileUrl, isValidAnchor, normalizeLoadedPages, normalizeUrl, stripAnchors, uniqueAnchor, uniqueSlug,
  walkComponents, withStartHash,
} from "@/lib/links";
import { canvasStyle, cleanFavicon, editorFontLinks, elementAttrs, layeredStyles, siteDocument, type ExportState } from "@/lib/siteStyles";
import { logoMarkup, type SiteLogo } from "@/lib/logo";
import {
  ENTRANCE_LABELS, ENTRANCE_PRESETS, HOVER_LABELS, HOVER_PRESETS, SPEEDS, SPEED_LABELS, cleanDelay, playEntrance, playHover, sanitizeAnimation,
} from "@/lib/animations";
import type { EditorComponent, ComponentType, Device, StyleProperties, PageData, HistoryEntry, ComponentDefinition, Page, Website, ElementLink, NavItem, SiteStyles, ElementAnimation, EntrancePreset, HoverPreset, MediaAsset } from "@/types/editor";
import {
  DndContext, DragOverlay, closestCenter, PointerSensor, useSensor, useSensors,
  type DragStartEvent, type DragEndEvent, type DragOverEvent
} from "@dnd-kit/core";
import { SortableContext, useSortable, verticalListSortingStrategy, horizontalListSortingStrategy } from "@dnd-kit/sortable";
import { CSS } from "@dnd-kit/utilities";

let idCounter = 0;
const uid = () => `e${++idCounter}_${Math.random().toString(36).slice(2, 7)}`;

const DEVICE_ICONS: Record<Device, React.ReactNode> = {
  desktop: <Monitor className="w-3.5 h-3.5" />,
  tablet: <Tablet className="w-3.5 h-3.5" />,
  mobile: <Smartphone className="w-3.5 h-3.5" />,
};

const DEVICE_WIDTHS: Record<Device, string> = {
  desktop: "100%",
  tablet: "768px",
  mobile: "390px",
};

const CONTAINER_TYPES = new Set(["container","section","row","column","card","feature-grid"]);

const defaultProps: Record<ComponentType, { props: Record<string, any>; styles: StyleProperties }> = {
  container: { props: { label: "Container" }, styles: { padding: "24px", display: "block" } },
  section: { props: { label: "Section" }, styles: { padding: "48px 24px", display: "block" } },
  row: { props: { label: "Row" }, styles: { display: "flex", flexWrap: "wrap", gap: "16px", alignItems: "stretch" } },
  column: { props: { label: "Column", width: "1fr" }, styles: { display: "flex", flexDirection: "column", gap: "8px", flex: "1", minWidth: "250px" } },
  heading: { props: { text: "Heading", level: "h2" }, styles: { fontSize: "28px", fontWeight: "700", lineHeight: "1.2", color: "#ffffff" } },
  text: { props: { text: "Lorem ipsum dolor sit amet consectetur adipiscing elit." }, styles: { fontSize: "16px", lineHeight: "1.6", color: "#cbd5e1" } },
  button: { props: { text: "Click Me", variant: "primary" }, styles: { padding: "12px 24px", borderRadius: "8px", backgroundColor: "#7c3aed", color: "#ffffff", fontSize: "14px", fontWeight: "600", border: "none", display: "inline-block", cursor: "pointer" } },
  image: { props: { src: "https://images.unsplash.com/photo-1618005182384-a83a8bd57fbe?w=800", alt: "Image", aspectRatio: "16/9" }, styles: { width: "100%", borderRadius: "8px", objectFit: "cover" } },
  video: { props: { src: "https://www.youtube.com/embed/dQw4w9WgXcQ", aspectRatio: "16/9" }, styles: { width: "100%", borderRadius: "8px", border: "none" } },
  icon: { props: { name: "star", size: "24", color: "#7c3aed" }, styles: { display: "inline-flex", alignItems: "center", justifyContent: "center" } },
  divider: { props: {}, styles: { width: "100%", height: "1px", backgroundColor: "rgba(255,255,255,0.1)", margin: "24px 0" } },
  spacer: { props: { height: "48px" }, styles: { height: "48px", display: "block" } },
  card: { props: { title: "Card Title", text: "Card description goes here." }, styles: { padding: "24px", borderRadius: "12px", backgroundColor: "rgba(255,255,255,0.05)", border: "1px solid rgba(255,255,255,0.1)", display: "flex", flexDirection: "column", gap: "12px" } },
  testimonial: { props: { quote: "Amazing product!", author: "John Doe", role: "CEO, Company" }, styles: { padding: "32px", borderRadius: "12px", backgroundColor: "rgba(255,255,255,0.03)", border: "1px solid rgba(255,255,255,0.08)", display: "flex", flexDirection: "column", gap: "16px", fontStyle: "italic" } },
  faq: { props: { question: "Frequently Asked Question?", answer: "This is the answer to the question above." }, styles: { padding: "16px", borderRadius: "8px", borderBottom: "1px solid rgba(255,255,255,0.08)" } },
  pricing: { props: { plan: "Pro", price: "$29", period: "/month", features: "Feature 1,Feature 2,Feature 3", cta: "Get Started" }, styles: { padding: "32px", borderRadius: "16px", backgroundColor: "rgba(255,255,255,0.03)", border: "1px solid rgba(255,255,255,0.1)", display: "flex", flexDirection: "column", gap: "16px", textAlign: "center" as const } },
  "feature-grid": { props: { columns: "3" }, styles: { display: "grid", gridTemplateColumns: "repeat(3, 1fr)", gap: "24px" } },
  hero: { props: { title: "Build Better", subtitle: "Create stunning websites with our powerful builder.", cta: "Get Started" }, styles: { padding: "80px 24px", display: "flex", flexDirection: "column", alignItems: "center", justifyContent: "center", gap: "16px", textAlign: "center" as const, minHeight: "60vh" } },
  navbar: { props: { brand: "Logo" }, styles: { display: "flex", alignItems: "center", justifyContent: "space-between", padding: "16px 24px", backgroundColor: "rgba(0,0,0,0.5)", backdropFilter: "blur(12px)", borderBottom: "1px solid rgba(255,255,255,0.1)" } },
  footer: { props: { text: "© 2026 All rights reserved." }, styles: { padding: "48px 24px", textAlign: "center" as const, backgroundColor: "rgba(0,0,0,0.3)", borderTop: "1px solid rgba(255,255,255,0.1)", color: "#94a3b8", fontSize: "14px" } },
  "contact-form": { props: { email: "test@example.com" }, styles: { padding: "32px", borderRadius: "12px", backgroundColor: "rgba(255,255,255,0.03)", border: "1px solid rgba(255,255,255,0.1)", display: "flex", flexDirection: "column", gap: "16px" } },
  "newsletter-form": { props: { placeholder: "Enter your email", cta: "Subscribe" }, styles: { padding: "32px", borderRadius: "12px", backgroundColor: "rgba(255,255,255,0.03)", border: "1px solid rgba(255,255,255,0.1)", display: "flex", flexDirection: "column", gap: "16px", textAlign: "center" as const } },
  gallery: { props: { images: "https://images.unsplash.com/photo-1618005182384-a83a8bd57fbe?w=400,https://images.unsplash.com/photo-1513694203232-719a280e022f?w=400,https://images.unsplash.com/photo-1600585154340-be6161a56a0c?w=400" }, styles: { display: "grid", gridTemplateColumns: "repeat(3, 1fr)", gap: "12px" } },
  slider: { props: { slides: "Slide 1 content here.,Slide 2 content here.,Slide 3 content here." }, styles: { padding: "24px", borderRadius: "12px", backgroundColor: "rgba(255,255,255,0.03)", border: "1px solid rgba(255,255,255,0.1)", overflow: "hidden", position: "relative" as const } },
  carousel: { props: { images: "https://images.unsplash.com/photo-1618005182384-a83a8bd57fbe?w=800,https://images.unsplash.com/photo-1513694203232-719a280e022f?w=800,https://images.unsplash.com/photo-1600585154340-be6161a56a0c?w=800" }, styles: { borderRadius: "12px", overflow: "hidden" } },
  map: { props: { address: "New York, NY", zoom: "12" }, styles: { width: "100%", height: "400px", borderRadius: "8px", border: "none" } },
  "code-block": { props: { code: "<div>Hello World</div>", language: "html" }, styles: { padding: "16px", borderRadius: "8px", backgroundColor: "#1e1e2e", color: "#cdd6f4", fontFamily: "monospace", fontSize: "14px", overflowX: "auto" as const } },
  "html-embed": { props: { html: "<div style='padding:20px;background:rgba(255,255,255,0.05);border-radius:8px'>Custom HTML content</div>" }, styles: { width: "100%" } },
  logo: { props: {}, styles: {} },
};

/* Preview HTML: the same link, page, and styles contract as the API's componentsToHtml (specs 0002, 0003). */
const BOX_TYPES = new Set(["container", "section", "row", "column", "card"]);
const CTA_STYLE = "display:inline-block;padding:12px 24px;background:#7c3aed;color:#fff;border-radius:8px;text-decoration:none";

interface RenderCtx {
  pageSlugs: Map<string, string>;
  anchors: Map<string, { anchor: string; pageId: string }>;
  /** Components that got a `data-c` rule, and whether anything animates. */
  state: ExportState;
  /** The site logo (spec 0008) and how many copies were drawn, for per copy id prefixes. */
  logo: SiteLogo | null;
  logoCopies: number;
}

/** One more copy of the site logo, or nothing when the site has none. */
const logoCopy = (ctx: RenderCtx): string => ctx.logo ? logoMarkup(ctx.logo, ++ctx.logoCopies) : "";

function buildRenderCtx(pages: Page[], logo: SiteLogo | null = null): RenderCtx {
  const pageSlugs = new Map(pages.map(p => [p.id, p.slug || "/"]));
  const anchors = new Map<string, { anchor: string; pageId: string }>();
  const used = new Set<string>();
  for (const page of pages) {
    walkComponents(page.components || [], c => {
      if (c.anchor && isValidAnchor(c.anchor) && !used.has(c.anchor)) {
        used.add(c.anchor);
        anchors.set(c.id, { anchor: c.anchor, pageId: page.id });
      }
    });
  }
  return { pageSlugs, anchors, state: { styled: [], animated: false }, logo, logoCopies: 0 };
}

function linkAttrs(link: ElementLink | undefined, ctx: RenderCtx): string | null {
  if (!link) return null;
  let href: string | null = null;
  if (link.kind === "url") href = normalizeUrl(link.url ?? "");
  else if (link.kind === "page") { const slug = link.pageId ? ctx.pageSlugs.get(link.pageId) : undefined; href = slug ? `#${slug}` : null; }
  else if (link.kind === "section") { const t = link.targetId ? ctx.anchors.get(link.targetId) : undefined; href = t && t.pageId === link.pageId ? `#${t.anchor}` : null; }
  else if (link.kind === "file") {
    // Uploads only, never a target; the Save as name is cleaned again here (spec 0009 AC-3, AC-11).
    const url = link.url;
    if (typeof url !== "string" || !isMediaFileUrl(url)) return null;
    const name = cleanDownloadName(link.fileName, url);
    return `href="${escapeAttr(url)}" ${name ? `download="${escapeAttr(name)}"` : "download"}`;
  }
  if (!href) return null;
  return `href="${escapeAttr(href)}"${link.newTab ? ' target="_blank" rel="noopener noreferrer"' : ""}`;
}

const renderComponentHtml = (comp: EditorComponent, ctx: RenderCtx, insideLink: boolean): string => {
  // Component styles go into the generated `[data-c]` sheet, not inline (spec 0003).
  const s = comp.styles.desktop ?? {};
  const styleParts: string[] = [];
  const styleStr = "";
  // The outermost link wins: nothing inside a linked element renders another <a>.
  const ownLink = !insideLink && LINKABLE_TYPES.has(comp.type) ? linkAttrs(comp.link, ctx) : null;
  const inLink = insideLink || ownLink !== null;
  const childrenHtml = comp.children.filter(c => !c.hidden).map(c => renderComponentHtml(c, ctx, inLink)).join("\n");
  const propsStr = Object.entries(comp.props).filter(([, v]) => v && typeof v !== "object").map(([k, v]) => `${k}="${v}"`).join(" ");
  const box = (tag: string, content: string, withProps: boolean): string => {
    if (ownLink && BOX_TYPES.has(comp.type)) {
      const linkStyle = [...styleParts, ...(s.display ? [] : ["display: block"]), "color: inherit", "text-decoration: none"].join("; ");
      return `<a ${ownLink} style="${linkStyle}">${content}</a>`;
    }
    return `<${tag} style="${styleStr}"${withProps && propsStr ? " " + propsStr : ""}>${content}</${tag}>`;
  };
  const linkedText = (text: string) => ownLink ? `<a ${ownLink} style="color:inherit;text-decoration:inherit">${text}</a>` : text;
  const action = (attrs: string | null, style: string, text: string) =>
    inLink && !ownLink ? `<span style="${style}">${text}</span>` : `<a ${attrs ?? 'href="#"'} style="${style}">${text}</a>`;
  const cta = (link: ElementLink | undefined, text: string) =>
    insideLink ? `<span style="${CTA_STYLE}">${text}</span>` : `<a ${linkAttrs(link, ctx) ?? 'href="#"'} style="${CTA_STYLE}">${text}</a>`;
  const navItems = () => (comp.navItems ?? []).map(item => {
    const attrs = insideLink ? null : linkAttrs(item.link, ctx);
    return attrs ? `<a ${attrs} style="color:inherit;text-decoration:none">${item.label}</a>` : `<span>${item.label}</span>`;
  }).join("");

  let html: string;
  switch (comp.type) {
    case "container": html = box("div", childrenHtml, true); break;
    case "section": html = box("section", childrenHtml, true); break;
    case "row": html = box("div", childrenHtml, true); break;
    case "column": html = box("div", childrenHtml, true); break;
    case "heading": { const lvl = comp.props.level || "h2"; html = `<${lvl} style="${styleStr}">${linkedText(comp.props.text || "")}</${lvl}>`; break; }
    case "text": html = `<p style="${styleStr}">${linkedText(comp.props.text || "")}</p>`; break;
    case "button": html = action(ownLink, styleStr, comp.props.text || "Button"); break;
    case "image": html = `<img src="${comp.props.src || ""}" alt="${comp.props.alt || ""}" style="${styleStr}" loading="lazy" />`; break;
    case "video": html = `<div style="position:relative;padding-bottom:56.25%;height:0;overflow:hidden;border-radius:8px"><iframe src="${comp.props.src || ""}" style="position:absolute;top:0;left:0;width:100%;height:100%;border:none" allowfullscreen></iframe></div>`; break;
    case "icon": html = `<span style="${styleStr}">${comp.props.name || "star"}</span>`; break;
    case "divider": html = `<hr style="${styleStr}" />`; break;
    case "spacer": html = `<div style="${styleStr}"></div>`; break;
    case "card": html = box("div", `<h3>${comp.props.title || ""}</h3><p>${comp.props.text || ""}</p>${childrenHtml}`, false); break;
    case "testimonial": html = `<blockquote style="${styleStr}"><p>"${comp.props.quote || ""}"</p><footer><strong>${comp.props.author || ""}</strong> ${comp.props.role || ""}</footer></blockquote>`; break;
    case "faq": html = `<details style="${styleStr}"><summary>${comp.props.question || ""}</summary><p>${comp.props.answer || ""}</p>${childrenHtml}</details>`; break;
    case "pricing": html = `<div style="${styleStr}"><h3>${comp.props.plan || ""}</h3><div style="font-size:36px;font-weight:700">${comp.props.price || ""}<span style="font-size:14px;opacity:0.6">${comp.props.period || ""}</span></div><ul>${(comp.props.features || "").split(",").map((f: string) => `<li>${f.trim()}</li>`).join("")}</ul>${cta(comp.ctaLink, comp.props.cta || "Get Started")}${childrenHtml}</div>`; break;
    case "feature-grid": html = `<div style="${styleStr}">${childrenHtml}</div>`; break;
    case "hero": html = `<section style="${styleStr}"><h1>${comp.props.title || ""}</h1><p>${comp.props.subtitle || ""}</p>${cta(comp.ctaLink, comp.props.cta || "Get Started")}${childrenHtml}</section>`; break;
    case "navbar": {
      const mark = comp.props.brandLogo ? logoCopy(ctx) : "";
      const brandStyle = mark ? "display:flex;align-items:center;gap:8px;font-weight:700;font-size:18px" : "font-weight:700;font-size:18px";
      html = `<nav style="${styleStr}"><div style="${brandStyle}">${mark}${comp.props.brand || ""}</div><div style="display:flex;gap:16px">${navItems()}</div>${childrenHtml}</nav>`;
      break;
    }
    case "logo": html = logoCopy(ctx); break;
    case "footer": html = `<footer style="${styleStr}"><p>${comp.props.text || ""}</p>${childrenHtml}</footer>`; break;
    case "contact-form": html = `<form style="${styleStr}"><input placeholder="Name" style="padding:12px;border-radius:8px;border:1px solid rgba(255,255,255,0.1);background:rgba(255,255,255,0.05);color:#fff" /><input type="email" placeholder="Email" style="padding:12px;border-radius:8px;border:1px solid rgba(255,255,255,0.1);background:rgba(255,255,255,0.05);color:#fff" /><textarea placeholder="Message" rows={4} style="padding:12px;border-radius:8px;border:1px solid rgba(255,255,255,0.1);background:rgba(255,255,255,0.05);color:#fff"></textarea><button type="submit" style="padding:12px 24px;background:#7c3aed;color:#fff;border:none;border-radius:8px;cursor:pointer">Send</button></form>`; break;
    case "newsletter-form": html = `<div style="${styleStr}"><h3>Subscribe</h3><div style="display:flex;gap:8px"><input placeholder="${comp.props.placeholder || "Email"}" style="flex:1;padding:12px;border-radius:8px;border:1px solid rgba(255,255,255,0.1);background:rgba(255,255,255,0.05);color:#fff" /><button style="padding:12px 24px;background:#7c3aed;color:#fff;border:none;border-radius:8px;cursor:pointer">${comp.props.cta || "Subscribe"}</button></div></div>`; break;
    case "gallery": html = `<div style="${styleStr}">${(comp.props.images || "").split(",").map((url: string) => `<img src="${url.trim()}" style="width:100%;aspect-ratio:1;object-fit:cover;border-radius:6px" loading="lazy" />`).join("")}</div>`; break;
    case "slider": html = `<div style="${styleStr}"><div style="display:flex;transition:transform 0.3s">${(comp.props.slides || "").split(",").map((sl: string) => `<div style="min-width:100%;padding:20px">${sl.trim()}</div>`).join("")}</div>${childrenHtml}</div>`; break;
    case "carousel": html = `<div style="${styleStr};display:flex;overflow-x:auto;scroll-snap-type:x mandatory;gap:8px">${(comp.props.images || "").split(",").map((url: string) => `<img src="${url.trim()}" style="scroll-snap-align:start;width:80%;flex-shrink:0;aspect-ratio:16/10;object-fit:cover;border-radius:8px" loading="lazy" />`).join("")}</div>`; break;
    case "map": html = `<iframe style="${styleStr}" src="https://maps.google.com/maps?q=${encodeURIComponent(comp.props.address || "New York")}&z=${comp.props.zoom || "12"}&output=embed" loading="lazy"></iframe>`; break;
    case "code-block": html = `<pre style="${styleStr}"><code>${comp.props.code || ""}</code></pre>`; break;
    case "html-embed": html = comp.props.html || ""; break;
    default: html = `<div style="${styleStr}">${childrenHtml}</div>`;
  }

  // The outer element carries the section anchor id, `data-c`, and the site class.
  if (comp.type !== "html-embed") {
    const anchor = ctx.anchors.get(comp.id);
    const attrs = (anchor ? ` id="${escapeAttr(anchor.anchor)}"` : "") + elementAttrs(comp, ctx.state);
    html = html.replace(/ style=""/g, "").replace(/^<([a-zA-Z][a-zA-Z0-9]*)/, `<$1${attrs}`);
  }
  // A linked image or icon keeps its attributes: the `display:contents` link draws no box.
  if (ownLink && (comp.type === "image" || comp.type === "icon")) html = `<a ${ownLink} style="display:contents">${html}</a>`;
  return html;
};

const COMPONENT_LABELS: Record<string, string> = {
  container: "Container", section: "Section", row: "Row", column: "Column",
  heading: "Heading", text: "Text", button: "Button", image: "Image", video: "Video", icon: "Icon",
  divider: "Divider", spacer: "Spacer",
  card: "Card", testimonial: "Testimonial", faq: "FAQ", pricing: "Pricing", "feature-grid": "Feature Grid",
  hero: "Hero", navbar: "Navbar", footer: "Footer",
  "contact-form": "Contact Form", "newsletter-form": "Newsletter",
  gallery: "Gallery", slider: "Slider", carousel: "Carousel",
  map: "Map", "code-block": "Code Block", "html-embed": "HTML Embed",
  logo: "Logo",
};

function findComponent(root: EditorComponent[], id: string): EditorComponent | null {
  for (const c of root) { if (c.id === id) return c; const f = findComponent(c.children, id); if (f) return f; }
  return null;
}

function cloneComponents(comps: EditorComponent[]): EditorComponent[] {
  return JSON.parse(JSON.stringify(comps));
}

function replaceComponent(root: EditorComponent[], id: string, updater: (comp: EditorComponent) => EditorComponent): EditorComponent[] {
  return root.map(c => {
    if (c.id === id) return updater(c);
    return { ...c, children: replaceComponent(c.children, id, updater) };
  });
}

function removeComponent(root: EditorComponent[], id: string): EditorComponent[] {
  return root.filter(c => c.id !== id).map(c => ({ ...c, children: removeComponent(c.children, id) }));
}

/* Tree helpers (spec 0005): every move, insert, duplicate, and paste goes through these. */
type Location = { parentId: string | null; index: number; siblings: EditorComponent[] };
type Placement = { parentId: string | null; index: number };

const LINK_REFUSAL = "Can't place a link inside a linked element";

/** Where `id` sits; `parentId` null means the page root. */
function locate(comps: EditorComponent[], id: string, parentId: string | null = null): Location | null {
  for (let i = 0; i < comps.length; i++) {
    if (comps[i].id === id) return { parentId, index: i, siblings: comps };
    const found = locate(comps[i].children, id, comps[i].id);
    if (found) return found;
  }
  return null;
}

/** The selected element's ancestors, outermost first. */
function ancestorsOf(comps: EditorComponent[], id: string): EditorComponent[] {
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

function containsId(comp: EditorComponent, id: string): boolean {
  return comp.id === id || comp.children.some(c => containsId(c, id));
}

function insertAt(comps: EditorComponent[], parentId: string | null, index: number, comp: EditorComponent): EditorComponent[] {
  if (parentId === null) { const next = [...comps]; next.splice(index, 0, comp); return next; }
  return replaceComponent(comps, parentId, p => { const children = [...p.children]; children.splice(index, 0, comp); return { ...p, children }; });
}

/** Spec 0002 rule: no link may end up inside a linked element. */
function linkConflict(comps: EditorComponent[], comp: EditorComponent, parentId: string | null): boolean {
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
function moveTo(comps: EditorComponent[], id: string, parentId: string | null, index: number): EditorComponent[] {
  const moving = findComponent(comps, id);
  const from = locate(comps, id);
  if (!moving || !from) return comps;
  if (parentId !== null) {
    if (containsId(moving, parentId)) return comps;
    // Reordering inside the current parent is always allowed; a new parent must be a container.
    const parent = findComponent(comps, parentId);
    if (!parent || (parentId !== from.parentId && !CONTAINER_TYPES.has(parent.type))) return comps;
  }
  const without = removeComponent(comps, id);
  if (linkConflict(without, moving, parentId)) return comps;
  return insertAt(without, parentId, index, moving);
}

/** AC-5: inside a selected container, else right after the selection, else at the end of the page. */
function insertionPoint(comps: EditorComponent[], selectedId: string | null): Placement {
  const selected = selectedId ? findComponent(comps, selectedId) : null;
  if (!selected) return { parentId: null, index: comps.length };
  if (CONTAINER_TYPES.has(selected.type)) return { parentId: selected.id, index: selected.children.length };
  const loc = locate(comps, selected.id)!;
  return { parentId: loc.parentId, index: loc.index + 1 };
}

/** Deep copy with new ids everywhere, no anchors, links kept, " (Copy)" on the top name only. */
function cloneWithNewIds(comp: EditorComponent): EditorComponent {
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
function isEditorComponent(value: unknown): value is EditorComponent {
  if (!isPlainObject(value)) return false;
  const { type, id, props, styles, children } = value;
  return typeof type === "string" && type in defaultProps && typeof id === "string" && isPlainObject(props)
    && isPlainObject(styles) && isPlainObject(styles.desktop) && isPlainObject(styles.tablet) && isPlainObject(styles.mobile)
    && Array.isArray(children) && children.every(isEditorComponent);
}

/** Pasted elements get a string name and only valid Motion presets (spec 0004). */
function sanitizePasted(comp: EditorComponent): EditorComponent {
  const { animation, ...rest } = comp;
  const clean = sanitizeAnimation(animation, comp.type);
  return {
    ...rest,
    name: typeof comp.name === "string" ? comp.name : COMPONENT_LABELS[comp.type],
    ...(clean ? { animation: clean } : {}),
    children: comp.children.map(sanitizePasted),
  };
}

/** All pages as one document, like the published site; `startHash` picks the page Preview opens on. */
function generateHtml(pages: Page[], startHash: string, site: SiteStyles): string {
  const ctx = buildRenderCtx(pages, site.logo ?? null);
  const renderList = (comps: EditorComponent[]) => comps.filter(c => !c.hidden).map(c => renderComponentHtml(c, ctx, false)).join("\n");
  let body: string;
  if (pages.length <= 1) {
    body = renderList(pages[0]?.components ?? []);
  } else {
    const start = pages.find(p => p.slug === "/") ?? pages[0];
    body = PAGE_SWITCHER_SCRIPT + pages.map(p =>
      `<div data-apexium-page="${escapeAttr(p.slug || "/")}"${p === start ? "" : " hidden"}>${renderList(p.components ?? [])}</div>`
    ).join("\n");
  }
  const html = siteDocument(body, ctx.state, site);
  return pages.length > 1 ? withStartHash(html, startHash) : html;
}

/* ===================================================================
   COMPONENTS PANEL (Left Sidebar)
   =================================================================== */
const ComponentsPanel: React.FC<{ onAddComponent: (type: ComponentType) => void }> = ({ onAddComponent }) => {
  const [search, setSearch] = useState("");
  const CATEGORIES: { key: string; label: string; icon: React.ReactNode; types: ComponentType[] }[] = [
    { key: "structure", label: "Structure", icon: <Layout className="w-3.5 h-3.5" />, types: ["container", "section", "row", "column"] },
    { key: "content", label: "Content", icon: <Type className="w-3.5 h-3.5" />, types: ["heading", "text", "button", "icon", "divider", "spacer"] },
    { key: "media", label: "Media", icon: <Image className="w-3.5 h-3.5" />, types: ["image", "video", "gallery"] },
    { key: "widgets", label: "Widgets", icon: <Grid3X3 className="w-3.5 h-3.5" />, types: ["card", "testimonial", "faq", "pricing", "feature-grid", "map", "code-block", "html-embed", "slider", "carousel"] },
    { key: "sections", label: "Sections", icon: <Layout className="w-3.5 h-3.5" />, types: ["hero", "navbar", "footer", "contact-form", "newsletter-form"] },
  ];
  return (
    <div className="flex flex-col h-full">
      <div className="p-3 border-b border-white/5">
        <div className="relative">
          <Search className="absolute left-2.5 top-1/2 -translate-y-1/2 w-3 h-3 text-gray-500" />
          <input value={search} onChange={e => setSearch(e.target.value)}
            placeholder="Search components..." className="w-full bg-white/5 border border-white/10 rounded-lg pl-7 pr-2 py-1.5 text-xs text-white placeholder-gray-600 focus:outline-none focus:border-purple-500/40" />
        </div>
      </div>
      <div className="flex-1 overflow-y-auto p-3 space-y-3" style={{ scrollbarWidth: "thin" }}>
        {CATEGORIES.map(cat => {
          const types = cat.types.filter(t => !search || COMPONENT_LABELS[t]?.toLowerCase().includes(search.toLowerCase()));
          if (types.length === 0) return null;
          return (
            <div key={cat.key}>
              <div className="flex items-center gap-1.5 mb-1.5 text-[10px] font-bold uppercase tracking-widest text-gray-500">
                {cat.icon}{cat.label}
              </div>
              <div className="grid grid-cols-2 gap-1">
                {types.map(type => (
                  <button key={type} onClick={() => onAddComponent(type)}
                    draggable onDragStart={e => e.dataTransfer.setData("text/plain", type)}
                    className="text-[10px] text-left px-2 py-1.5 rounded-lg bg-white/5 border border-white/5 hover:bg-white/10 hover:border-purple-500/30 text-gray-400 hover:text-white transition-all truncate">
                    {COMPONENT_LABELS[type] || type}
                  </button>
                ))}
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
};

/* ===================================================================
   STYLES PANEL (Right Sidebar)
   =================================================================== */
/** `overridden`: this device sets its own value (spec 0005 AC-11); reset drops it so the layer below shows. */
const StyleRow: React.FC<{ label: string; children: React.ReactNode; overridden?: boolean; onReset?: () => void }> = ({ label, children, overridden, onReset }) => (
  <div className="flex items-center justify-between gap-2 min-h-0">
    <span className="flex items-center gap-1 shrink-0 w-16 min-w-0">
      <span className={`text-[10px] uppercase tracking-wider truncate ${overridden ? "text-purple-300" : "text-gray-500"}`}>{label}</span>
      {overridden && <span aria-hidden className="w-1.5 h-1.5 rounded-full bg-purple-400 shrink-0" />}
      {overridden && onReset && (
        <button type="button" onClick={onReset} title={`Reset ${label} to the value below`} aria-label={`Reset ${label}`}
          className="shrink-0 text-gray-500 hover:text-purple-300 transition-colors">
          <RotateCcw className="w-2.5 h-2.5" />
        </button>
      )}
    </span>
    <div className="flex-1 flex items-center gap-1 min-w-0">{children}</div>
  </div>
);

/* Style panel sections (spec 0005 AC-9): order, visibility by type, and the style keys behind each header dot. */
type SectionKey = "content" | "layout" | "size" | "spacing" | "typography" | "fill" | "effects" | "link" | "motion";

const SECTION_STYLE_KEYS: Record<SectionKey, (keyof StyleProperties)[]> = {
  content: [],
  layout: ["display", "flexDirection", "alignItems", "justifyContent", "flexWrap", "gap", "gridTemplateColumns", "gridGap", "position", "top", "right", "bottom", "left", "zIndex", "overflow", "overflowX", "overflowY"],
  size: ["width", "height", "maxWidth", "minWidth", "minHeight", "objectFit"],
  spacing: ["margin", "padding"],
  typography: ["fontFamily", "fontSize", "fontWeight", "fontStyle", "lineHeight", "letterSpacing", "textAlign", "color", "textDecoration", "textTransform"],
  fill: ["backgroundColor", "backgroundGradient", "backgroundImage", "backgroundSize", "backgroundPosition"],
  effects: ["opacity", "borderRadius", "border", "borderTop", "borderRight", "borderBottom", "borderLeft", "boxShadow", "backdropFilter", "cursor"],
  link: [],
  motion: [],
};
const FLEX_KEYS: (keyof StyleProperties)[] = ["flexDirection", "alignItems", "justifyContent", "gap"];
const GRID_KEYS: (keyof StyleProperties)[] = ["gridTemplateColumns", "gridGap", "gap"];
const NO_TYPOGRAPHY = new Set(["image", "video", "divider", "spacer", "map", "gallery", "carousel"]);
const CONTENT_TYPES = new Set(["heading", "text", "button", "image", "gallery", "carousel"]);
const COLLAPSED_KEY = "apexium.editor.collapsedSections";

function readCollapsed(): Set<string> {
  try {
    const raw = JSON.parse(localStorage.getItem(COLLAPSED_KEY) ?? "[]");
    return new Set(Array.isArray(raw) ? raw.filter((k): k is string => typeof k === "string") : []);
  } catch { return new Set(); }
}

function writeCollapsed(keys: Set<string>) {
  try { localStorage.setItem(COLLAPSED_KEY, JSON.stringify([...keys])); } catch { /* storage unavailable: state lives for this session only */ }
}

const PanelSection: React.FC<{ title: string; open: boolean; dot: boolean; onToggle: () => void; children: React.ReactNode }> = ({ title, open, dot, onToggle, children }) => (
  <section className="border-b border-white/5">
    <button type="button" onClick={onToggle} aria-expanded={open}
      className="w-full flex items-center gap-1.5 px-3 py-2 text-[10px] font-bold text-gray-500 uppercase tracking-wider hover:text-gray-300 transition-colors">
      {open ? <ChevronDown className="w-3 h-3" /> : <ChevronRight className="w-3 h-3" />}
      {title}
      {dot && <span aria-label="Has device overrides" className="w-1.5 h-1.5 rounded-full bg-purple-400" />}
    </button>
    {open && <div className="px-3 pb-3 space-y-2">{children}</div>}
  </section>
);

const StyleInput: React.FC<{ value: string; onChange: (v: string) => void; placeholder?: string; type?: string }> = ({ value, onChange, placeholder, type }) => (
  <input type={type || "text"} value={value || ""} onChange={e => onChange(e.target.value)}
    placeholder={placeholder} className="w-full bg-white/5 border border-white/10 rounded-lg px-2 py-1 text-[11px] text-white placeholder-gray-600 focus:outline-none focus:border-purple-500/40 transition-colors" />
);

const ColorInput: React.FC<{ value: string; onChange: (v: string) => void }> = ({ value, onChange }) => (
  <div className="flex items-center gap-1">
    <input type="color" value={value || "#000000"} onChange={e => onChange(e.target.value)}
      className="w-6 h-6 rounded cursor-pointer border border-white/10 bg-transparent p-0.5" />
    <StyleInput value={value} onChange={onChange} placeholder="#000000" />
  </div>
);

const NumberInput: React.FC<{ value: string; onChange: (v: string) => void; suffix?: string }> = ({ value, onChange, suffix }) => (
  <div className="flex items-center gap-0.5">
    <StyleInput value={value} onChange={onChange} />
    {suffix && <span className="text-[10px] text-gray-600">{suffix}</span>}
  </div>
);

const SelectInput: React.FC<{ value: string; onChange: (v: string) => void; options: { label: string; value: string }[] }> = ({ value, onChange, options }) => (
  <select value={value || ""} onChange={e => onChange(e.target.value)}
    className="w-full bg-white/5 border border-white/10 rounded-lg px-2 py-1 text-[11px] text-white focus:outline-none focus:border-purple-500/40 transition-colors">
    <option value="">Default</option>
    {options.map(o => <option key={o.value} value={o.value}>{o.label}</option>)}
  </select>
);

/* ===================================================================
   LINK EDITOR (Link tab): URL, page, or section links (spec 0002)
   =================================================================== */
type SectionTarget = { pageId: string; targetId: string };
type LinkChange = (link: ElementLink | undefined, target?: SectionTarget) => void;
/** Opens the media picker in link mode (Files tab first, Images beside it; spec 0009). */
type ChooseFile = (onPick: (asset: MediaAsset) => void) => void;

const LinkEditor: React.FC<{
  link?: ElementLink; pages: Page[]; selfId: string; disabledReason?: string | null; onChange: LinkChange; onChooseFile?: ChooseFile;
}> = ({ link, pages, selfId, disabledReason, onChange, onChooseFile }) => {
  const [urlDraft, setUrlDraft] = useState(link?.kind === "url" ? link.url ?? "" : "");
  const [urlError, setUrlError] = useState<string | null>(null);
  const [tabTouched, setTabTouched] = useState(false);
  const [sectionPageId, setSectionPageId] = useState(link?.kind === "section" ? link.pageId ?? "" : pages[0]?.id ?? "");
  const fileNameNow = link?.kind === "file" && typeof link.fileName === "string" ? link.fileName : "";
  const [nameDraft, setNameDraft] = useState(fileNameNow);
  useEffect(() => { setUrlDraft(link?.kind === "url" ? link.url ?? "" : ""); setUrlError(null); }, [selfId]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => { setNameDraft(fileNameNow); }, [selfId, fileNameNow]);

  if (disabledReason) {
    return <p className="text-[10px] text-gray-500 leading-relaxed bg-white/[0.03] border border-white/10 rounded-lg p-2">{disabledReason}</p>;
  }

  const kind = link?.kind ?? "none";
  const setKind = (k: string) => {
    if (k === "none") return onChange(undefined);
    if (k === "url") { setUrlDraft(""); setUrlError(null); setTabTouched(false); return onChange({ kind: "url", url: "", newTab: true }); }
    if (k === "page") return onChange({ kind: "page", pageId: pages[0]?.id ?? "", newTab: false });
    if (k === "section") { const pid = sectionPageId || pages[0]?.id || ""; setSectionPageId(pid); return onChange({ kind: "section", pageId: pid, targetId: "", newTab: false }); }
    if (k === "file") return onChange({ kind: "file", url: "", fileName: "", newTab: false });
  };
  const pickFile = () => onChooseFile?.(asset =>
    onChange({ kind: "file", url: asset.url, fileName: cleanDownloadName(asset.fileName, asset.url), newTab: false }));
  const commitName = () => {
    if (link?.kind !== "file") return;
    const fileName = cleanDownloadName(nameDraft, link.url ?? "");
    setNameDraft(fileName);
    if (fileName !== fileNameNow) onChange({ ...link, fileName, newTab: false });
  };
  const commitUrl = (text: string) => {
    setUrlDraft(text);
    if (!text.trim()) { setUrlError(null); return onChange({ kind: "url", url: "", newTab: link?.newTab ?? true }); }
    const url = normalizeUrl(text);
    if (!url) { setUrlError("Use a web address, email, or phone (http, https, mailto, tel)."); return; }
    setUrlError(null);
    onChange({ kind: "url", url, newTab: tabTouched ? link?.newTab ?? true : defaultNewTab("url", url) });
  };
  const targets: { id: string; label: string }[] = [];
  const sectionPage = pages.find(p => p.id === sectionPageId);
  if (sectionPage) walkComponents(sectionPage.components, c => {
    if (LINKABLE_TYPES.has(c.type) && c.id !== selfId) targets.push({ id: c.id, label: `${c.name || COMPONENT_LABELS[c.type]}${c.anchor ? ` (#${c.anchor})` : ""}` });
  });
  const broken = isBrokenLink(link, pages);

  return (
    <div className="space-y-2">
      <StyleRow label="Link">
        <select value={kind} onChange={e => setKind(e.target.value)}
          className="w-full bg-white/5 border border-white/10 rounded-lg px-2 py-1 text-[11px] text-white focus:outline-none focus:border-purple-500/40">
          <option value="none">None</option><option value="url">Web address</option><option value="page">Page</option><option value="section">Section</option>
          {onChooseFile && <option value="file">File download</option>}
        </select>
      </StyleRow>
      {kind === "file" && link && <>
        <StyleRow label="File">
          <div className="flex items-center gap-1 min-w-0">
            <span className="flex-1 min-w-0 truncate text-[11px] text-gray-300" title={fileLinkLabel(link)}>{fileLinkLabel(link) || "No file chosen"}</span>
            <ChooseButton onClick={pickFile} />
          </div>
        </StyleRow>
        {isMediaFileUrl(link.url) && (
          <StyleRow label="Save as">
            <input value={nameDraft} onChange={e => setNameDraft(e.target.value)} onBlur={commitName}
              onKeyDown={e => { if (e.key === "Enter") (e.target as HTMLInputElement).blur(); }}
              placeholder="File name" maxLength={220} aria-label="Download file name"
              className="w-full bg-white/5 border border-white/10 rounded-lg px-2 py-1 text-[11px] text-white placeholder-gray-600 focus:outline-none focus:border-purple-500/40" />
          </StyleRow>
        )}
        {!isMediaFileUrl(link.url) && <p className="text-[10px] text-gray-500">Choose a file. Until then it publishes without a link.</p>}
      </>}
      {kind === "url" && <>
        <StyleRow label="URL"><StyleInput value={urlDraft} onChange={commitUrl} placeholder="example.com" /></StyleRow>
        {urlError && <p className="text-[10px] text-red-400">{urlError}</p>}
      </>}
      {kind === "page" && (
        <StyleRow label="Page">
          <select value={link?.pageId ?? ""} onChange={e => onChange({ kind: "page", pageId: e.target.value, newTab: link?.newTab ?? false })}
            className="w-full bg-white/5 border border-white/10 rounded-lg px-2 py-1 text-[11px] text-white focus:outline-none focus:border-purple-500/40">
            {!pages.some(p => p.id === link?.pageId) && <option value="">Choose a page</option>}
            {pages.map(p => <option key={p.id} value={p.id}>{p.name} ({p.slug})</option>)}
          </select>
        </StyleRow>
      )}
      {kind === "section" && <>
        <StyleRow label="Page">
          <select value={sectionPageId} onChange={e => { setSectionPageId(e.target.value); onChange({ kind: "section", pageId: e.target.value, targetId: "", newTab: link?.newTab ?? false }); }}
            className="w-full bg-white/5 border border-white/10 rounded-lg px-2 py-1 text-[11px] text-white focus:outline-none focus:border-purple-500/40">
            {pages.map(p => <option key={p.id} value={p.id}>{p.name}</option>)}
          </select>
        </StyleRow>
        <StyleRow label="Section">
          <select value={link?.targetId ?? ""}
            onChange={e => { const targetId = e.target.value; onChange({ kind: "section", pageId: sectionPageId, targetId, newTab: link?.newTab ?? false }, targetId ? { pageId: sectionPageId, targetId } : undefined); }}
            className="w-full bg-white/5 border border-white/10 rounded-lg px-2 py-1 text-[11px] text-white focus:outline-none focus:border-purple-500/40">
            <option value="">Choose a section</option>
            {targets.map(t => <option key={t.id} value={t.id}>{t.label}</option>)}
          </select>
        </StyleRow>
      </>}
      {link && link.kind !== "file" && (
        <label className="flex items-center gap-2 text-[11px] text-gray-400 cursor-pointer">
          <input type="checkbox" checked={link.newTab} className="accent-purple-500"
            onChange={e => { setTabTouched(true); onChange({ ...link, newTab: e.target.checked }); }} />
          Open in new tab
        </label>
      )}
      {link && broken && (
        <p className="flex items-center gap-1 text-[10px] text-amber-400"><AlertTriangle className="w-3 h-3" />Broken link: its {link.kind === "page" ? "page" : "section"} no longer exists. It publishes without a link.</p>
      )}
      {link && (
        <button onClick={() => onChange(undefined)} className="text-[10px] text-red-400 hover:text-red-300">Remove link</button>
      )}
    </div>
  );
};

const NavItemsEditor: React.FC<{
  items: NavItem[]; pages: Page[]; selfId: string; disabledReason?: string | null;
  onChange: (items: NavItem[], target?: SectionTarget) => void; onChooseFile?: ChooseFile;
}> = ({ items, pages, selfId, disabledReason, onChange, onChooseFile }) => (
  <div className="space-y-3">
    {items.map((item, i) => (
      <div key={item.id} className="space-y-1.5 p-2 rounded-lg bg-white/[0.02] border border-white/5">
        <div className="flex items-center gap-1">
          <StyleInput value={item.label} onChange={v => onChange(items.map(x => x.id === item.id ? { ...x, label: v } : x))} placeholder="Label" />
          <button onClick={() => onChange(items.filter(x => x.id !== item.id))} className="p-1 rounded hover:bg-red-500/20 text-red-400" title="Remove item"><Trash2 className="w-3 h-3" /></button>
        </div>
        <LinkEditor link={item.link} pages={pages} selfId={`${selfId}:${i}`} disabledReason={disabledReason} onChooseFile={onChooseFile}
          onChange={(link, target) => onChange(items.map(x => {
            if (x.id !== item.id) return x;
            const { link: _old, ...rest } = x;
            return link ? { ...rest, link } : rest;
          }), target)} />
      </div>
    ))}
    <button onClick={() => onChange([...items, { id: uid(), label: "New link" }])}
      className="w-full flex items-center justify-center gap-1 px-2 py-1.5 rounded-lg text-[11px] text-gray-400 hover:text-white hover:bg-white/5 transition-colors">
      <Plus className="w-3 h-3" /> Add item
    </button>
  </div>
);

/* Motion tab (spec 0004): entrance, speed, delay, hover, and Play on the canvas. */
const MOTION_SELECT = "w-full bg-white/5 border border-white/10 rounded-lg px-2 py-1 text-[11px] text-white focus:outline-none focus:border-purple-500/40 transition-colors";

const MotionEditor: React.FC<{ component: EditorComponent; onChange: (animation: ElementAnimation | undefined) => void }> = ({ component, onChange }) => {
  const anim = sanitizeAnimation(component.animation, component.type);
  const entrance = anim?.entrance;
  const [delayDraft, setDelayDraft] = useState(String(entrance?.delay ?? 0));
  useEffect(() => { setDelayDraft(String(entrance?.delay ?? 0)); }, [component.id, entrance?.delay]);
  const commit = (next: ElementAnimation) => onChange(sanitizeAnimation(next, component.type));
  const setEntrance = (preset: string) => commit({
    ...anim,
    entrance: preset ? { preset: preset as EntrancePreset, speed: entrance?.speed ?? "normal", delay: entrance?.delay ?? 0 } : undefined,
  });
  // The delay commits on blur or Enter; text that is not a number reverts.
  const commitDelay = () => {
    if (!entrance) return;
    const n = Number(delayDraft.trim());
    if (delayDraft.trim() === "" || !Number.isFinite(n)) { setDelayDraft(String(entrance.delay)); return; }
    const delay = cleanDelay(n);
    setDelayDraft(String(delay));
    if (delay !== entrance.delay) commit({ ...anim, entrance: { ...entrance, delay } });
  };
  const play = () => {
    const el = document.querySelector(`[data-editor-id="${window.CSS.escape(component.id)}"]`);
    if (el && entrance) playEntrance(el, entrance);
  };
  return <>
    <div className="text-[10px] font-bold text-gray-500 uppercase tracking-wider mb-1">Entrance</div>
    <StyleRow label="Effect">
      <select value={entrance?.preset ?? ""} onChange={e => setEntrance(e.target.value)} className={MOTION_SELECT}>
        <option value="">None</option>
        {ENTRANCE_PRESETS.map(p => <option key={p} value={p}>{ENTRANCE_LABELS[p]}</option>)}
      </select>
    </StyleRow>
    {entrance && <>
      <StyleRow label="Speed">
        <div className="flex w-full rounded-lg border border-white/10 overflow-hidden">
          {SPEEDS.map(sp => (
            <button key={sp} type="button" onClick={() => commit({ ...anim, entrance: { ...entrance, speed: sp } })}
              className={`flex-1 py-1 text-[10px] transition-colors ${entrance.speed === sp ? "bg-purple-500/20 text-purple-300" : "text-gray-500 hover:text-gray-300"}`}>
              {SPEED_LABELS[sp]}
            </button>
          ))}
        </div>
      </StyleRow>
      <StyleRow label="Delay">
        <input type="number" min={0} max={2} step={0.1} value={delayDraft}
          onChange={e => setDelayDraft(e.target.value)} onBlur={commitDelay}
          onKeyDown={e => { if (e.key === "Enter") (e.target as HTMLInputElement).blur(); }}
          className={MOTION_SELECT} />
        <span className="text-[10px] text-gray-600">s</span>
      </StyleRow>
    </>}
    <button type="button" onClick={play} disabled={!entrance}
      className="w-full mt-1 py-1.5 rounded-lg border border-white/10 text-[11px] text-gray-300 hover:text-white hover:border-purple-500/40 disabled:opacity-30 disabled:pointer-events-none transition-colors">
      Play entrance
    </button>
    <div className="text-[10px] font-bold text-gray-500 uppercase tracking-wider mb-1 mt-3">Hover</div>
    <StyleRow label="Effect">
      <select value={anim?.hover?.preset ?? ""} className={MOTION_SELECT}
        onChange={e => commit({ ...anim, hover: e.target.value ? { preset: e.target.value as HoverPreset } : undefined })}>
        <option value="">None</option>
        {HOVER_PRESETS.map(p => <option key={p} value={p}>{HOVER_LABELS[p]}</option>)}
      </select>
    </StyleRow>
    <p className="text-[10px] text-gray-600 pt-1">Entrances play once when the element scrolls into view. Visitors who reduce motion get a simple fade.</p>
  </>;
};

/* Image fields (spec 0006): every one keeps its URL box and gains a Choose button for the media picker. */
type ChooseImage = (onPick: (asset: MediaAsset) => void) => void;

const ChooseButton: React.FC<{ onClick: () => void; label?: string }> = ({ onClick, label = "Choose" }) => (
  <button type="button" onClick={onClick} title="Upload or pick an image"
    className="shrink-0 flex items-center gap-1 px-2 py-1 rounded-lg border border-white/10 text-[10px] text-gray-300 hover:text-white hover:border-purple-500/40 transition-colors">
    <Image className="w-3 h-3" />{label}
  </button>
);

/** Gallery and carousel images: the same comma separated `props.images`, edited as a list (AC-2). */
const GalleryListEditor: React.FC<{ value: string; onChange: (value: string) => void; onChoose: ChooseImage }> = ({ value, onChange, onChoose }) => {
  const items = value.split(",").map(s => s.trim()).filter(Boolean);
  const [draft, setDraft] = useState("");
  const commit = (next: string[]) => onChange(next.join(","));
  const move = (i: number, delta: number) => {
    const next = [...items];
    const [item] = next.splice(i, 1);
    next.splice(i + delta, 0, item);
    commit(next);
  };
  return (
    <div className="space-y-1.5">
      {items.length === 0 && <p className="text-[10px] text-gray-600">No images yet.</p>}
      {items.map((url, i) => (
        <div key={`${i}:${url}`} className="flex items-center gap-1">
          <img src={url} alt="" className="w-8 h-8 rounded object-cover bg-white/5 shrink-0" loading="lazy" />
          <span className="flex-1 min-w-0 truncate text-[10px] text-gray-400" title={url}>{url}</span>
          <button type="button" onClick={() => move(i, -1)} disabled={i === 0} aria-label="Move image up" className="p-0.5 rounded text-gray-500 hover:text-white disabled:opacity-30"><ArrowUp className="w-3 h-3" /></button>
          <button type="button" onClick={() => move(i, 1)} disabled={i === items.length - 1} aria-label="Move image down" className="p-0.5 rounded text-gray-500 hover:text-white disabled:opacity-30"><ArrowDown className="w-3 h-3" /></button>
          <button type="button" onClick={() => commit(items.filter((_, j) => j !== i))} aria-label="Remove image" className="p-0.5 rounded text-red-400 hover:bg-red-500/20"><Trash2 className="w-3 h-3" /></button>
        </div>
      ))}
      <div className="flex items-center gap-1 pt-1">
        <StyleInput value={draft} onChange={setDraft} placeholder="Paste an image URL" />
        <button type="button" disabled={!draft.trim() || draft.includes(",")} onClick={() => { commit([...items, draft.trim()]); setDraft(""); }}
          className="shrink-0 px-2 py-1 rounded-lg border border-white/10 text-[10px] text-gray-300 hover:text-white disabled:opacity-30">Add</button>
      </div>
      <ChooseButton label="Add from media" onClick={() => onChoose(asset => commit([...items, asset.url]))} />
    </div>
  );
};

const StylesPanel: React.FC<{
  component: EditorComponent; device: Device; onUpdate: (comp: EditorComponent) => void;
  pages: Page[]; linkBlockedReason: string | null;
  onLinkUpdate: (comp: EditorComponent, target?: SectionTarget) => void;
  onChooseImage: ChooseImage; onChooseFile: ChooseFile;
}> = ({ component, device, onUpdate, pages, linkBlockedReason, onLinkUpdate, onChooseImage, onChooseFile }) => {
  // Collapsed sections are the same for every element and remembered in this browser (AC-10).
  const [collapsed, setCollapsed] = useState<Set<string>>(readCollapsed);
  const toggle = (key: SectionKey) => setCollapsed(prev => {
    const next = new Set(prev);
    if (next.has(key)) next.delete(key); else next.add(key);
    writeCollapsed(next);
    return next;
  });
  const linkable = LINKABLE_TYPES.has(component.type);
  const hasLink = linkable || CTA_TYPES.has(component.type) || component.type === "navbar";
  const setOwnLink = (field: "link" | "ctaLink", link: ElementLink | undefined, target?: SectionTarget) => {
    const { [field]: _old, ...rest } = component;
    onLinkUpdate(link ? { ...rest, [field]: link } as EditorComponent : rest as EditorComponent, target);
  };
  // The panel shows layered values and writes only this device's delta (spec 0003 AC-9).
  const s = layeredStyles(component.styles, device);
  const updateStyles = (patch: Partial<Record<keyof StyleProperties, any>>) => {
    const own: StyleProperties = { ...(component.styles[device] ?? {}) };
    const below = device === "desktop" ? {} : layeredStyles(component.styles, device === "mobile" ? "tablet" : "desktop");
    for (const [k, value] of Object.entries(patch)) {
      const key = k as keyof StyleProperties;
      // Clearing a field, or matching the layer below, removes the override.
      if (value === "" || value === undefined || value === null || (device !== "desktop" && below[key] === value)) delete own[key];
      else (own as any)[key] = value;
    }
    onUpdate({ ...component, styles: { ...component.styles, [device]: own } });
  };
  const updateStyle = (key: keyof StyleProperties, value: any) => updateStyles({ [key]: value });
  const updateProp = (key: string, value: any) => { onUpdate({ ...component, props: { ...component.props, [key]: value } }); };
  const setAnimation = (animation: ElementAnimation | undefined) => {
    const { animation: _old, ...rest } = component;
    onUpdate(animation ? { ...rest, animation } : rest);
  };

  // Override dots and reset show on tablet and mobile only (AC-11).
  const own = component.styles[device] ?? {};
  const isOverridden = (key: keyof StyleProperties) => device !== "desktop" && key in own;
  const ov = (...keys: (keyof StyleProperties)[]) => ({
    overridden: keys.some(isOverridden),
    onReset: () => updateStyles(Object.fromEntries(keys.map(k => [k, ""]))),
  });
  const sectionDot = (key: SectionKey) => SECTION_STYLE_KEYS[key].some(isOverridden);
  const showFlex = s.display === "flex" || FLEX_KEYS.some(isOverridden);
  const showGrid = s.display === "grid" || GRID_KEYS.some(isOverridden);

  const sections: { key: SectionKey; title: string; show: boolean; body: React.ReactNode }[] = [
    {
      key: "content", title: "Content", show: CONTENT_TYPES.has(component.type), body: component.type === "image" ? <>
        <StyleRow label="Source">
          <StyleInput value={component.props.src || ""} onChange={v => updateProp("src", v)} placeholder="https://..." />
          {/* One update, so picking an image is one undo step; alt fills only when empty (AC-2). */}
          <ChooseButton onClick={() => onChooseImage(asset => onUpdate({ ...component, props: { ...component.props, src: asset.url, alt: component.props.alt || asset.alt } }))} />
        </StyleRow>
        <StyleRow label="Alt"><StyleInput value={component.props.alt || ""} onChange={v => updateProp("alt", v)} placeholder="Describe the image" /></StyleRow>
      </> : component.type === "gallery" || component.type === "carousel" ? (
        <GalleryListEditor value={component.props.images || ""} onChange={v => updateProp("images", v)} onChoose={onChooseImage} />
      ) : <>
        <StyleRow label="Text">
          <input type="text" value={component.props.text || ""} onChange={e => updateProp("text", e.target.value)} className="w-full bg-white/5 border border-white/10 rounded-lg px-2 py-1 text-[11px] text-white focus:outline-none focus:border-purple-500/40" />
        </StyleRow>
        {component.type === "heading" && (
          <StyleRow label="Level"><select value={component.props.level || "h2"} onChange={e => updateProp("level", e.target.value)} className="w-full bg-white/5 border border-white/10 rounded-lg px-2 py-1 text-[11px] text-white focus:outline-none focus:border-purple-500/40">{["h1", "h2", "h3", "h4", "h5", "h6"].map(l => <option key={l} value={l}>{l}</option>)}</select></StyleRow>
        )}
      </>,
    },
    {
      key: "layout", title: "Layout", show: true, body: <>
        <StyleRow label="Display" {...ov("display")}>
          <SelectInput value={s.display || ""} onChange={v => updateStyle("display", v)} options={[{ label: "Block", value: "block" }, { label: "Flex", value: "flex" }, { label: "Grid", value: "grid" }, { label: "Inline", value: "inline" }, { label: "None", value: "none" }]} />
        </StyleRow>
        {showFlex && <>
          <StyleRow label="Direction" {...ov("flexDirection")}><SelectInput value={s.flexDirection || ""} onChange={v => updateStyle("flexDirection", v)} options={[{ label: "Row", value: "row" }, { label: "Column", value: "column" }]} /></StyleRow>
          <StyleRow label="Align" {...ov("alignItems")}><SelectInput value={s.alignItems || ""} onChange={v => updateStyle("alignItems", v)} options={[{ label: "Start", value: "flex-start" }, { label: "Center", value: "center" }, { label: "End", value: "flex-end" }, { label: "Stretch", value: "stretch" }]} /></StyleRow>
          <StyleRow label="Justify" {...ov("justifyContent")}><SelectInput value={s.justifyContent || ""} onChange={v => updateStyle("justifyContent", v)} options={[{ label: "Start", value: "flex-start" }, { label: "Center", value: "center" }, { label: "End", value: "flex-end" }, { label: "Between", value: "space-between" }, { label: "Around", value: "space-around" }]} /></StyleRow>
          <StyleRow label="Gap" {...ov("gap")}><NumberInput value={s.gap || ""} onChange={v => updateStyle("gap", v)} suffix="px" /></StyleRow>
        </>}
        {showGrid && <>
          <StyleRow label="Columns" {...ov("gridTemplateColumns")}><StyleInput value={s.gridTemplateColumns || ""} onChange={v => updateStyle("gridTemplateColumns", v)} placeholder="repeat(3,1fr)" /></StyleRow>
          {/* One update for both keys, so neither write is lost. */}
          <StyleRow label="Grid Gap" {...ov("gridGap", "gap")}><NumberInput value={s.gridGap || s.gap || ""} onChange={v => updateStyles({ gridGap: v, gap: v })} suffix="px" /></StyleRow>
        </>}
        <StyleRow label="Position" {...ov("position")}><SelectInput value={s.position || ""} onChange={v => updateStyle("position", v)} options={[{ label: "Static", value: "static" }, { label: "Relative", value: "relative" }, { label: "Absolute", value: "absolute" }, { label: "Fixed", value: "fixed" }, { label: "Sticky", value: "sticky" }]} /></StyleRow>
        <StyleRow label="Z Index" {...ov("zIndex")}><NumberInput value={s.zIndex?.toString() || ""} onChange={v => updateStyle("zIndex", v ? parseInt(v) : undefined)} /></StyleRow>
        <StyleRow label="Overflow" {...ov("overflow")}><SelectInput value={s.overflow || ""} onChange={v => updateStyle("overflow", v)} options={[{ label: "Visible", value: "visible" }, { label: "Hidden", value: "hidden" }, { label: "Scroll", value: "scroll" }, { label: "Auto", value: "auto" }]} /></StyleRow>
      </>,
    },
    {
      key: "size", title: "Size", show: true, body: <>
        <StyleRow label="Width" {...ov("width")}><StyleInput value={s.width || ""} onChange={v => updateStyle("width", v)} placeholder="auto" /></StyleRow>
        <StyleRow label="Height" {...ov("height")}><StyleInput value={s.height || ""} onChange={v => updateStyle("height", v)} placeholder="auto" /></StyleRow>
        <StyleRow label="Max W" {...ov("maxWidth")}><StyleInput value={s.maxWidth || ""} onChange={v => updateStyle("maxWidth", v)} placeholder="none" /></StyleRow>
        <StyleRow label="Min H" {...ov("minHeight")}><StyleInput value={s.minHeight || ""} onChange={v => updateStyle("minHeight", v)} placeholder="auto" /></StyleRow>
      </>,
    },
    {
      key: "spacing", title: "Spacing", show: true, body: <>
        <StyleRow label="Margin" {...ov("margin")}><StyleInput value={s.margin || ""} onChange={v => updateStyle("margin", v)} placeholder="0" /></StyleRow>
        <StyleRow label="Padding" {...ov("padding")}><StyleInput value={s.padding || ""} onChange={v => updateStyle("padding", v)} placeholder="0" /></StyleRow>
      </>,
    },
    {
      key: "typography", title: "Typography", show: !NO_TYPOGRAPHY.has(component.type), body: <>
        <StyleRow label="Font" {...ov("fontFamily")}><StyleInput value={s.fontFamily || ""} onChange={v => updateStyle("fontFamily", v)} placeholder="system-ui" /></StyleRow>
        <StyleRow label="Size" {...ov("fontSize")}><NumberInput value={s.fontSize || ""} onChange={v => updateStyle("fontSize", v)} suffix="px" /></StyleRow>
        <StyleRow label="Weight" {...ov("fontWeight")}><SelectInput value={s.fontWeight?.toString() || ""} onChange={v => updateStyle("fontWeight", v)} options={[{ label: "Light 300", value: "300" }, { label: "Regular 400", value: "400" }, { label: "Medium 500", value: "500" }, { label: "Semibold 600", value: "600" }, { label: "Bold 700", value: "700" }, { label: "Black 800", value: "800" }]} /></StyleRow>
        <StyleRow label="Line H" {...ov("lineHeight")}><NumberInput value={s.lineHeight || ""} onChange={v => updateStyle("lineHeight", v)} /></StyleRow>
        <StyleRow label="Spacing" {...ov("letterSpacing")}><NumberInput value={s.letterSpacing || ""} onChange={v => updateStyle("letterSpacing", v)} suffix="px" /></StyleRow>
        <StyleRow label="Align" {...ov("textAlign")}>
          <div className="flex gap-0.5">
            {[{ v: "left", i: <AlignLeft className="w-3 h-3" /> }, { v: "center", i: <AlignCenter className="w-3 h-3" /> }, { v: "right", i: <AlignRight className="w-3 h-3" /> }].map(({ v, i }) => (
              <button key={v} onClick={() => updateStyle("textAlign", v)} aria-label={`Align ${v}`} className={`p-1 rounded ${s.textAlign === v ? "bg-purple-500/20 text-purple-400" : "text-gray-500 hover:text-gray-300"}`}>{i}</button>
            ))}
          </div>
        </StyleRow>
        <StyleRow label="Color" {...ov("color")}><ColorInput value={s.color || ""} onChange={v => updateStyle("color", v)} /></StyleRow>
        <StyleRow label="Decor" {...ov("textDecoration")}><SelectInput value={s.textDecoration || ""} onChange={v => updateStyle("textDecoration", v)} options={[{ label: "None", value: "none" }, { label: "Underline", value: "underline" }, { label: "Line Through", value: "line-through" }]} /></StyleRow>
        <StyleRow label="Transform" {...ov("textTransform")}><SelectInput value={s.textTransform || ""} onChange={v => updateStyle("textTransform", v)} options={[{ label: "None", value: "none" }, { label: "Uppercase", value: "uppercase" }, { label: "Lowercase", value: "lowercase" }, { label: "Capitalize", value: "capitalize" }]} /></StyleRow>
      </>,
    },
    {
      key: "fill", title: "Fill", show: true, body: <>
        <StyleRow label="Color" {...ov("backgroundColor")}><ColorInput value={s.backgroundColor || ""} onChange={v => updateStyle("backgroundColor", v)} /></StyleRow>
        <StyleRow label="Gradient" {...ov("backgroundGradient")}><StyleInput value={s.backgroundGradient || ""} onChange={v => updateStyle("backgroundGradient", v)} placeholder="linear-gradient(...)" /></StyleRow>
        <StyleRow label="Image" {...ov("backgroundImage")}>
          <StyleInput value={s.backgroundImage || ""} onChange={v => updateStyle("backgroundImage", v)} placeholder="url(...)" />
          <ChooseButton onClick={() => onChooseImage(asset => updateStyle("backgroundImage", `url("${asset.url}")`))} />
        </StyleRow>
        <StyleRow label="Size" {...ov("backgroundSize")}><SelectInput value={s.backgroundSize || ""} onChange={v => updateStyle("backgroundSize", v)} options={[{ label: "Cover", value: "cover" }, { label: "Contain", value: "contain" }, { label: "Auto", value: "auto" }]} /></StyleRow>
        <StyleRow label="Position" {...ov("backgroundPosition")}><StyleInput value={s.backgroundPosition || ""} onChange={v => updateStyle("backgroundPosition", v)} placeholder="center" /></StyleRow>
      </>,
    },
    {
      key: "effects", title: "Border and effects", show: true, body: <>
        <StyleRow label="Opacity" {...ov("opacity")}><input type="range" min="0" max="1" step="0.05" value={s.opacity ?? 1} onChange={e => updateStyle("opacity", parseFloat(e.target.value))} aria-label="Opacity" className="w-full accent-purple-500" /></StyleRow>
        <StyleRow label="Radius" {...ov("borderRadius")}><NumberInput value={s.borderRadius || ""} onChange={v => updateStyle("borderRadius", v)} suffix="px" /></StyleRow>
        <StyleRow label="Border" {...ov("border")}><StyleInput value={s.border || ""} onChange={v => updateStyle("border", v)} placeholder="1px solid rgba(...)" /></StyleRow>
        <StyleRow label="Shadow" {...ov("boxShadow")}><StyleInput value={s.boxShadow || ""} onChange={v => updateStyle("boxShadow", v)} placeholder="0 4px 6px rgba(...)" /></StyleRow>
        <StyleRow label="Backdrop" {...ov("backdropFilter")}><StyleInput value={s.backdropFilter || ""} onChange={v => updateStyle("backdropFilter", v)} placeholder="blur(12px)" /></StyleRow>
      </>,
    },
    {
      key: "link", title: "Link", show: hasLink, body: <>
        {linkable && (
          <LinkEditor link={component.link} pages={pages} selfId={component.id} disabledReason={linkBlockedReason} onChooseFile={onChooseFile}
            onChange={(link, target) => setOwnLink("link", link, target)} />
        )}
        {CTA_TYPES.has(component.type) && <>
          <div className="text-[10px] font-bold text-gray-500 uppercase tracking-wider mb-1">CTA button</div>
          <LinkEditor link={component.ctaLink} pages={pages} selfId={component.id} disabledReason={linkBlockedReason} onChooseFile={onChooseFile}
            onChange={(link, target) => setOwnLink("ctaLink", link, target)} />
        </>}
        {component.type === "navbar" && <>
          <div className="text-[10px] font-bold text-gray-500 uppercase tracking-wider mb-1">Nav items</div>
          <NavItemsEditor items={component.navItems ?? []} pages={pages} selfId={component.id} disabledReason={linkBlockedReason} onChooseFile={onChooseFile}
            onChange={(navItems, target) => onLinkUpdate({ ...component, navItems }, target)} />
        </>}
      </>,
    },
    { key: "motion", title: "Motion", show: component.type !== "html-embed", body: <MotionEditor component={component} onChange={setAnimation} /> },
  ];

  return (
    <div className="flex flex-col h-full">
      <div className="p-3 border-b border-white/5">
        <h3 className="text-xs font-semibold text-white truncate">{component.name || COMPONENT_LABELS[component.type] || component.type}</h3>
        <p className="text-[10px] text-gray-600"><span>{COMPONENT_LABELS[component.type] || component.type}</span> · <span className="font-mono">{component.id.slice(0, 10)}</span></p>
      </div>
      <div className="flex-1 overflow-y-auto" style={{ scrollbarWidth: "thin" }}>
        {sections.filter(sec => sec.show).map(sec => (
          <PanelSection key={sec.key} title={sec.title} open={!collapsed.has(sec.key)} dot={sectionDot(sec.key)} onToggle={() => toggle(sec.key)}>
            {sec.body}
          </PanelSection>
        ))}
        <div className="text-[10px] text-gray-600 text-center pt-3 pb-4">
          Editing {COMPONENT_LABELS[component.type]} on <span className="uppercase">{device}</span>
        </div>
      </div>
    </div>
  );
};

/* ===================================================================
   LAYERS PANEL
   =================================================================== */
/* Layers drag (AC-7): native drag and drop, so the pointer's row zone picks above, below, or inside. */
type LayerZone = "above" | "below" | "inside" | "first";
type LayerDrag = {
  id: string | null;
  indicator: { id: string; zone: LayerZone } | null;
  canDrop: (overId: string) => boolean;
  start: (id: string) => void;
  over: (id: string, zone: LayerZone) => void;
  drop: () => void;
  end: () => void;
};

const AUTO_EXPAND_MS = 600;

const LayerTreeItem: React.FC<{
  component: EditorComponent; depth: number; selectedId: string | null; drag: LayerDrag;
  onSelect: (id: string) => void; onDelete: (id: string) => void;
}> = ({ component, depth, selectedId, drag, onSelect, onDelete }) => {
  const [open, setOpen] = useState(true);
  const expandTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const hasChildren = component.children.length > 0;
  const isContainer = CONTAINER_TYPES.has(component.type);
  const zone = drag.indicator?.id === component.id ? drag.indicator.zone : null;
  const clearTimer = () => { if (expandTimer.current) { clearTimeout(expandTimer.current); expandTimer.current = null; } };
  useEffect(() => clearTimer, []);

  const handleDragOver = (e: React.DragEvent<HTMLDivElement>) => {
    if (!drag.id || !drag.canDrop(component.id)) return;
    e.preventDefault();
    e.stopPropagation();
    e.dataTransfer.dropEffect = "move";
    const r = e.currentTarget.getBoundingClientRect();
    const y = (e.clientY - r.top) / r.height;
    // Containers: top 25% above, middle 50% inside, bottom 25% below; other rows split in half.
    let next: LayerZone = isContainer ? (y < 0.25 ? "above" : y > 0.75 ? "below" : "inside") : (y < 0.5 ? "above" : "below");
    if (next === "below" && isContainer && open && hasChildren) next = "first";
    if (zone !== next) drag.over(component.id, next);
    if (isContainer && hasChildren && !open && !expandTimer.current) {
      expandTimer.current = setTimeout(() => { expandTimer.current = null; setOpen(true); }, AUTO_EXPAND_MS);
    }
  };

  return (
    <div>
      <div data-layer-id={component.id} onClick={() => onSelect(component.id)}
        draggable
        onDragStart={e => { e.stopPropagation(); e.dataTransfer.effectAllowed = "move"; e.dataTransfer.setData("application/x-apexium-layer", component.id); drag.start(component.id); }}
        onDragEnd={() => { clearTimer(); drag.end(); }}
        onDragOver={handleDragOver}
        onDragLeave={clearTimer}
        onDrop={e => { e.preventDefault(); e.stopPropagation(); clearTimer(); drag.drop(); }}
        className={`relative flex items-center gap-1 px-2 py-1.5 rounded-lg cursor-pointer text-[11px] transition-colors group ${selectedId === component.id ? "bg-purple-500/20 text-purple-300" : "text-gray-400 hover:bg-white/5 hover:text-white"} ${zone === "inside" ? "ring-1 ring-purple-500 bg-purple-500/10" : ""} ${drag.id === component.id ? "opacity-40" : ""}`}
        style={{ paddingLeft: `${12 + depth * 16}px` }}>
        {(zone === "above" || zone === "below" || zone === "first") && (
          <span aria-hidden className="absolute right-1 h-0.5 rounded-full bg-purple-500 pointer-events-none"
            style={{ left: `${8 + (zone === "first" ? depth + 1 : depth) * 16}px`, ...(zone === "above" ? { top: -1 } : { bottom: -1 }) }} />
        )}
        {hasChildren ? (
          <button onClick={e => { e.stopPropagation(); setOpen(!open); }} className="p-0.5" aria-label={open ? "Collapse" : "Expand"}>{open ? <ChevronDown className="w-3 h-3" /> : <ChevronRight className="w-3 h-3" />}</button>
        ) : <span className="w-4" />}
        <span className="truncate">{component.name || COMPONENT_LABELS[component.type] || component.type}</span>
        <span className="text-[9px] opacity-50 shrink-0">{COMPONENT_LABELS[component.type] || component.type}</span>
        <button onClick={e => { e.stopPropagation(); onDelete(component.id); }} aria-label="Delete" className="ml-auto opacity-0 group-hover:opacity-100 p-0.5 hover:bg-red-500/20 rounded text-red-400"><Trash2 className="w-3 h-3" /></button>
      </div>
      {open && hasChildren && component.children.map(child => (
        <LayerTreeItem key={child.id} component={child} depth={depth + 1} selectedId={selectedId} drag={drag} onSelect={onSelect} onDelete={onDelete} />
      ))}
    </div>
  );
};

const LayersPanel: React.FC<{
  components: EditorComponent[]; selectedId: string | null;
  onSelect: (id: string) => void; onDelete: (id: string) => void;
  onMove: (id: string, to: Placement) => void; onDraggingChange: (dragging: boolean) => void;
}> = ({ components, selectedId, onSelect, onDelete, onMove, onDraggingChange }) => {
  const [dragId, setDragId] = useState<string | null>(null);
  const [indicator, setIndicator] = useState<LayerDrag["indicator"]>(null);
  const dragged = dragId ? findComponent(components, dragId) : null;
  const end = () => { setDragId(null); setIndicator(null); onDraggingChange(false); };
  const drag: LayerDrag = {
    id: dragId,
    indicator,
    // Never into itself or its own descendants.
    canDrop: overId => !!dragged && !containsId(dragged, overId),
    start: id => { setDragId(id); onDraggingChange(true); },
    over: (id, zone) => setIndicator({ id, zone }),
    drop: () => {
      if (dragId && indicator) {
        const over = findComponent(components, indicator.id);
        const overLoc = locate(components, indicator.id);
        if (over && overLoc) {
          const to: Placement = indicator.zone === "inside" ? { parentId: over.id, index: over.children.length }
            : indicator.zone === "first" ? { parentId: over.id, index: 0 }
            : { parentId: overLoc.parentId, index: overLoc.index + (indicator.zone === "below" ? 1 : 0) };
          // `moveTo` counts the index after removal.
          const from = locate(components, dragId);
          if (from && from.parentId === to.parentId && from.index < to.index) to.index -= 1;
          onMove(dragId, to);
        }
      }
      end();
    },
    end,
  };
  return (
    <div className="flex flex-col h-full">
      <div className="flex-1 overflow-y-auto p-2 space-y-0.5" style={{ scrollbarWidth: "thin" }}
        onDragLeave={e => { if (!e.currentTarget.contains(e.relatedTarget as Node | null)) setIndicator(null); }}>
        {components.length === 0 ? <p className="text-xs text-gray-600 text-center py-8">No components yet. Add one from the Add tab.</p> : components.map(c => (
          <LayerTreeItem key={c.id} component={c} depth={0} selectedId={selectedId} drag={drag} onSelect={onSelect} onDelete={onDelete} />
        ))}
      </div>
    </div>
  );
};

/* ===================================================================
   SORTABLE CANVAS ITEM (using @dnd-kit)
   =================================================================== */
const SortableItem: React.FC<{
  component: EditorComponent; depth: number; selectedId: string | null;
  device: Device; parentId: string;
  onSelect: (id: string) => void; onUpdate: (comp: EditorComponent) => void;
}> = ({ component, depth, selectedId, device, parentId, onSelect, onUpdate }) => {
  const isSelected = selectedId === component.id;
  const { attributes, listeners, setNodeRef, transform, transition, isDragging } = useSortable({ id: component.id, data: { type: component.type, parentId } });
  const isContainer = CONTAINER_TYPES.has(component.type);
  const [editing, setEditing] = useState<string | null>(null);
  const [imgInput, setImgInput] = useState(false);
  const imgRef = useRef<HTMLInputElement>(null);

  // Hover presets play on the canvas through the Web Animations API, which ranks above dnd-kit's inline styles (spec 0004 AC-7).
  const rootRef = useRef<HTMLDivElement | null>(null);
  const hoverAnimRef = useRef<Animation | null>(null);
  const motion = sanitizeAnimation(component.animation, component.type);
  const hoverPreset = motion?.hover?.preset;
  useEffect(() => () => { hoverAnimRef.current?.cancel(); hoverAnimRef.current = null; }, [hoverPreset, isDragging]);
  const startHover = () => {
    if (!hoverPreset || isDragging || !rootRef.current) return;
    hoverAnimRef.current?.cancel();
    hoverAnimRef.current = playHover(rootRef.current, hoverPreset);
  };
  const endHover = () => { hoverAnimRef.current?.reverse(); };

  const style: React.CSSProperties = {
    ...canvasStyle(component.styles, device),
    transform: CSS.Transform.toString(transform),
    transition,
    opacity: isDragging ? 0.4 : undefined,
    position: "relative" as const,
  };

  const handleInlineEdit = (field: string, value: string) => {
    onUpdate({ ...component, props: { ...component.props, [field]: value } });
    setEditing(null);
  };

  const inlineText = (field: string, text: string, tag?: string, extraStyle?: React.CSSProperties) => {
    if (editing === field) {
      return React.createElement(tag || "div", {
        style: { margin: 0, outline: "none", borderBottom: "1px solid #7c3aed", minWidth: 30, ...extraStyle },
        contentEditable: true,
        suppressContentEditableWarning: true,
        ref: (el: HTMLElement | null) => el && el.focus && setTimeout(() => el.focus(), 0),
        onBlur: (e: React.FocusEvent<HTMLElement>) => handleInlineEdit(field, e.currentTarget.textContent || ""),
        onKeyDown: (e: React.KeyboardEvent) => { if (e.key === "Enter") { e.preventDefault(); (e.target as HTMLElement).blur(); } },
      }, text);
    }
    return React.createElement(tag || "div", {
      style: { margin: 0, cursor: "pointer", ...extraStyle },
      onDoubleClick: () => setEditing(field),
    }, text);
  };

  const childrenIds = component.children.map(c => c.id);

  return (
    <div ref={el => { setNodeRef(el); rootRef.current = el; }} style={style} data-editor-id={component.id}
      data-editor-label={COMPONENT_LABELS[component.type] || component.type} data-selected={isSelected ? "" : undefined}
      className={`relative transition-colors ${isSelected ? "outline outline-2 outline-purple-500 outline-offset-2" : ""} ${isDragging ? "z-50" : ""}`}
      onPointerEnter={startHover} onPointerLeave={endHover}
      onClick={e => {
        e.stopPropagation();
        // Links never navigate while editing; a click only selects (AC-12).
        if ((e.target as HTMLElement).closest("a")) e.preventDefault();
        onSelect(component.id);
      }}
      {...attributes}
      {...listeners}
    >
      {isSelected && (
        <div className="absolute -top-5 left-0 z-20 flex items-center gap-0.5 bg-purple-600 rounded-t-md px-1.5 py-0.5">
          <span className="text-[9px] text-white font-medium">{COMPONENT_LABELS[component.type]}</span>
        </div>
      )}
      {hasOwnLink(component) && (
        <div className="absolute top-1 right-1 z-20 p-0.5 rounded bg-purple-600/90 text-white pointer-events-none" title="Has a link">
          <Link2 className="w-2.5 h-2.5" />
        </div>
      )}
      {motion && (
        <div className={`absolute top-1 ${hasOwnLink(component) ? "right-6" : "right-1"} z-20 p-0.5 rounded bg-purple-600/90 text-white pointer-events-none`} title="Has an animation">
          <Sparkles className="w-2.5 h-2.5" />
        </div>
      )}
      {/* Render based on type */}
      {component.type === "heading" && (
        editing === "text"
          ? inlineText("text", component.props.text || "", component.props.level || "h2")
          : React.createElement(component.props.level || "h2", { style: { margin: 0, cursor: "pointer" }, onDoubleClick: () => setEditing("text") }, component.props.text || "")
      )}
      {component.type === "text" && (
        editing === "text"
          ? inlineText("text", component.props.text || "", "p")
          : <p style={{ margin: 0, cursor: "pointer" }} onDoubleClick={() => setEditing("text")}>{component.props.text}</p>
      )}
      {component.type === "button" && (
        <a href="#" style={{ textDecoration: "none", cursor: "pointer" }}
          onDoubleClick={e => { e.preventDefault(); setEditing("text"); }}>
          {editing === "text" ? inlineText("text", component.props.text || "Button", "span") : (component.props.text || "Button")}
        </a>
      )}
      {component.type === "image" && (
        <div style={{ position: "relative" }} onDoubleClick={() => setImgInput(true)}>
          <img src={component.props.src || "https://placehold.co/600x400"} alt={component.props.alt || ""} style={{ width: "100%", objectFit: "cover" }} loading="lazy" />
          {isSelected && imgInput && (
            <div className="absolute bottom-2 left-2 right-2 z-20 flex gap-1" onClick={e => e.stopPropagation()}>
              <input ref={imgRef} type="text" placeholder="Image URL..." defaultValue={component.props.src || ""}
                className="flex-1 bg-gray-900 border border-purple-500/50 rounded px-2 py-1 text-xs text-white outline-none"
                onKeyDown={e => { if (e.key === "Enter") { onUpdate({ ...component, props: { ...component.props, src: (e.target as HTMLInputElement).value } }); setImgInput(false); } if (e.key === "Escape") setImgInput(false); }}
                onBlur={e => { const v = e.target.value; if (v) onUpdate({ ...component, props: { ...component.props, src: v } }); setImgInput(false); }} />
            </div>
          )}
        </div>
      )}
      {component.type === "video" && (
        <div style={{ position: "relative", paddingBottom: "56.25%", height: 0, overflow: "hidden", borderRadius: "8px" }}>
          <iframe src={component.props.src} style={{ position: "absolute", top: 0, left: 0, width: "100%", height: "100%", border: "none" }} allowFullScreen />
        </div>
      )}
      {component.type === "divider" && <hr style={{ border: "none" }} />}
      {component.type === "spacer" && <div style={{ minHeight: parseInt(component.props.height) || 48 }} />}
      {component.type === "icon" && <span>{component.props.name}</span>}
      {component.type === "hero" && (
        <div style={{ display: "flex", flexDirection: "column", alignItems: "center", gap: 16 }}>
          {inlineText("title", component.props.title || "Hero Title", "h1", { margin: 0, fontSize: 48, fontWeight: 800 })}
          {inlineText("subtitle", component.props.subtitle || "", "p", { margin: 0, fontSize: 18, opacity: 0.7 })}
          {inlineText("cta", component.props.cta || "Get Started", "span", { padding: "12px 24px", background: "#7c3aed", color: "#fff", borderRadius: 8 })}
        </div>
      )}
      {component.type === "navbar" && (
        <nav style={{ display: "flex", alignItems: "center", justifyContent: "space-between" }}>
          {inlineText("brand", component.props.brand || "Logo", "div", { fontWeight: 700, fontSize: 18 })}
          <div style={{ display: "flex", gap: 16 }}>
            {(component.navItems ?? []).map(item => <span key={item.id} style={{ fontSize: 13, opacity: 0.7 }}>{item.label}</span>)}
          </div>
        </nav>
      )}
      {component.type === "footer" && <footer>{inlineText("text", component.props.text || "© 2026", "p", { margin: 0 })}</footer>}
      {component.type === "gallery" && (
        <div style={{ display: "grid", gridTemplateColumns: "repeat(3,1fr)", gap: 12 }}>
          {(component.props.images || "").split(",").map((url: string, i: number) => <img key={i} src={url.trim()} style={{ width: "100%", aspectRatio: "1", objectFit: "cover", borderRadius: 6 }} loading="lazy" />)}
        </div>
      )}
      {component.type === "pricing" && (
        <div style={{ textAlign: "center" }}>
          {inlineText("plan", component.props.plan || "Plan", "h3", { margin: 0 })}
          <div style={{ fontSize: 36, fontWeight: 700 }}>{component.props.price}<span style={{ fontSize: 14, opacity: 0.6 }}>{component.props.period}</span></div>
          {(component.props.features || "").split(",").map((f: string, i: number) => <p key={i} style={{ margin: "4px 0", fontSize: 13 }}>{f.trim()}</p>)}
          <a href="#" style={{ display: "inline-block", padding: "12px 24px", background: "#7c3aed", color: "#fff", borderRadius: 8, textDecoration: "none", marginTop: 12 }}>{component.props.cta}</a>
        </div>
      )}
      {component.type === "testimonial" && (
        <blockquote style={{ fontStyle: "italic" }}><p>"{component.props.quote}"</p><footer style={{ marginTop: 8, fontStyle: "normal", fontSize: 13 }}><strong>{component.props.author}</strong> {component.props.role}</footer></blockquote>
      )}
      {component.type === "faq" && (
        <div><p style={{ fontWeight: 600, marginBottom: 4 }}>{component.props.question}</p><p style={{ opacity: 0.7, fontSize: 13 }}>{component.props.answer}</p></div>
      )}
      {component.type === "contact-form" && (
        <form style={{ display: "flex", flexDirection: "column", gap: 12 }}>
          <input placeholder="Name" style={{ padding: 12, borderRadius: 8, border: "1px solid rgba(255,255,255,0.1)", background: "rgba(255,255,255,0.05)", color: "#fff" }} />
          <input placeholder="Email" style={{ padding: 12, borderRadius: 8, border: "1px solid rgba(255,255,255,0.1)", background: "rgba(255,255,255,0.05)", color: "#fff" }} />
          <textarea placeholder="Message" rows={3} style={{ padding: 12, borderRadius: 8, border: "1px solid rgba(255,255,255,0.1)", background: "rgba(255,255,255,0.05)", color: "#fff" }} />
          <button type="submit" style={{ padding: "12px 24px", background: "#7c3aed", color: "#fff", border: "none", borderRadius: 8, cursor: "pointer" }}>Send</button>
        </form>
      )}
      {component.type === "newsletter-form" && (
        <div style={{ textAlign: "center" }}>
          <h3>Subscribe</h3>
          <div style={{ display: "flex", gap: 8, maxWidth: 400, margin: "12px auto 0" }}>
            <input placeholder={component.props.placeholder || "Email"} style={{ flex: 1, padding: 12, borderRadius: 8, border: "1px solid rgba(255,255,255,0.1)", background: "rgba(255,255,255,0.05)", color: "#fff" }} />
            <button style={{ padding: "12px 24px", background: "#7c3aed", color: "#fff", border: "none", borderRadius: 8, cursor: "pointer" }}>{component.props.cta}</button>
          </div>
        </div>
      )}
      {component.type === "code-block" && <pre style={{ overflowX: "auto" }}><code>{component.props.code}</code></pre>}
      {component.type === "html-embed" && <div dangerouslySetInnerHTML={{ __html: component.props.html || "" }} />}
      {component.type === "map" && <iframe style={{ border: "none", width: "100%", height: 400 }} src={`https://maps.google.com/maps?q=${encodeURIComponent(component.props.address || "New York")}&z=${component.props.zoom || "12"}&output=embed`} loading="lazy" />}
      {component.type === "slider" && (
        <div style={{ overflow: "hidden", position: "relative" }}>
          <div style={{ display: "flex", transition: "transform 0.3s" }}>
            {(component.props.slides || "").split(",").map((s: string, i: number) => <div key={i} style={{ minWidth: "100%", padding: 20 }}>{s.trim()}</div>)}
          </div>
        </div>
      )}
      {component.type === "carousel" && (
        <div style={{ display: "flex", overflowX: "auto", scrollSnapType: "x mandatory", gap: 8 }}>
          {(component.props.images || "").split(",").map((url: string, i: number) => <img key={i} src={url.trim()} style={{ scrollSnapAlign: "start", width: "80%", flexShrink: 0, aspectRatio: "16/10", objectFit: "cover", borderRadius: 8 }} />)}
        </div>
      )}
      {/* Container types render children inside a SortableContext; the feature grid renders its own below */}
      {isContainer && component.type !== "feature-grid" && (
        <div style={{ minHeight: 24 }}>
          {component.children.length === 0 && (
            <div className="text-[10px] text-gray-600 text-center py-3">Drop components here</div>
          )}
          <SortableContext items={childrenIds} strategy={verticalListSortingStrategy}>
            {component.children.map(child => (
              <SortableItem key={child.id} component={child} depth={depth + 1}
                selectedId={selectedId} device={device} parentId={component.id}
                onSelect={onSelect} onUpdate={onUpdate} />
            ))}
          </SortableContext>
        </div>
      )}
      {component.type === "feature-grid" && (
        <div style={{ display: "grid", gridTemplateColumns: `repeat(${component.props.columns || 3}, 1fr)`, gap: 24, minHeight: 24 }}>
          {component.children.length === 0 && (
            <div className="text-[10px] text-gray-600 text-center py-3" style={{ gridColumn: "1 / -1" }}>Drop components here</div>
          )}
          <SortableContext items={childrenIds} strategy={verticalListSortingStrategy}>
            {component.children.map(child => (
              <SortableItem key={child.id} component={child} depth={depth + 1}
                selectedId={selectedId} device={device} parentId={component.id}
                onSelect={onSelect} onUpdate={onUpdate} />
            ))}
          </SortableContext>
        </div>
      )}
    </div>
  );
};

/* ===================================================================
   PAGES PANEL
   =================================================================== */
/* ===================================================================
   MEDIA PICKER (spec 0006): upload or pick from this project's library
   =================================================================== */
const MEDIA_TYPES = ["image/jpeg", "image/png", "image/webp", "image/gif"];
const MAX_IMAGE_BYTES = 5 * 1024 * 1024;
/* Files (spec 0009): the browser checks the extension and size; the server decides from the bytes. */
const FILE_EXTS = ["pdf", "docx", "xlsx", "pptx", "odt", "ods", "odp", "txt", "csv", "zip"];
const MAX_FILE_BYTES = 20 * 1024 * 1024;
const BAD_FILE_TYPE = "Use a PDF, Word, Excel, PowerPoint, OpenDocument, TXT, CSV, or ZIP file.";
const extOf = (name: string) => { const i = name.lastIndexOf("."); return i > 0 ? name.slice(i + 1).toLowerCase() : ""; };

/** Icon by type, compared on the part before `;` (spec 0009 AC-6). */
function fileTypeIcon(mimeType: string): React.ElementType {
  const t = mimeType.split(";")[0].trim();
  if (t === "application/zip") return FileArchive;
  if (t === "text/csv" || t.endsWith(".sheet") || t.endsWith(".spreadsheet")) return FileSpreadsheet;
  if (t.endsWith(".presentation")) return Presentation;
  if (t === "application/pdf" || t === "text/plain" || t.endsWith(".document") || t.endsWith(".text")) return FileText;
  return FileIcon;
}

const formatBytes = (n: number) => n >= 1024 * 1024 ? `${(n / (1024 * 1024)).toFixed(1)} MB` : `${Math.max(1, Math.round(n / 1024))} KB`;


const apiErrorText = (err: unknown, fallback: string): string => {
  const data = isAxiosError(err) ? err.response?.data : undefined;
  return data && typeof data === "object" && typeof (data as { error?: unknown }).error === "string" ? (data as { error: string }).error : fallback;
};

/** "Used in N places" (spec 0006 AC-6, spec 0009 AC-7): sources, background layers, gallery lists, File links, the body background, and the favicon. */
function countMediaUses(pages: Page[], site: SiteStyles, url: string): number {
  let n = 0;
  const inBackground = (value: unknown) => typeof value === "string" && value.includes(url);
  const fileLink = (link: ElementLink | undefined) => link?.kind === "file" && link.url === url;
  for (const page of pages) {
    walkComponents(page.components || [], c => {
      if (c.props?.src === url) n++;
      // File links on the element, its CTA, and navbar items (spec 0009 AC-7).
      if (fileLink(c.link)) n++;
      if (fileLink(c.ctaLink)) n++;
      for (const item of c.navItems ?? []) if (fileLink(item.link)) n++;
      for (const d of ["desktop", "tablet", "mobile"] as Device[]) if (inBackground(c.styles?.[d]?.backgroundImage)) n++;
      if ((c.type === "gallery" || c.type === "carousel") && typeof c.props?.images === "string") {
        n += c.props.images.split(",").filter((s: string) => s.trim() === url).length;
      }
    });
  }
  if (inBackground(site.body?.backgroundImage)) n++;
  if (site.favicon === url) n++;
  return n;
}

/** `image`: opened from an image field, Images only. `link`: from a File link, Files first and Images beside it (spec 0009 AC-5). */
type PickerMode = "image" | "link";
type PickerTab = "image" | "file";

const MediaPicker: React.FC<{
  projectId: string; open: boolean; mode: PickerMode; onClose: () => void;
  onPick: (asset: MediaAsset) => void; usesOf: (url: string) => number;
}> = ({ projectId, open, mode, onClose, onPick, usesOf }) => {
  const [tab, setTab] = useState<PickerTab>("image");
  const [assets, setAssets] = useState<MediaAsset[]>([]);
  const [nextCursor, setNextCursor] = useState<string | null>(null);
  const [usage, setUsage] = useState({ used: 0, limit: 200 * 1024 * 1024 });
  const [status, setStatus] = useState<"loading" | "ready" | "error">("loading");
  const [loadingMore, setLoadingMore] = useState(false);
  const [uploadPct, setUploadPct] = useState<number | null>(null);
  const [message, setMessage] = useState<string | null>(null);
  const [dragOver, setDragOver] = useState(false);
  const [confirm, setConfirm] = useState<{ id: string; uses: number } | null>(null);
  const fileRef = useRef<HTMLInputElement>(null);
  const latestLoad = useRef(0);
  const uploading = uploadPct !== null;

  // Each tab asks for its own kind; the server defaults to images when `kind` is left out.
  const load = useCallback(async (cursor: string | null) => {
    const request = ++latestLoad.current;
    const { data } = await api.get<{ assets: MediaAsset[]; nextCursor: string | null; usedBytes: number; limitBytes: number }>(
      `/api/project/${projectId}/assets`, { params: cursor ? { kind: tab, cursor } : { kind: tab } });
    if (request !== latestLoad.current) return; // a newer load (another tab) owns the list now
    setAssets(prev => cursor ? [...prev, ...data.assets] : data.assets);
    setNextCursor(data.nextCursor);
    setUsage({ used: data.usedBytes, limit: data.limitBytes });
  }, [projectId, tab]);

  useEffect(() => { if (open) setTab(mode === "link" ? "file" : "image"); }, [open, mode]);

  useEffect(() => {
    if (!open) return;
    setStatus("loading"); setConfirm(null);
    load(null).then(() => setStatus("ready")).catch(() => setStatus("error"));
  }, [open, load]);
  useEffect(() => { if (open) setMessage(null); }, [open]);

  const loadMore = () => {
    if (!nextCursor || loadingMore) return;
    setLoadingMore(true);
    load(nextCursor).catch(() => toast.error("Couldn't load more")).finally(() => setLoadingMore(false));
  };

  // The browser checks size and type first; the server checks again from the bytes (spec 0006 AC-4, spec 0009 AC-4).
  const upload = async (file: File | undefined) => {
    if (!file || uploading) return;
    setMessage(null);
    const isImage = MEDIA_TYPES.includes(file.type);
    if (file.size === 0) { setMessage("That file is empty."); return; }
    if (mode === "image" || isImage) {
      if (!isImage) { setMessage("Use a JPEG, PNG, WebP, or GIF image."); return; }
      if (file.size > MAX_IMAGE_BYTES) { setMessage("Images can be up to 5 MB."); return; }
    } else {
      if (!FILE_EXTS.includes(extOf(file.name))) { setMessage(BAD_FILE_TYPE); return; }
      if (file.size > MAX_FILE_BYTES) { setMessage("Files can be up to 20 MB."); return; }
    }
    const form = new FormData();
    form.append("accept", mode === "link" ? "any" : "image");
    form.append("file", file);
    setUploadPct(0);
    try {
      const { data } = await api.post<{ asset: MediaAsset }>(`/api/project/${projectId}/assets`, form, {
        onUploadProgress: e => setUploadPct(e.total ? Math.round((e.loaded / e.total) * 100) : null),
      });
      setUsage(u => ({ ...u, used: u.used + data.asset.size }));
      // A new upload shows in the tab matching its kind; switching tabs reloads it first in the list.
      if (data.asset.kind === tab) { setAssets(prev => [data.asset, ...prev]); setStatus("ready"); }
      else setTab(data.asset.kind);
    } catch (err) {
      setMessage(apiErrorText(err, "Upload failed. Try again."));
    } finally {
      setUploadPct(null);
      if (fileRef.current) fileRef.current.value = "";
    }
  };

  const saveAlt = async (asset: MediaAsset, alt: string) => {
    if (alt.trim() === asset.alt) return;
    try {
      const { data } = await api.patch<{ asset: MediaAsset }>(`/api/project/${projectId}/assets/${asset.id}`, { alt });
      setAssets(prev => prev.map(a => a.id === asset.id ? data.asset : a));
    } catch (err) { toast.error(apiErrorText(err, "Couldn't save the alt text")); }
  };

  const remove = async (asset: MediaAsset) => {
    setConfirm(null);
    try {
      await api.delete(`/api/project/${projectId}/assets/${asset.id}`);
      setAssets(prev => prev.filter(a => a.id !== asset.id));
      setUsage(u => ({ ...u, used: Math.max(0, u.used - asset.size) }));
    } catch (err) { toast.error(apiErrorText(err, "Couldn't delete the upload. Try again.")); }
  };
  const askRemove = (asset: MediaAsset) => {
    const uses = usesOf(asset.url);
    if (uses > 0) setConfirm({ id: asset.id, uses }); else remove(asset);
  };

  return (
    <AnimatePresence>
      {open && (
        <motion.div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 backdrop-blur-sm"
          initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} onClick={onClose}>
          <motion.div role="dialog" aria-modal="true" aria-labelledby="media-picker-title"
            className="w-full max-w-2xl max-h-[80vh] flex flex-col backdrop-blur-xl bg-[#0a0a12]/95 border border-white/10 rounded-3xl shadow-2xl shadow-black/60 overflow-hidden"
            initial={{ opacity: 0, scale: 0.96, y: 12 }} animate={{ opacity: 1, scale: 1, y: 0 }} exit={{ opacity: 0, scale: 0.96, y: 12 }}
            transition={{ type: "spring", stiffness: 340, damping: 28 }}
            onClick={e => e.stopPropagation()}
            onKeyDown={e => { if (e.key === "Escape") { e.stopPropagation(); onClose(); } }}
            onDragOver={e => { if (e.dataTransfer.types.includes("Files")) { e.preventDefault(); setDragOver(true); } }}
            onDragLeave={e => { if (!e.currentTarget.contains(e.relatedTarget as Node | null)) setDragOver(false); }}
            onDrop={e => { e.preventDefault(); setDragOver(false); upload(e.dataTransfer.files[0]); }}>
            <div className="flex items-center justify-between px-5 py-4 border-b border-white/5">
              <div>
                <h2 id="media-picker-title" className="text-sm font-semibold text-white">Project media</h2>
                <p className="text-[10px] text-gray-500">{formatBytes(usage.used)} of {formatBytes(usage.limit)} used · {mode === "link"
                  ? "PDF, Office, OpenDocument, TXT, CSV, or ZIP up to 20 MB · images up to 5 MB"
                  : "JPEG, PNG, WebP, or GIF up to 5 MB"}</p>
              </div>
              <div className="flex items-center gap-2">
                <input ref={fileRef} type="file" className="hidden" onChange={e => upload(e.target.files?.[0])}
                  accept={mode === "link" ? [...FILE_EXTS.map(x => `.${x}`), ...MEDIA_TYPES].join(",") : MEDIA_TYPES.join(",")} />
                <button type="button" autoFocus onClick={() => fileRef.current?.click()} disabled={uploading}
                  className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-purple-600 hover:bg-purple-500 disabled:opacity-50 text-white text-xs font-semibold transition-colors">
                  {uploading ? <Loader2 className="w-3 h-3 animate-spin" /> : <Upload className="w-3 h-3" />}
                  {uploading ? `Uploading ${uploadPct ?? 0}%` : "Upload"}
                </button>
                <button type="button" onClick={onClose} aria-label="Close" className="p-1.5 rounded-lg text-gray-500 hover:text-white hover:bg-white/10 transition-colors"><X className="w-4 h-4" /></button>
              </div>
            </div>
            {message && (
              <p role="alert" className="mx-5 mt-3 flex items-center gap-1.5 px-3 py-2 rounded-lg bg-red-500/10 border border-red-500/20 text-[11px] text-red-300">
                <AlertTriangle className="w-3 h-3 shrink-0" />{message}
              </p>
            )}
            {mode === "link" && (
              <div role="tablist" aria-label="Media type" className="flex gap-1 px-5 pt-3">
                {([["file", "Files"], ["image", "Images"]] as const).map(([value, label]) => (
                  <button key={value} type="button" role="tab" aria-selected={tab === value} onClick={() => setTab(value)}
                    className={`px-3 py-1 rounded-lg text-[11px] font-medium transition-colors ${tab === value ? "bg-purple-500/20 text-purple-200 border border-purple-500/30" : "text-gray-400 hover:text-white border border-transparent"}`}>
                    {label}
                  </button>
                ))}
              </div>
            )}
            <div className={`relative flex-1 overflow-y-auto p-5 ${dragOver ? "ring-2 ring-inset ring-purple-500/60 bg-purple-500/5" : ""}`} style={{ scrollbarWidth: "thin" }}
              onScroll={e => { const el = e.currentTarget; if (el.scrollHeight - el.scrollTop - el.clientHeight < 120) loadMore(); }}>
              {status === "loading" ? (
                <div className="grid grid-cols-3 gap-3">
                  {Array.from({ length: 6 }).map((_, i) => <div key={i} className="aspect-square rounded-xl bg-white/5 animate-pulse" />)}
                </div>
              ) : status === "error" ? (
                <div className="flex flex-col items-center justify-center text-center py-12 gap-2">
                  <AlertTriangle className="w-6 h-6 text-red-400" />
                  <p className="text-xs text-gray-300">Couldn't load this project's media.</p>
                  <button type="button" onClick={() => { setStatus("loading"); load(null).then(() => setStatus("ready")).catch(() => setStatus("error")); }}
                    className="text-[11px] text-purple-300 hover:text-purple-200">Try again</button>
                </div>
              ) : assets.length === 0 ? (
                <div className="flex flex-col items-center justify-center text-center py-12 border-2 border-dashed border-white/10 rounded-2xl">
                  <div className="w-12 h-12 rounded-2xl bg-purple-500/10 border border-purple-500/20 flex items-center justify-center text-purple-400 mb-3">
                    {tab === "file" ? <FileIcon className="w-5 h-5" /> : <Image className="w-5 h-5" />}
                  </div>
                  <h3 className="text-sm font-semibold text-gray-300 mb-1">{tab === "file" ? "No files yet" : "No images yet"}</h3>
                  <p className="text-xs text-gray-600 max-w-xs mb-4">{tab === "file"
                    ? "Upload a PDF, document, or ZIP to offer it as a download."
                    : "Upload your logo or photos, or drop an image anywhere in this window."}</p>
                  <button type="button" onClick={() => fileRef.current?.click()} className="px-3 py-1.5 rounded-lg bg-white/5 border border-white/10 text-xs text-gray-300 hover:text-white hover:border-purple-500/30 transition-colors">{tab === "file" ? "Upload a file" : "Upload an image"}</button>
                </div>
              ) : tab === "file" ? (
                <ul className="space-y-1.5">
                  {assets.map(asset => {
                    const Icon = fileTypeIcon(asset.mimeType);
                    return (
                      <li key={asset.id} className="rounded-xl border border-white/10 bg-white/[0.03]">
                        <div className="flex items-center gap-2 p-2">
                          <button type="button" onClick={() => onPick(asset)} title={`Use ${asset.fileName}`}
                            className="flex-1 min-w-0 flex items-center gap-2.5 text-left rounded-lg focus:outline-none focus:ring-2 focus:ring-purple-500">
                            <span className="w-8 h-8 shrink-0 rounded-lg bg-purple-500/10 border border-purple-500/20 flex items-center justify-center text-purple-300"><Icon className="w-4 h-4" /></span>
                            <span className="min-w-0">
                              <span className="block truncate text-[11px] text-gray-200">{asset.fileName}</span>
                              <span className="block text-[9px] text-gray-600">{formatBytes(asset.size)} · {new Date(asset.createdAt).toLocaleDateString()}</span>
                            </span>
                          </button>
                          <button type="button" onClick={() => askRemove(asset)} aria-label={`Delete ${asset.fileName}`}
                            className="p-1 rounded text-gray-500 hover:text-red-400 hover:bg-red-500/10"><Trash2 className="w-3 h-3" /></button>
                        </div>
                        {confirm?.id === asset.id && (
                          <div className="flex items-center gap-2 px-2 pb-2">
                            <p className="flex-1 text-[10px] text-amber-300">Used in {confirm.uses} place{confirm.uses === 1 ? "" : "s"}. Delete anyway?</p>
                            <button type="button" onClick={() => remove(asset)} className="px-2 py-0.5 rounded bg-red-500/20 text-[10px] text-red-300 hover:bg-red-500/30">Delete</button>
                            <button type="button" onClick={() => setConfirm(null)} className="px-2 py-0.5 rounded bg-white/5 text-[10px] text-gray-400 hover:text-white">Cancel</button>
                          </div>
                        )}
                      </li>
                    );
                  })}
                </ul>
              ) : (
                <div className="grid grid-cols-3 gap-3">
                  {assets.map(asset => (
                    <div key={asset.id} className="group rounded-xl border border-white/10 bg-white/[0.03] overflow-hidden">
                      <button type="button" onClick={() => onPick(asset)} title={`Use ${asset.fileName}`}
                        className="block w-full aspect-square bg-black/40 focus:outline-none focus:ring-2 focus:ring-purple-500">
                        <img src={asset.url} alt={asset.alt} className="w-full h-full object-cover" loading="lazy" />
                      </button>
                      <div className="p-2 space-y-1">
                        <div className="flex items-center gap-1">
                          <span className="flex-1 min-w-0 truncate text-[10px] text-gray-300" title={asset.fileName}>{asset.fileName}</span>
                          <button type="button" onClick={() => askRemove(asset)} aria-label={`Delete ${asset.fileName}`}
                            className="p-0.5 rounded text-gray-500 hover:text-red-400 hover:bg-red-500/10"><Trash2 className="w-3 h-3" /></button>
                        </div>
                        <p className="text-[9px] text-gray-600">{asset.width && asset.height ? `${asset.width}×${asset.height} · ` : ""}{formatBytes(asset.size)}</p>
                        <input defaultValue={asset.alt} placeholder="Default alt text" maxLength={300} aria-label={`Alt text for ${asset.fileName}`}
                          onBlur={e => saveAlt(asset, e.target.value)} onKeyDown={e => { if (e.key === "Enter") (e.target as HTMLInputElement).blur(); }}
                          className="w-full bg-white/5 border border-white/10 rounded px-1.5 py-0.5 text-[10px] text-white placeholder-gray-600 focus:outline-none focus:border-purple-500/40" />
                        {confirm?.id === asset.id && (
                          <div className="space-y-1 pt-1">
                            <p className="text-[10px] text-amber-300">Used in {confirm.uses} place{confirm.uses === 1 ? "" : "s"}. Delete anyway?</p>
                            <div className="flex gap-1">
                              <button type="button" onClick={() => remove(asset)} className="flex-1 py-0.5 rounded bg-red-500/20 text-[10px] text-red-300 hover:bg-red-500/30">Delete</button>
                              <button type="button" onClick={() => setConfirm(null)} className="flex-1 py-0.5 rounded bg-white/5 text-[10px] text-gray-400 hover:text-white">Cancel</button>
                            </div>
                          </div>
                        )}
                      </div>
                    </div>
                  ))}
                </div>
              )}
              {loadingMore ? <div className="flex justify-center pt-4"><Loader2 className="w-4 h-4 animate-spin text-purple-400" /></div>
                : nextCursor && status === "ready" && (
                  <div className="flex justify-center pt-4"><button type="button" onClick={loadMore} className="text-[11px] text-purple-300 hover:text-purple-200">Load more</button></div>
                )}
            </div>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
};

const PagesPanel: React.FC<{
  pages: Page[]; activePageId: string; websiteName: string;
  onSwitchPage: (id: string) => void;
  onAddPage: () => void;
  onRenamePage: (id: string, name: string) => void;
  onDeletePage: (id: string) => void;
  onRenameWebsite: (name: string) => void;
  favicon: string; onFaviconChange: (favicon: string) => void; onChooseImage: ChooseImage;
}> = ({ pages, activePageId, websiteName, onSwitchPage, onAddPage, onRenamePage, onDeletePage, onRenameWebsite, favicon, onFaviconChange, onChooseImage }) => {
  const [editingPageId, setEditingPageId] = useState<string | null>(null);
  const [editingName, setEditingName] = useState("");
  const [editingWebsite, setEditingWebsite] = useState(false);
  const [websiteNameInput, setWebsiteNameInput] = useState(websiteName);
  // The site icon (spec 0006): a typed URL commits on blur or Enter, and only when valid.
  const [iconDraft, setIconDraft] = useState(favicon);
  const [iconError, setIconError] = useState(false);
  useEffect(() => { setIconDraft(favicon); setIconError(false); }, [favicon]);
  const commitIcon = () => {
    const clean = cleanFavicon(iconDraft);
    if (clean === null) { setIconError(true); return; }
    setIconError(false);
    if (clean !== favicon) onFaviconChange(clean);
  };
  return (
    <div className="flex flex-col h-full">
      <div className="p-3 border-b border-white/5 space-y-2">
        {editingWebsite ? (
          <input value={websiteNameInput} onChange={e => setWebsiteNameInput(e.target.value)}
            onBlur={() => { onRenameWebsite(websiteNameInput); setEditingWebsite(false); }}
            onKeyDown={e => { if (e.key === "Enter") { onRenameWebsite(websiteNameInput); setEditingWebsite(false); } if (e.key === "Escape") setEditingWebsite(false); }}
            className="w-full bg-white/5 border border-purple-500/40 rounded px-2 py-1 text-xs text-white outline-none" autoFocus />
        ) : (
          <h3 className="text-xs font-semibold text-white truncate flex items-center gap-1 cursor-pointer hover:text-purple-400" onClick={() => { setWebsiteNameInput(websiteName); setEditingWebsite(true); }}>
            <FileText className="w-3 h-3 shrink-0" /> {websiteName || "Untitled"}
          </h3>
        )}
        <div className="space-y-1">
          <div className="text-[10px] text-gray-500 uppercase tracking-wider">Site icon</div>
          <div className="flex items-center gap-1">
            <div className="w-6 h-6 shrink-0 rounded bg-white/5 border border-white/10 flex items-center justify-center overflow-hidden">
              {favicon ? <img src={favicon} alt="" className="w-full h-full object-contain" /> : <Globe className="w-3 h-3 text-gray-600" />}
            </div>
            <input value={iconDraft} onChange={e => setIconDraft(e.target.value)} onBlur={commitIcon}
              onKeyDown={e => { if (e.key === "Enter") (e.target as HTMLInputElement).blur(); }}
              placeholder="None" aria-label="Site icon URL" aria-invalid={iconError}
              className={`flex-1 min-w-0 bg-white/5 border rounded-lg px-2 py-1 text-[11px] text-white placeholder-gray-600 focus:outline-none ${iconError ? "border-red-500/50" : "border-white/10 focus:border-purple-500/40"}`} />
            {favicon && (
              <button type="button" onClick={() => onFaviconChange("")} aria-label="Remove site icon" className="p-1 rounded text-gray-500 hover:text-red-400"><X className="w-3 h-3" /></button>
            )}
          </div>
          {iconError && <p className="text-[10px] text-red-400">Use an uploaded image or an http(s) address.</p>}
          <ChooseButton onClick={() => onChooseImage(asset => onFaviconChange(asset.url))} />
        </div>
      </div>
      <div className="flex-1 overflow-y-auto p-2 space-y-0.5" style={{ scrollbarWidth: "thin" }}>
        {pages.map(p => (
          <div key={p.id} className={`group flex items-center gap-1 px-2 py-1.5 rounded-lg cursor-pointer text-[11px] transition-colors ${p.id === activePageId ? "bg-purple-500/20 text-purple-300" : "text-gray-400 hover:bg-white/5 hover:text-white"}`}
            onClick={() => onSwitchPage(p.id)}>
            <FileText className="w-3 h-3 shrink-0 opacity-50" />
            {editingPageId === p.id ? (
              <input value={editingName} onChange={e => setEditingName(e.target.value)}
                onBlur={() => { onRenamePage(p.id, editingName); setEditingPageId(null); }}
                onKeyDown={e => { if (e.key === "Enter") { onRenamePage(p.id, editingName); setEditingPageId(null); } if (e.key === "Escape") setEditingPageId(null); }}
                className="flex-1 bg-white/5 border border-purple-500/40 rounded px-1 py-0.5 text-[11px] text-white outline-none" autoFocus
                onClick={e => e.stopPropagation()} />
            ) : (
              <span className="flex-1 truncate">{p.name}</span>
            )}
            {p.id !== "page-1" && (
              <button onClick={e => { e.stopPropagation(); onDeletePage(p.id); }} className="opacity-0 group-hover:opacity-100 p-0.5 hover:bg-red-500/20 rounded text-red-400">
                <X className="w-3 h-3" />
              </button>
            )}
            <button onClick={e => { e.stopPropagation(); setEditingPageId(p.id); setEditingName(p.name); }} className="opacity-0 group-hover:opacity-100 p-0.5 hover:bg-white/10 rounded text-gray-500">
              <Edit3 className="w-3 h-3" />
            </button>
          </div>
        ))}
      </div>
      <div className="p-2 border-t border-white/5">
        <button onClick={onAddPage} className="w-full flex items-center justify-center gap-1 px-2 py-1.5 rounded-lg text-[11px] text-gray-400 hover:text-white hover:bg-white/5 transition-colors">
          <Plus className="w-3 h-3" /> Add Page
        </button>
      </div>
    </div>
  );
};

/* ===================================================================
   TOOLBAR
   =================================================================== */
const EditorToolbar: React.FC<{
  device: Device; onDeviceChange: (d: Device) => void;
  onUndo: () => void; onRedo: () => void; canUndo: boolean; canRedo: boolean;
  onSave: () => void; saving: boolean; saved: boolean; preview: boolean;
  onPreviewToggle: () => void;
  projectName: string; onBack: () => void;
}> = ({ device, onDeviceChange, onUndo, onRedo, canUndo, canRedo, onSave, saving, saved, preview, onPreviewToggle, projectName, onBack }) => (
  <header className="h-12 border-b border-white/10 bg-black/40 backdrop-blur-xl px-4 flex items-center justify-between shrink-0 z-30">
    <div className="flex items-center gap-3">
      <button onClick={onBack} className="p-1.5 rounded-lg hover:bg-white/10 text-gray-400 hover:text-white transition-colors"><ArrowLeft className="w-4 h-4" /></button>
      <h1 className="text-sm font-semibold text-white truncate max-w-[160px]">{projectName || "Untitled"}</h1>
    </div>
    <div className="flex items-center gap-1.5">
      <div className="flex items-center gap-0.5 p-0.5 bg-white/5 border border-white/10 rounded-lg">
        {(["desktop", "tablet", "mobile"] as Device[]).map(d => (
          <button key={d} onClick={() => onDeviceChange(d)} className={`p-1.5 rounded-md transition-colors ${device === d ? "bg-purple-500/20 text-purple-400" : "text-gray-500 hover:text-gray-300"}`}>{DEVICE_ICONS[d]}</button>
        ))}
      </div>
      <div className="w-px h-5 bg-white/10 mx-1" />
      <button onClick={onUndo} disabled={!canUndo} title="Undo (Ctrl+Z)" aria-label="Undo" className="p-1.5 rounded-lg hover:bg-white/10 text-gray-500 hover:text-white disabled:opacity-30 transition-colors"><Undo2 className="w-3.5 h-3.5" /></button>
      <button onClick={onRedo} disabled={!canRedo} title="Redo (Ctrl+Shift+Z)" aria-label="Redo" className="p-1.5 rounded-lg hover:bg-white/10 text-gray-500 hover:text-white disabled:opacity-30 transition-colors"><Redo2 className="w-3.5 h-3.5" /></button>
      <div className="w-px h-5 bg-white/10 mx-1" />
      <button onClick={onSave} disabled={saving} className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-purple-600 hover:bg-purple-500 disabled:opacity-50 text-white text-xs font-semibold transition-colors">
        {saving ? <Loader2 className="w-3 h-3 animate-spin" /> : <Save className="w-3 h-3" />}{saving ? "Saving" : saved ? "Saved" : "Save"}
      </button>
      <button onClick={onPreviewToggle} title="Preview" aria-label="Preview" className={`p-1.5 rounded-lg transition-colors ${preview ? "bg-purple-500/20 text-purple-400" : "hover:bg-white/10 text-gray-500 hover:text-white"}`}>{preview ? <EyeOff className="w-3.5 h-3.5" /> : <Eye className="w-3.5 h-3.5" />}</button>
    </div>
  </header>
);

/* ===================================================================
   PREVIEW MODE
   =================================================================== */
const PreviewMode: React.FC<{ html: string; device: Device }> = ({ html, device }) => {
  const iframeRef = useRef<HTMLIFrameElement>(null);
  useEffect(() => {
    if (iframeRef.current) {
      const doc = iframeRef.current.contentDocument || iframeRef.current.contentWindow?.document;
      if (doc) { doc.open(); doc.write(withPreviewLinkGuard(html)); doc.close(); }
    }
  }, [html]);
  return (
    <div className="flex-1 flex items-start justify-center p-4 overflow-auto bg-gray-950">
      <div style={{ width: DEVICE_WIDTHS[device], maxWidth: "100%", transition: "width 0.3s" }}>
        <iframe ref={iframeRef} title="Preview" className="w-full border border-white/10 rounded-lg bg-white" style={{ height: "calc(100vh - 100px)" }} />
      </div>
    </div>
  );
};

/* ===================================================================
   UNDO HISTORY: one stack per page (spec 0005 AC-12)
   =================================================================== */
type PageHistory = { entries: HistoryEntry[]; index: number };
type HistoryState = Record<string, PageHistory>;
type HistoryAction =
  | { type: "init"; pageId: string; components: EditorComponent[]; now: number }
  | { type: "push"; pageId: string; components: EditorComponent[]; description: string; mergeKey?: string; now: number }
  | { type: "undo" | "redo" | "drop"; pageId: string };

const MERGE_WINDOW_MS = 600;

function historyReducer(state: HistoryState, action: HistoryAction): HistoryState {
  const page = state[action.pageId];
  switch (action.type) {
    case "init":
      if (page) return state;
      return { ...state, [action.pageId]: { entries: [{ components: action.components, timestamp: action.now, description: "Loaded" }], index: 0 } };
    case "push": {
      const entry: HistoryEntry = { components: action.components, timestamp: action.now, description: action.description, mergeKey: action.mergeKey };
      if (!page) return { ...state, [action.pageId]: { entries: [entry], index: 0 } };
      const top = page.entries[page.entries.length - 1];
      // Sliding merge: the same element edited again within the window replaces the top step.
      if (action.mergeKey && top.mergeKey === action.mergeKey && page.index === page.entries.length - 1 && action.now - top.timestamp < MERGE_WINDOW_MS) {
        return { ...state, [action.pageId]: { entries: [...page.entries.slice(0, -1), entry], index: page.index } };
      }
      return { ...state, [action.pageId]: { entries: [...page.entries.slice(0, page.index + 1), entry], index: page.index + 1 } };
    }
    case "undo":
      if (!page || page.index === 0) return state;
      return { ...state, [action.pageId]: { ...page, index: page.index - 1 } };
    case "redo":
      if (!page || page.index >= page.entries.length - 1) return state;
      return { ...state, [action.pageId]: { ...page, index: page.index + 1 } };
    case "drop": {
      const { [action.pageId]: _dropped, ...rest } = state;
      return rest;
    }
  }
}

const crumbText = (text: string) => text.length > 16 ? `${text.slice(0, 15)}…` : text;

const isTypingTarget =(target: EventTarget | null): boolean =>
  target instanceof HTMLElement && (["INPUT", "TEXTAREA", "SELECT"].includes(target.tagName) || target.isContentEditable);

/* ===================================================================
   SELECTION TOOLBAR: a fixed overlay, so element styles never touch it (AC-2)
   =================================================================== */
const SelectionToolbar: React.FC<{
  targetId: string; scrollEl: HTMLElement | null; watch: unknown;
  canParent: boolean; canUp: boolean; canDown: boolean;
  onParent: () => void; onUp: () => void; onDown: () => void; onDuplicate: () => void; onDelete: () => void;
}> = ({ targetId, scrollEl, watch, canParent, canUp, canDown, onParent, onUp, onDown, onDuplicate, onDelete }) => {
  const [pos, setPos] = useState<{ top: number; left: number; above: boolean } | null>(null);
  useEffect(() => {
    const place = () => {
      const el = document.querySelector(`[data-editor-id="${window.CSS.escape(targetId)}"]`);
      if (!el || !scrollEl) return setPos(null);
      const r = el.getBoundingClientRect();
      const view = scrollEl.getBoundingClientRect();
      if (r.bottom < view.top || r.top > view.bottom) return setPos(null);
      const above = r.top - 30 >= view.top;
      setPos({ top: above ? r.top - 4 : r.bottom + 4, left: Math.max(r.right, view.left + 140), above });
    };
    place();
    scrollEl?.addEventListener("scroll", place, { passive: true });
    window.addEventListener("resize", place);
    // Device switches and content changes resize the canvas.
    const canvas = scrollEl?.querySelector(".editor-canvas");
    const observer = canvas ? new ResizeObserver(place) : null;
    if (canvas) observer?.observe(canvas);
    return () => { scrollEl?.removeEventListener("scroll", place); window.removeEventListener("resize", place); observer?.disconnect(); };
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
  const [leftTab, setLeftTab] = useState<"pages" | "layers" | "add">("layers");
  const [layersDragging, setLayersDragging] = useState(false);
  const [canvasScrollEl, setCanvasScrollEl] = useState<HTMLDivElement | null>(null);
  // The last copied element, for when the system clipboard cannot be read.
  const clipboardRef = useRef<EditorComponent | null>(null);
  const [saving, setSaving] = useState(false);
  const [saved, setSaved] = useState(true);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [dragId, setDragId] = useState<string | null>(null);
  // Read only here: the residual sheet, fonts, script, and body styles of a plain CSS site (spec 0003).
  const [siteStyles, setSiteStyles] = useState<SiteStyles>({});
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

  // Debug logging
  console.log("[DEBUG] Current Page:", activePage?.id, activePage?.name);
  console.log("[DEBUG] Components count:", components.length);
  console.log("[DEBUG] Pages:", pages.length);
  console.log("[DEBUG] Loading:", loading);
  console.log("[DEBUG] Error:", error);

  const dbgStatus = {
    fetchSuccess: !loading && !error,
    databaseSuccess: pages.length > 0,
    schemaSuccess: components.length > 0,
    renderSuccess: components.length > 0,
    pagesCount: pages.length,
    componentsCount: components.length,
    hasSelected: !!selected,
    projectId,
  };
  console.log("[DEBUG] Status:", dbgStatus);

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
    if (target) {
      next = next.map(p => p.id !== target.pageId ? p : {
        ...p,
        components: replaceComponent(p.components, target.targetId, c => c.anchor ? c : { ...c, anchor: uniqueAnchor(c.name || c.type, next) }),
      });
    }
    setPages(next);
    const active = next.find(p => p.id === activePageId);
    if (active) dispatchHistory({ type: "push", pageId: activePageId, components: active.components, description: "Link", mergeKey: `edit:${updated.id}`, now: Date.now() });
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
  const insertComponent = useCallback((comp: EditorComponent, description: string) => {
    const { parentId, index } = insertionPoint(components, selectedId);
    if (linkConflict(components, comp, parentId)) { toast.error(LINK_REFUSAL); return; }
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
      if (linkConflict(removeComponent(components, id), moving, to.parentId)) toast.error(LINK_REFUSAL);
      return;
    }
    commit(next, description);
  }, [components, commit]);

  const handleAddComponent = useCallback((type: ComponentType) => {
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
    insertComponent(newComp, `Added ${type}`);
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

  const handleSave = useCallback(async () => {
    if (!projectId) return;
    setSaving(true);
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
      setSaved(true);
      toast.success("Saved");
    } catch { toast.error("Save failed"); }
    setSaving(false);
  }, [projectId, pages, websiteName, siteStyles.favicon, faviconDirty]);

  const handlePublish = useCallback(async () => {
    try {
      const { data } = await api.post(`/api/editing/page/${projectId}/publish`);
      toast.success(data.isPublished ? "Published" : "Unpublished");
    } catch { toast.error("Publish failed"); }
  }, [projectId]);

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

  // Auto-save every 10 seconds
  useEffect(() => {
    if (saved) return;
    const timer = setTimeout(() => handleSave(), 10000);
    return () => clearTimeout(timer);
  }, [saved, handleSave]);

  // Load website data from API
  useEffect(() => {
    (async () => {
      try {
        console.log("[DEBUG] Project ID:", projectId);
        console.log("[DEBUG] Fetching Project from /api/editor/${projectId}");
        const { data } = await api.get(`/api/editor/${projectId}`);
        console.log("[DEBUG] Project Response:", JSON.stringify(data, null, 2));

        setWebsiteName(data.name || "Untitled");
        setSiteStyles(data.globalStyles && typeof data.globalStyles === "object" ? data.globalStyles : {});
        console.log("[DEBUG] Website name:", data.name);

        const rawPages: Page[] = data.pages && data.pages.length > 0 ? data.pages : [{ id: "page-1", name: "Home", slug: "/", components: [] }];
        // Old button link strings and comma navbars convert here; the next auto save stores the new shape.
        const { pages: loadedPages, changed } = normalizeLoadedPages(rawPages);
        if (changed) setSaved(false);
        console.log("[DEBUG] Loaded pages count:", loadedPages.length);
        loadedPages.forEach((p: any, i: number) => {
          console.log(`[DEBUG] Page ${i}:`, p.id, p.name, "components:", p.components?.length || 0);
        });

        setPages(loadedPages);
        setActivePageId(loadedPages[0].id);
        const initialComps = loadedPages[0].components || [];
        console.log("[DEBUG] Initial components count:", initialComps.length);
        console.log("[DEBUG] Components:", JSON.stringify(initialComps.slice(0, 2), null, 2));
        console.log("[DEBUG] Fetch Success - State initialized");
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

  // Shortcuts listen on window, so they survive focus loss after a delete or toolbar action (AC-6).
  const keyHandlerRef = useRef<(e: KeyboardEvent) => void>(() => {});
  keyHandlerRef.current = (e: KeyboardEvent) => {
    const mod = e.ctrlKey || e.metaKey;
    const key = e.key.toLowerCase();
    if (mod && key === "s") { e.preventDefault(); handleSave(); return; }
    // The media picker is a modal: editor shortcuts and paste wait until it closes.
    if (preview || picker || isTypingTarget(e.target)) return;
    if (mod && key === "z") { e.preventDefault(); if (e.shiftKey) handleRedo(); else handleUndo(); return; }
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
      document.querySelector(`[data-editor-id="${id}"]`)?.scrollIntoView({ block: "nearest" });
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

  return (
    <div className="h-screen flex flex-col bg-[#030712] text-gray-100 overflow-hidden selection:bg-purple-500/30">
      <style>{CANVAS_HOVER_CSS}</style>
      <MediaPicker projectId={projectId} open={picker !== null} mode={picker?.mode ?? "image"} onClose={() => setPicker(null)}
        onPick={asset => { picker?.onPick(asset); setPicker(null); }}
        usesOf={url => countMediaUses(pages, siteStyles, url)} />
      <EditorToolbar
        device={device} onDeviceChange={setDevice}
        onUndo={handleUndo} onRedo={handleRedo} canUndo={canUndo} canRedo={canRedo}
        onSave={handleSave} saving={saving} saved={saved}
        preview={preview} onPreviewToggle={() => setPreview(p => !p)}
        projectName={websiteName} onBack={() => navigate(-1)}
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
              <div style={{ ...canvasBodyStyle, width: DEVICE_WIDTHS[device], maxWidth: "100%", minHeight: "calc(100vh - 100px)", transition: "width 0.3s" }}
                className={`editor-canvas relative bg-transparent ${dragId || layersDragging ? "editor-dragging" : ""}`}>
                {components.length === 0 ? (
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
          {selectedId && selectedLoc && !dragId && !layersDragging && (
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
          <button onClick={handlePublish} className="flex items-center gap-1 text-[10px] text-gray-500 hover:text-purple-400 transition-colors">
            <Globe className="w-3 h-3" />Publish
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
