/**
 * The site logo (spec 0008), editor copy. The shared section below is copied
 * from `Ai-Website-API/lib/logo.ts`; keep the two identical. This copy only
 * improves feedback in the editor: the server cleans every logo again on save.
 */

// ─── Shared with the editor copy (keep identical) ────────────────────────────

export type LogoSource = 'ai' | 'user';

export interface SiteLogo {
  /** Output of the logo cleaner: root `<svg>` with a `viewBox`, at most 8 KB. */
  svg: string;
  source: LogoSource;
}

export const LOGO_ATTR = 'data-apexium-logo';
export const LOGO_MAX_BYTES = 8 * 1024;
/** Input longer than this is rejected before parsing. */
export const LOGO_MAX_INPUT = 64 * 1024;
/** The cleaner sets `height="28"`; a 6 to 1 `viewBox` therefore stays within 168px. */
export const LOGO_MARKER_STYLE = 'display:inline-flex;align-items:center;max-width:168px';

const SVG_NS = 'http://www.w3.org/2000/svg';

const canonical = (names: string[]) => new Map(names.map(n => [n.toLowerCase(), n]));

const ELEMENT_NAMES = canonical([
  'svg', 'g', 'path', 'circle', 'ellipse', 'rect', 'line', 'polyline', 'polygon',
  'defs', 'linearGradient', 'radialGradient', 'stop', 'title',
]);

const ATTR_NAMES = canonical([
  'viewBox', 'xmlns', 'fill', 'fill-rule', 'clip-rule', 'stroke', 'stroke-width', 'stroke-linecap',
  'stroke-linejoin', 'opacity', 'fill-opacity', 'stroke-opacity', 'd', 'cx', 'cy', 'r', 'rx', 'ry',
  'x', 'y', 'x1', 'y1', 'x2', 'y2', 'width', 'height', 'points', 'transform', 'id', 'offset',
  'stop-color', 'stop-opacity', 'gradientUnits', 'gradientTransform', 'role', 'aria-label',
  'aria-hidden', 'focusable',
]);

const SHAPES = new Set(['path', 'circle', 'ellipse', 'rect', 'line', 'polyline', 'polygon']);
const COLOR_ATTRS = new Set(['fill', 'stroke', 'stop-color']);
/** The cleaner writes these on the root itself, so input values are dropped there. */
const ROOT_SET = new Set(['xmlns', 'viewBox', 'width', 'height', 'aria-hidden', 'focusable', 'role', 'aria-label']);

/** Per copy prefixes from an earlier render; stripped so stored ids stay canonical. */
const COPY_PREFIX = /^(?:apx-logo-\d+-)+/;
const VALID_ID = /^[A-Za-z_][\w.-]{0,63}$/;
const TOKEN_COLOR = /^var\(--color-[a-z0-9-]+\)$/;
const NUMBER = /^[-+]?(?:\d+\.?\d*|\.\d+)(?:e[-+]?\d+)?$/i;

function escapeXml(value: string): string {
  return value.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
}

/** Four numbers, positive size, no wider or taller than 6 to 1; normalized to single spaces. */
function cleanViewBox(value: string | null): string | null {
  if (!value) return null;
  const parts = value.trim().split(/[\s,]+/);
  if (parts.length !== 4 || !parts.every(p => NUMBER.test(p))) return null;
  const [x, y, w, h] = parts.map(Number) as [number, number, number, number];
  if (!(w > 0 && h > 0) || Math.max(w / h, h / w) > 6) return null;
  return [x, y, w, h].join(' ');
}

/** `url(#id)` to its bare id (copy prefix stripped), else `null`. */
function localRef(value: string): string | null {
  const match = /^url\(\s*#([^)\s]+)\s*\)$/i.exec(value.trim());
  return match ? match[1]!.replace(COPY_PREFIX, '') : null;
}

function cleanId(value: string): string | null {
  const id = value.trim().replace(COPY_PREFIX, '');
  return VALID_ID.test(id) ? id : null;
}

/** Element children of `el` that the allowlist keeps (a nested `<svg>` is removed). */
function keptChildren(el: Element): Element[] {
  return Array.from(el.children).filter(c => {
    const name = ELEMENT_NAMES.get(c.localName.toLowerCase());
    return name !== undefined && name !== 'svg';
  });
}

function collectIds(el: Element, ids: Set<string>): void {
  for (const child of keptChildren(el)) {
    const id = child.getAttribute('id');
    const clean = id === null ? null : cleanId(id);
    if (clean) ids.add(clean);
    collectIds(child, ids);
  }
}

function cleanValue(key: string, raw: string, ids: Set<string>, mode: LogoSource): string | null {
  const value = raw.trim();
  const squashed = value.toLowerCase().replace(/\s+/g, '');
  if (/javascript:|vbscript:|data:|expression\(/.test(squashed)) return null;
  if (key === 'id') return cleanId(value);
  if ((key === 'transform' || key === 'gradientTransform') && value.length > 200) return null;
  if (key === 'gradientUnits') return value === 'userSpaceOnUse' || value === 'objectBoundingBox' ? value : null;
  if (squashed.includes('url(')) {
    const ref = localRef(value);
    return ref && ids.has(ref) ? `url(#${ref})` : null;
  }
  if (mode === 'ai' && COLOR_ATTRS.has(key)) {
    if (TOKEN_COLOR.test(value) || value === 'none') return value;
    if (value.toLowerCase() === 'currentcolor') return 'currentColor';
    return 'var(--color-primary)';
  }
  return value;
}

/**
 * Rebuilds a logo from a parsed `<svg>` element using only allowlisted names and
 * escaped values; the parsed markup itself is never reused (AC-3). `ai` mode
 * recolors to the site tokens (AC-2); `user` mode keeps literal colors.
 * Returns `null` when the logo must not be stored.
 */
export function cleanLogoElement(root: Element, mode: LogoSource): string | null {
  if (root.localName.toLowerCase() !== 'svg') return null;
  const viewBox = cleanViewBox(root.getAttribute('viewBox') ?? root.getAttribute('viewbox'));
  if (!viewBox) return null;
  const ids = new Set<string>();
  collectIds(root, ids);

  const build = (el: Element, isRoot: boolean, painted: boolean): string => {
    const name = ELEMENT_NAMES.get(el.localName.toLowerCase())!;
    const attrs: string[] = isRoot ? [`xmlns="${SVG_NS}"`, `viewBox="${viewBox}"`] : [];
    let hasPaint = false;
    for (const attr of Array.from(el.attributes)) {
      const key = ATTR_NAMES.get(attr.name.toLowerCase());
      if (!key || key === 'xmlns' || (isRoot && ROOT_SET.has(key))) continue;
      const value = cleanValue(key, attr.value, ids, mode);
      if (value === null) continue;
      if (key === 'fill' || key === 'stroke') hasPaint = true;
      attrs.push(`${key}="${escapeXml(value)}"`);
    }
    if (isRoot) attrs.push('aria-hidden="true"', 'focusable="false"', 'height="28"');
    // An unpainted shape would draw black; in an AI logo it takes the primary token.
    if (mode === 'ai' && SHAPES.has(name) && !hasPaint && !painted) attrs.push('fill="var(--color-primary)"');
    const inner = name === 'title'
      ? escapeXml((el.textContent ?? '').replace(/\s+/g, ' ').trim().slice(0, 100))
      : keptChildren(el).map(child => build(child, false, painted || hasPaint)).join('');
    return `<${name}${attrs.length ? ' ' + attrs.join(' ') : ''}>${inner}</${name}>`;
  };

  const out = build(root, true, false);
  // Nothing drawable survived (for example only a script): that is not a logo.
  const drawsSomething = [...SHAPES].some(shape => out.includes(`<${shape} `) || out.includes(`<${shape}>`));
  return drawsSomething && new TextEncoder().encode(out).length <= LOGO_MAX_BYTES ? out : null;
}

/** A stored or incoming `{ svg, source }`, cleaned again; `null` when invalid. */
export function cleanSiteLogo(value: unknown): SiteLogo | null {
  if (!value || typeof value !== 'object') return null;
  const { svg, source } = value as Record<string, unknown>;
  if (source !== 'ai' && source !== 'user') return null;
  const clean = cleanLogo(svg, source);
  return clean ? { svg: clean, source } : null;
}

/** Gives every `id` and its `url(#id)` references a per copy prefix, so copies never clash. */
export function prefixLogoIds(svg: string, copy: number): string {
  if (!svg.includes(' id="')) return svg;
  const prefix = `apx-logo-${copy}-`;
  return svg
    .replace(/ id="([^"]+)"/g, (_, id: string) => ` id="${prefix}${id}"`)
    .replace(/url\(#([^)]+)\)/g, (_, id: string) => `url(#${prefix}${id})`);
}

/** One marker holding the logo; `attrs` is extra attribute text such as ` class="brand-mark"`. */
export function logoMarkup(logo: SiteLogo, copy: number, attrs = ''): string {
  return `<span ${LOGO_ATTR}="${logo.source}"${attrs} style="${LOGO_MARKER_STYLE}">${prefixLogoIds(logo.svg, copy)}</span>`;
}

// ─── Editor only ─────────────────────────────────────────────────────────────

/** Parses `text` as XML with the browser's `DOMParser` and cleans it; `null` when it is not a clean logo. */
export function cleanLogo(text: unknown, mode: LogoSource): string | null {
  if (typeof text !== "string" || text.length === 0 || text.length > LOGO_MAX_INPUT) return null;
  try {
    const doc = new DOMParser().parseFromString(text.trim(), "image/svg+xml");
    if (doc.getElementsByTagName("parsererror").length > 0 || !doc.documentElement) return null;
    return cleanLogoElement(doc.documentElement, mode);
  } catch {
    return null;
  }
}
