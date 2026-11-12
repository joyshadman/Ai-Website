import { withPreviewLinkGuard } from "./previewLinks"

/*
 * Frames that run a generated site's scripts (spec 0029). No allow-same-origin: the site gets an opaque
 * origin, so its code can't read the app's cookies or storage, call the API as the viewer, or reach
 * the parent page. Only the editor canvas (which runs no site scripts) may use allow-same-origin.
 */
export const SITE_SANDBOX = "allow-scripts allow-forms allow-popups allow-downloads"

/** A generated site's default page colour (browsers default to white), not an app colour. */
export const SITE_CANVAS = "#FFFFFF"

// Storage throws in an opaque origin. Give site scripts an in memory stand in so they keep working.
const STORAGE_SHIM = `<script data-apexium-shim>(function(){function mk(){var m={};return{getItem:function(k){k=String(k);return Object.prototype.hasOwnProperty.call(m,k)?m[k]:null},setItem:function(k,v){m[String(k)]=String(v)},removeItem:function(k){delete m[String(k)]},clear:function(){m={}},key:function(i){var k=Object.keys(m);return i<k.length?k[i]:null},get length(){return Object.keys(m).length}}}["localStorage","sessionStorage"].forEach(function(n){try{window[n].getItem("x")}catch(e){try{Object.defineProperty(window,n,{value:mk(),configurable:true})}catch(_){}}})})();</script>`

/** Inserts the storage shim at the very start of the document, before any site script. */
export function withSiteShims(html: string): string {
  const m = /<head[^>]*>/i.exec(html)
  if (m) return html.slice(0, m.index + m[0].length) + STORAGE_SHIM + html.slice(m.index + m[0].length)
  const h = /<html[^>]*>/i.exec(html)
  if (h) return html.slice(0, h.index + h[0].length) + "<head>" + STORAGE_SHIM + "</head>" + html.slice(h.index + h[0].length)
  return STORAGE_SHIM + html
}

/** The full treatment for a scripted site frame: storage shim plus the link guard (spec 0002). */
export function siteSrcDoc(html: string): string {
  return withPreviewLinkGuard(withSiteShims(html))
}

/*
 * The builder's live preview (spec 0029 AC-2). The parent can't write into an opaque origin frame, so
 * this receiver page applies each streamed snapshot itself: head styles and body markup (scripts stay
 * inert until the final page loads). The Tailwind browser script watches the DOM, so content is styled
 * as it arrives. Messages: parent → { type: "apexium-stream", html }; frame → { type: "apexium-stream-ready" }.
 */
const RECEIVER = `<!doctype html><html><head><meta charset="utf-8"><script src="https://cdn.jsdelivr.net/npm/@tailwindcss/browser@4"></script></head><body><script>
(function(){
  var last="";
  addEventListener("message",function(e){
    if(e.source!==parent)return;var d=e.data;
    if(!d||d.type!=="apexium-stream"||typeof d.html!=="string"||d.html===last)return;
    last=d.html;
    var doc=new DOMParser().parseFromString(d.html,"text/html");
    document.querySelectorAll("[data-apexium-stream]").forEach(function(n){n.remove()});
    Array.prototype.forEach.call(doc.head.children,function(n){
      if(n.tagName==="SCRIPT")return;var c=document.importNode(n,true);c.setAttribute("data-apexium-stream","");document.head.appendChild(c);
    });
    Array.prototype.forEach.call(doc.body.querySelectorAll("script"),function(s){s.remove()});
    document.body.className=doc.body.className;var st=doc.body.getAttribute("style");if(st!==null)document.body.setAttribute("style",st);else document.body.removeAttribute("style");
    document.body.innerHTML=doc.body.innerHTML;
  });
  parent.postMessage({type:"apexium-stream-ready"},"*");
})();
</script></body></html>`

export const STREAM_RECEIVER_SRCDOC = withPreviewLinkGuard(withSiteShims(RECEIVER))
