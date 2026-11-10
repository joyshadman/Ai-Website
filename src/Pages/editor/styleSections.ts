import type { StyleProperties } from "@/types/editor";

/* Style panel sections (spec 0005 AC-9): order, visibility by type, and the style keys behind each header dot. */
export type SectionKey = "content" | "layout" | "size" | "spacing" | "typography" | "fill" | "effects" | "link" | "motion";

export const SECTION_STYLE_KEYS: Record<SectionKey, (keyof StyleProperties)[]> = {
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
export const FLEX_KEYS: (keyof StyleProperties)[] = ["flexDirection", "alignItems", "justifyContent", "gap"];
export const GRID_KEYS: (keyof StyleProperties)[] = ["gridTemplateColumns", "gridGap", "gap"];
export const NO_TYPOGRAPHY = new Set(["image", "video", "divider", "spacer", "map", "gallery", "carousel"]);
export const CONTENT_TYPES = new Set(["heading", "text", "button", "image", "gallery", "carousel"]);
const COLLAPSED_KEY = "apexium.editor.collapsedSections";

export function readCollapsed(): Set<string> {
  try {
    const raw = JSON.parse(localStorage.getItem(COLLAPSED_KEY) ?? "[]");
    return new Set(Array.isArray(raw) ? raw.filter((k): k is string => typeof k === "string") : []);
  } catch { return new Set(); }
}

export function writeCollapsed(keys: Set<string>) {
  try { localStorage.setItem(COLLAPSED_KEY, JSON.stringify([...keys])); } catch { /* storage unavailable: state lives for this session only */ }
}
