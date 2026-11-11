import { type ExportState, type InlineLinkResolver, elementAttrs, inlineLinkResolver, renderElement, siteDocument } from "@/lib/siteStyles";
import { type SiteLogo, logoMarkup } from "@/lib/logo";
import type { Page, ElementLink, EditorComponent, SiteStyles } from "@/types/editor";
import { walkComponents, isValidAnchor, normalizeUrl, isMediaFileUrl, cleanDownloadName, escapeAttr, LINKABLE_TYPES, PAGE_SWITCHER_SCRIPT, withStartHash } from "@/lib/links";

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
  /** Adds `data-editor-id` to every element, for the frame canvas (spec 0013). */
  editor: boolean;
  /** Inline Page and Section links inside text blocks (spec 0015). */
  resolveLink: InlineLinkResolver;
}

/** One more copy of the site logo, or nothing when the site has none. */
const logoCopy = (ctx: RenderCtx): string => ctx.logo ? logoMarkup(ctx.logo, ++ctx.logoCopies) : "";

function buildRenderCtx(pages: Page[], logo: SiteLogo | null = null, editor = false): RenderCtx {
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
  return { pageSlugs, anchors, state: { styled: [], animated: false }, logo, logoCopies: 0, editor, resolveLink: inlineLinkResolver(pageSlugs, anchors) };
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
  const ownLink = !insideLink && LINKABLE_TYPES.has(comp.type) && (comp.type !== "element" || comp.tag === "a") ? linkAttrs(comp.link, ctx) : null;
  const inLink = insideLink || ownLink !== null;
  // Real elements keep their real spacing, so nothing is added between their children.
  const childrenHtml = comp.children.filter(c => !c.hidden).map(c => renderComponentHtml(c, ctx, inLink)).join(comp.type === "element" ? "" : "\n");
  if (comp.type === "element") {
    return renderElement(comp, { link: ownLink, children: childrenHtml, anchor: ctx.anchors.get(comp.id)?.anchor, state: ctx.state, editor: ctx.editor, resolveLink: ctx.resolveLink });
  }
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
    const attrs = (anchor ? ` id="${escapeAttr(anchor.anchor)}"` : "") + elementAttrs(comp, ctx.state) + (ctx.editor ? ` data-editor-id="${escapeAttr(comp.id)}"` : "");
    html = html.replace(/ style=""/g, "").replace(/^<([a-zA-Z][a-zA-Z0-9]*)/, `<$1${attrs}`);
  }
  // An embed has no outer element of its own, so the frame canvas gives it one to select.
  if (ctx.editor && comp.type === "html-embed") html = `<div data-editor-id="${escapeAttr(comp.id)}">${html}</div>`;
  // A linked image or icon keeps its attributes: the `display:contents` link draws no box.
  if (ownLink && (comp.type === "image" || comp.type === "icon")) html = `<a ${ownLink} style="display:contents">${html}</a>`;
  return html;
};

/** All pages as one document, like the published site; `startHash` picks the page Preview opens on. */
export function generateHtml(pages: Page[], startHash: string, site: SiteStyles, options: { editor?: boolean } = {}): string {
  const ctx = buildRenderCtx(pages, site.logo ?? null, options.editor ?? false);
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
