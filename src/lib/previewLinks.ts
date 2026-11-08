import { getAppOrigin } from "@/config/env";

/**
 * Previews render generated HTML through `srcDoc` (or document.write), so relative
 * links like `#contact` or `/about` resolve against the app's own URL and load the
 * app inside the iframe. This guard keeps navigation inside the generated site:
 * in page and same site links scroll to the matching section, external links open
 * in a new tab, and forms never submit to the app. Clicks the site already handles
 * (defaultPrevented) are left alone.
 *
 * It must stay self contained (no outside references): it is serialized with
 * `toString()` into the preview's HTML, and also called directly from the parent
 * on a streaming frame's document. Duck typing only, since the parent and the
 * frame are different realms.
 */
function installLinkGuard(doc: Document, win: Window, appOrigin: string) {
  function find(n: string): Element | null {
    if (!n) return null;
    try { n = decodeURIComponent(n); } catch { /* keep the raw name */ }
    return doc.getElementById(n) || doc.getElementById(n.toLowerCase()) || doc.getElementsByName(n)[0] || null;
  }
  function go(n: string) {
    const t = find(n);
    if (t) { t.scrollIntoView({ behavior: "smooth", block: "start" }); return; }
    if (!n || n === "top" || n === "index" || n === "home") win.scrollTo({ top: 0, behavior: "smooth" });
  }
  doc.addEventListener("click", (e) => {
    if (e.defaultPrevented || e.button !== 0) return;
    const target = e.target as Element | null;
    const a = target && target.closest ? target.closest("a[href]") : null;
    if (!a) return;
    // File downloads (spec 0009) go to the browser; only `download` links, so a plain /media/ link
    // can never navigate the preview frame away.
    if (a.hasAttribute("download")) return;
    const raw = (a.getAttribute("href") || "").trim();
    if (/^javascript:/i.test(raw)) return;
    e.preventDefault();
    if (raw.charAt(0) === "#") { go(raw.slice(1)); return; }
    let u: URL;
    try { u = new URL(raw, doc.baseURI); } catch { return; }
    if (u.origin !== appOrigin) {
      if (/^(https?|mailto|tel|sms):$/i.test(u.protocol)) win.open(u.href, "_blank", "noopener");
      return;
    }
    if (u.hash) { go(u.hash.slice(1)); return; }
    const seg = u.pathname.split("/").filter(Boolean).pop() || "";
    go(seg.replace(/\.html?$/i, ""));
  });
  doc.addEventListener("submit", (e) => {
    if (e.defaultPrevented) return;
    const f = e.target as HTMLFormElement | null;
    if (!f || !f.getAttribute) return;
    try {
      if (new URL(f.getAttribute("action") || "", doc.baseURI).origin === appOrigin) e.preventDefault();
    } catch { e.preventDefault(); }
  });
}

const guardScript = (appOrigin: string) =>
  `<script data-apexium-link-guard>(${installLinkGuard.toString()})(document,window,${JSON.stringify(appOrigin)});</script>`;

export function withPreviewLinkGuard(html: string): string;
export function withPreviewLinkGuard(html: string | null | undefined): string | undefined;
export function withPreviewLinkGuard(html: string | null | undefined): string | undefined {
  if (!html) return html ?? undefined;
  const script = guardScript(getAppOrigin());
  const bodyEnd = html.toLowerCase().lastIndexOf("</body>");
  if (bodyEnd === -1) return html + script;
  return html.slice(0, bodyEnd) + script + html.slice(bodyEnd);
}

/**
 * Attaches the same guard from the parent to a frame document written with
 * `document.open()`/`write()`. Call it after `open()`, which drops listeners.
 */
export function attachPreviewLinkGuard(doc: Document) {
  const win = doc.defaultView;
  if (win) installLinkGuard(doc, win, getAppOrigin());
}
