import type { CSSProperties } from "react";
import type { Device, EditorComponent, SiteStyles, StyleProperties } from "@/types/editor";
import { escapeAttr, normalizeUrl } from "@/lib/links";
import { ANIMATION_BODY_SCRIPT, ANIMATION_HEAD_SCRIPT, ANIMATION_SHEET, animationAttrs } from "@/lib/animations";

/**
 * Site level styles and the export document for plain CSS projects (spec 0003).
 * Mirrors `Ai-Website-API/lib/siteStyles.ts`; keep the document shape and the
 * safety rules in step.
 */

const FONT_LIMIT = 10;
const LEGACY_BODY = "margin:0;background:#030712;color:#f1f5f9;font-family:system-ui,-apple-system,sans-serif";
const TAILWIND_SCRIPT = '<script src="https://cdn.tailwindcss.com"></script>';
/** Ids allowed in `data-c`: uuids from the importer and `e12_ab3cd` ids from the editor. */
const SAFE_ID = /^[A-Za-z0-9_-]{1,64}$/;

export function isFontLink(url: string): boolean {
  try { return new URL(url).origin === "https://fonts.googleapis.com"; } catch { return false; }
}

/** Keeps only `[A-Za-z0-9_-]` class tokens; `apx-` tokens are live animation state, never site classes. */
export function cleanClassName(value: string | null | undefined): string {
  return (value ?? "").split(/\s+/).filter(t => /^[A-Za-z0-9_-]+$/.test(t) && !t.startsWith("apx-")).join(" ");
}

/** Collected while rendering: components that need a `[data-c]` rule, and whether anything animates. */
export interface ExportState {
  styled: EditorComponent[];
  animated: boolean;
}

/** Tablet and mobile store deltas; every reader layers desktop, then tablet, then mobile (AC-9). */
export function layeredStyles(styles: EditorComponent["styles"] | undefined, device: Device): StyleProperties {
  if (!styles) return {};
  if (device === "desktop") return { ...styles.desktop };
  if (device === "tablet") return { ...styles.desktop, ...styles.tablet };
  return { ...styles.desktop, ...styles.tablet, ...styles.mobile };
}

/** Layered styles as a React inline style for the editor canvas; `backgroundGradient` draws as `backgroundImage`. */
export function canvasStyle(styles: EditorComponent["styles"] | undefined, device: Device): CSSProperties {
  const { backgroundGradient, ...rest } = layeredStyles(styles, device);
  const out = rest as CSSProperties;
  return backgroundGradient ? { ...out, backgroundImage: backgroundGradient } : out;
}

/** `<\/` reads the same as `</` inside CSS and JS strings, but can never close the tag. */
function escapeClose(text: string, tag: "style" | "script"): string {
  return text.replace(new RegExp(`</(${tag})`, "gi"), "<\\/$1");
}

function cssProperty(key: string): string {
  if (key === "backgroundGradient") return "background-image";
  return key.replace(/[A-Z]/g, m => "-" + m.toLowerCase());
}

/** `prop:value` pairs for a style object; a value holding `{` or `}` is dropped. */
export function declarations(styles: StyleProperties | undefined): string {
  return Object.entries(styles ?? {})
    .filter(([, v]) => v !== undefined && v !== null && v !== "" && !/[{}]/.test(String(v)))
    .map(([k, v]) => `${cssProperty(k)}:${String(v)}`)
    .join(";");
}

function hasStyles(comp: EditorComponent): boolean {
  const s = comp.styles;
  return !!s && (["desktop", "tablet", "mobile"] as const).some(d => declarations(s[d]) !== "");
}

/**
 * The `data-c`, `class`, and `data-apx-*` attributes for a component's outer
 * element. A component with styles is added to `state.styled`, which feeds the
 * generated sheet; an animated one sets `state.animated`.
 */
export function elementAttrs(comp: EditorComponent, state: ExportState): string {
  let attrs = "";
  if (SAFE_ID.test(comp.id) && hasStyles(comp)) {
    attrs += ` data-c="${comp.id}"`;
    state.styled.push(comp);
  }
  const cls = cleanClassName(comp.className);
  if (cls) attrs += ` class="${cls}"`;
  const anim = animationAttrs(comp.animation, comp.type);
  if (anim) {
    attrs += anim;
    state.animated = true;
  }
  return attrs;
}

/** One `[data-c]` rule per styled component, tablet and mobile deltas in their media blocks. */
function elementRules(styled: EditorComponent[]): string {
  const base: string[] = [];
  const tablet: string[] = [];
  const mobile: string[] = [];
  for (const c of styled) {
    const sel = `[data-c="${c.id}"]`;
    const d = declarations(c.styles?.desktop);
    const t = declarations(c.styles?.tablet);
    const m = declarations(c.styles?.mobile);
    if (d) base.push(`${sel}{${d}}`);
    if (t) tablet.push(`${sel}{${t}}`);
    if (m) mobile.push(`${sel}{${m}}`);
  }
  let out = base.join("\n");
  if (tablet.length) out += `\n@media (max-width: 1024px){\n${tablet.join("\n")}\n}`;
  if (mobile.length) out += `\n@media (max-width: 640px){\n${mobile.join("\n")}\n}`;
  return out.trim();
}

/** The full published document around a rendered body (spec 0003 export). */
/** Mirrors `cleanFavicon` in the API: `""`, a `/media/` path, or an http(s) URL; `null` when invalid (spec 0006). */
export function cleanFavicon(value: unknown): string | null {
  if (typeof value !== "string" || value.length > 2000) return null;
  const text = value.trim();
  if (text === "" || /^\/media\/[^\s"'<>]+$/.test(text)) return text;
  const url = normalizeUrl(text);
  return url && /^https?:/i.test(url) ? url : null;
}

export function siteDocument(body: string, state: ExportState, site: SiteStyles = {}): string {
  const css = site.mode === "css";
  const fonts = (site.fontLinks ?? []).filter(isFontLink).slice(0, FONT_LIMIT)
    .map(href => `<link rel="stylesheet" href="${escapeAttr(href)}">`).join("");
  const bodyRule = css ? declarations(site.body) : LEGACY_BODY;
  const rules = [bodyRule ? `body{${bodyRule}}` : "", elementRules(state.styled)].filter(Boolean).join("\n");
  // Animation presets (spec 0004): only when something animates, after the generated sheet so presets win ties.
  const anim = state.animated;
  const favicon = cleanFavicon(site.favicon);
  // Mirrors the API: the design direction (spec 0007) is written back as a meta tag when valid.
  const direction = ["minimal", "bold", "editorial"].includes(site.direction ?? "") ? site.direction : null;
  const head = '<meta charset="UTF-8"><meta name="viewport" content="width=device-width,initial-scale=1.0">'
    + (direction ? `<meta name="apexium-direction" content="${direction}">` : "")
    + (favicon ? `<link rel="icon" href="${escapeAttr(favicon)}">` : "")
    + fonts
    + (css ? "" : TAILWIND_SCRIPT)
    + (css && site.css ? `<style data-apexium-site>${escapeClose(site.css, "style")}</style>` : "")
    + (rules ? `<style data-apexium-elements>${escapeClose(rules, "style")}</style>` : "")
    + (anim ? `<style data-apexium-anim>${ANIMATION_SHEET}</style>${ANIMATION_HEAD_SCRIPT}` : "");
  const script = (anim ? ANIMATION_BODY_SCRIPT : "")
    + (css && site.script ? `<script data-apexium-site>${escapeClose(site.script, "script")}</script>` : "");
  return `<!DOCTYPE html><html lang="en"><head>${head}</head><body>${body}${script}</body></html>`;
}

/** Allowed font links, for loading the site's fonts into the editor document. */
export function editorFontLinks(site: SiteStyles): string[] {
  return (site.fontLinks ?? []).filter(isFontLink).slice(0, FONT_LIMIT);
}
