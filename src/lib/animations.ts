import type { AnimationSpeed, ElementAnimation, EntrancePreset, HoverPreset } from "@/types/editor";

/**
 * Animation presets on editor elements (spec 0004). Mirrors
 * `Ai-Website-API/lib/animations.ts`; keep the allowed values, the sanitizer,
 * the preset sheet, and the scripts in step. The canvas plays the same
 * keyframes through the Web Animations API (dnd-kit's inline styles would beat a sheet).
 */

export const ENTRANCE_PRESETS: readonly EntrancePreset[] = ["fade", "slide-up", "slide-down", "slide-left", "slide-right", "zoom-in"];
export const HOVER_PRESETS: readonly HoverPreset[] = ["lift", "grow", "glow", "dim"];
export const SPEEDS: readonly AnimationSpeed[] = ["fast", "normal", "slow"];

export const ENTRANCE_LABELS: Record<EntrancePreset, string> = {
  "fade": "Fade", "slide-up": "Slide up", "slide-down": "Slide down",
  "slide-left": "Slide left", "slide-right": "Slide right", "zoom-in": "Zoom in",
};
export const HOVER_LABELS: Record<HoverPreset, string> = { lift: "Lift", grow: "Grow", glow: "Glow", dim: "Dim" };
export const SPEED_LABELS: Record<AnimationSpeed, string> = { fast: "Fast", normal: "Normal", slow: "Slow" };
export const SPEED_SECONDS: Record<AnimationSpeed, number> = { fast: 0.4, normal: 0.7, slow: 1 };

const isOneOf = <T extends string>(list: readonly T[], value: unknown): value is T =>
  typeof value === "string" && (list as readonly string[]).includes(value);

/** 0 to 2 seconds, one decimal; anything that is not a finite number is 0. */
export function cleanDelay(value: unknown): number {
  const n = typeof value === "number" ? value : typeof value === "string" ? parseFloat(value) : NaN;
  if (!Number.isFinite(n)) return 0;
  return Math.round(Math.min(2, Math.max(0, n)) * 10) / 10;
}

/**
 * Keeps only allowed values (AC-11): an unknown entrance or hover preset drops it,
 * an unknown speed becomes `normal`. HTML embeds never animate.
 */
export function sanitizeAnimation(input: unknown, type?: string): ElementAnimation | undefined {
  if (type === "html-embed" || !input || typeof input !== "object") return undefined;
  const raw = input as { entrance?: any; hover?: any };
  const out: ElementAnimation = {};
  if (raw.entrance && isOneOf(ENTRANCE_PRESETS, raw.entrance.preset)) {
    out.entrance = {
      preset: raw.entrance.preset,
      speed: isOneOf(SPEEDS, raw.entrance.speed) ? raw.entrance.speed : "normal",
      delay: cleanDelay(raw.entrance.delay),
    };
  }
  if (raw.hover && isOneOf(HOVER_PRESETS, raw.hover.preset)) out.hover = { preset: raw.hover.preset };
  return out.entrance || out.hover ? out : undefined;
}

/** The `data-apx-*` attributes for a component's outer element; `""` when it does not animate. */
export function animationAttrs(animation: unknown, type: string): string {
  const a = sanitizeAnimation(animation, type);
  if (!a) return "";
  let attrs = "";
  if (a.entrance) {
    attrs += ` data-apx-anim="${a.entrance.preset}" data-apx-speed="${a.entrance.speed}"`;
    if (a.entrance.delay > 0) attrs += ` data-apx-delay="${String(a.entrance.delay)}"`;
  }
  if (a.hover) attrs += ` data-apx-hover="${a.hover.preset}"`;
  return attrs;
}

// ─── Keyframes, shared by the published sheet and the canvas ─────────────────

const EASE = "cubic-bezier(.22,1,.36,1)";

/** Entrance start states; keyframes define only `from`, so elements end as styled (AC-3). */
export const ENTRANCE_FROM: Record<EntrancePreset, Keyframe> = {
  "fade": { opacity: 0 },
  "slide-up": { opacity: 0, transform: "translateY(24px)" },
  "slide-down": { opacity: 0, transform: "translateY(-24px)" },
  "slide-left": { opacity: 0, transform: "translateX(24px)" },
  "slide-right": { opacity: 0, transform: "translateX(-24px)" },
  "zoom-in": { opacity: 0, transform: "scale(0.92)" },
};

const GLOW = "0 0 0 3px color-mix(in srgb,currentColor 35%,transparent),0 0 24px color-mix(in srgb,currentColor 25%,transparent)";
const GLOW_FALLBACK = "0 0 0 3px rgba(124,58,237,.35),0 0 24px rgba(124,58,237,.25)";

export const HOVER_TO: Record<HoverPreset, Keyframe> = {
  lift: { transform: "translateY(-4px)", boxShadow: "0 12px 24px rgba(0,0,0,.18)" },
  grow: { transform: "scale(1.05)" },
  glow: { boxShadow: GLOW },
  dim: { opacity: 0.8 },
};

const kebab = (key: string) => key.replace(/[A-Z]/g, m => "-" + m.toLowerCase());
const keyframeCss = (frame: Keyframe) => Object.entries(frame).map(([k, v]) => `${kebab(k)}:${v}`).join(";");

const reducedMotion = () => typeof window !== "undefined" && !!window.matchMedia?.("(prefers-reduced-motion: reduce)").matches;

/** Canvas Play (AC-7): replays an entrance on the canvas element; the 0.3s fade under reduced motion. */
export function playEntrance(el: Element, entrance: NonNullable<ElementAnimation["entrance"]>): Animation {
  const reduce = reducedMotion();
  const from = reduce ? ENTRANCE_FROM.fade : ENTRANCE_FROM[entrance.preset];
  return el.animate([{ ...from, offset: 0 }], {
    duration: (reduce ? 0.3 : SPEED_SECONDS[entrance.speed]) * 1000,
    delay: entrance.delay * 1000,
    easing: EASE,
    fill: "backwards",
  });
}

/** Canvas hover (AC-7): eases to the hover state and holds it until reversed on leave. */
export function playHover(el: Element, preset: HoverPreset): Animation {
  let to: Keyframe = HOVER_TO[preset];
  if (reducedMotion() && (preset === "lift" || preset === "grow")) to = preset === "lift" ? { boxShadow: HOVER_TO.lift.boxShadow } : {};
  if (preset === "glow" && !CSS.supports("color", "color-mix(in srgb, red 50%, transparent)")) to = { boxShadow: GLOW_FALLBACK };
  return el.animate([{ ...to, offset: 1 }], { duration: 250, easing: "ease", fill: "forwards" });
}

// ─── Published sheet and scripts ─────────────────────────────────────────────

export const ANIMATION_SHEET = [
  ":where(a,span):where([data-apx-anim],[data-apx-hover]){display:inline-block}",
  "html.apx-ready [data-apx-anim]:not(.apx-in){opacity:0}",
  ...ENTRANCE_PRESETS.map(p => `@keyframes apx-${p}{from{${keyframeCss(ENTRANCE_FROM[p])}}}`),
  "[data-apx-anim]{--apx-dur:.7s;--apx-delay:0s}",
  '[data-apx-speed="fast"]{--apx-dur:.4s}',
  '[data-apx-speed="slow"]{--apx-dur:1s}',
  ...Array.from({ length: 20 }, (_, i) => { const d = String((i + 1) / 10); return `[data-apx-delay="${d}"]{--apx-delay:${d}s}`; }),
  ...ENTRANCE_PRESETS.map(p => `[data-apx-anim="${p}"].apx-in{animation:apx-${p} var(--apx-dur) ${EASE} var(--apx-delay) backwards}`),
  "[data-apx-hover]{transition:transform .25s ease,box-shadow .25s ease,opacity .25s ease}",
  ...HOVER_PRESETS.map(p => `[data-apx-hover="${p}"]:hover{${p === "glow" ? `box-shadow:${GLOW_FALLBACK};` : ""}${keyframeCss(HOVER_TO[p])}}`),
  '@media (prefers-reduced-motion: reduce){[data-apx-anim].apx-in{animation-name:apx-fade;animation-duration:.3s}[data-apx-hover="lift"]:hover,[data-apx-hover="grow"]:hover{transform:none}}',
].join("\n");

/** Runs before first paint: hides entrances, and reveals everything after 2.5s if the observer never checks in (AC-6). */
export const ANIMATION_HEAD_SCRIPT = `<script data-apexium-anim>document.documentElement.classList.add("apx-ready");window.__apxReveal=setTimeout(function(){var a=document.querySelectorAll("[data-apx-anim]");for(var i=0;i<a.length;i++)a[i].classList.add("apx-in")},2500);</script>`;

/** Plays each entrance once, when 15% of it (or 15% of the viewport, for tall elements) is in view (AC-2). */
export const ANIMATION_BODY_SCRIPT = `<script data-apexium-anim>(function(){clearTimeout(window.__apxReveal);var a=document.querySelectorAll("[data-apx-anim]"),i;
if(!("IntersectionObserver" in window)){for(i=0;i<a.length;i++)a[i].classList.add("apx-in");return}
var io=new IntersectionObserver(function(es){es.forEach(function(e){if(e.isIntersecting&&(e.intersectionRatio>=0.15||e.intersectionRect.height>=window.innerHeight*0.15)){e.target.classList.add("apx-in");io.unobserve(e.target)}})},{threshold:[0,0.05,0.1,0.15]});
for(i=0;i<a.length;i++)io.observe(a[i])})();</script>`;
