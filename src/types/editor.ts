export type ComponentType =
  | 'container' | 'section' | 'row' | 'column'
  | 'heading' | 'text' | 'button' | 'image' | 'video' | 'icon'
  | 'divider' | 'spacer'
  | 'card' | 'testimonial' | 'faq' | 'pricing' | 'feature-grid'
  | 'hero' | 'navbar' | 'footer'
  | 'contact-form' | 'newsletter-form'
  | 'gallery' | 'slider' | 'carousel'
  | 'map' | 'code-block' | 'html-embed'
  /** Draws `globalStyles.logo` (spec 0008); no props of its own, nothing when the site has no logo. */
  | 'logo'
  /** One real HTML element of a generated site (spec 0013). */
  | 'element';

export type Device = 'desktop' | 'tablet' | 'mobile';

export interface StyleProperties {
  margin?: string; padding?: string;
  width?: string; height?: string; maxWidth?: string; minWidth?: string; minHeight?: string;
  border?: string; borderRadius?: string; boxShadow?: string;
  opacity?: number;
  backgroundColor?: string; backgroundGradient?: string; backgroundImage?: string;
  backgroundSize?: string; backgroundPosition?: string;
  color?: string;
  fontFamily?: string; fontSize?: string; fontWeight?: string; fontStyle?: string;
  lineHeight?: string; letterSpacing?: string; textAlign?: string;
  display?: string; flex?: string; flexDirection?: string; alignItems?: string;
  justifyContent?: string; flexWrap?: string; gap?: string;
  gridTemplateColumns?: string; gridGap?: string;
  position?: string; top?: string; right?: string; bottom?: string; left?: string;
  zIndex?: number;
  overflow?: string; overflowX?: string; overflowY?: string;
  textDecoration?: string; textTransform?: string;
  backdropFilter?: string;
  cursor?: string;
  objectFit?: string;
  borderTop?: string; borderBottom?: string; borderLeft?: string; borderRight?: string;
}

/** A link on an element (spec 0002). Targets are referenced by id; `'file'` comes with uploads. */
export type LinkKind = 'url' | 'page' | 'section' | 'file';

export interface ElementLink {
  kind: LinkKind;
  url?: string;
  pageId?: string;
  targetId?: string;
  /** File links only: the "Save as" name (spec 0009). */
  fileName?: string;
  newTab: boolean;
}

export interface NavItem {
  id: string;
  label: string;
  link?: ElementLink;
}

export interface EditorComponent {
  id: string;
  type: ComponentType;
  name: string;
  props: Record<string, any>;
  styles: Record<Device, StyleProperties>;
  children: EditorComponent[];
  editable?: boolean;
  draggable?: boolean;
  deletable?: boolean;
  droppable?: boolean;
  hidden?: boolean;
  link?: ElementLink;
  /** Readable id for section links; `[a-z0-9-]`, unique across all pages, never changed once set. */
  anchor?: string;
  /** Navbar only; replaces the legacy comma string in `props.links`. */
  navItems?: NavItem[];
  /** Hero and pricing only; drives their built in CTA button. */
  ctaLink?: ElementLink;
  /** Plain CSS projects: the element's original `class` (spec 0003). Never in `props`. */
  className?: string;
  /** Entrance and hover presets (spec 0004); never on `html-embed`. */
  animation?: ElementAnimation;
  /** `element` only (spec 0013): the real tag, or `#text` for loose text. */
  tag?: string;
  /** `element` only: every other attribute except `class`, `style`, and `data-apx-*`. */
  attrs?: Record<string, string>;
  /** `element` only: the style properties changed in the styles panel. */
  editedStyles?: string[];
}

export type EntrancePreset = 'fade' | 'slide-up' | 'slide-down' | 'slide-left' | 'slide-right' | 'zoom-in';
export type HoverPreset = 'lift' | 'grow' | 'glow' | 'dim';
export type AnimationSpeed = 'fast' | 'normal' | 'slow';

export interface ElementAnimation {
  entrance?: { preset: EntrancePreset; speed: AnimationSpeed; delay: number };
  hover?: { preset: HoverPreset };
}

/** `pageData.globalStyles` (spec 0003). Mirrors `SiteStyles` in `Ai-Website-API/lib/siteStyles.ts`. */
export interface SiteStyles {
  /** The only marker of a plain CSS project; absent means legacy Tailwind. */
  mode?: 'css';
  /** The residual sheet: everything that did not move into component styles. */
  css?: string;
  fontLinks?: string[];
  script?: string;
  body?: StyleProperties;
  /** Site icon (spec 0006): an uploaded `/media/...` path or an http(s) URL; `""` means none. */
  favicon?: string;
  /** The generated site's design direction (spec 0007): a read only label, written back as a meta tag. */
  direction?: "minimal" | "bold" | "editorial";
  /** The site logo (spec 0008): cleaner output plus its source. Absent means no logo; `null` in a save removes it. */
  logo?: { svg: string; source: "ai" | "user" } | null;
  /** Set when the site could not be imported (spec 0013): the editor shows it read only. */
  importFailed?: boolean;
  /** The page's `<title>` and description meta (spec 0013). */
  title?: string;
  description?: string;
}

/** An uploaded file in the project's media library (spec 0006); `url` is always `/media/<key>`. */
export interface MediaAsset {
  id: string;
  kind: "image" | "file";
  url: string;
  fileName: string;
  mimeType: string;
  size: number;
  width: number | null;
  height: number | null;
  alt: string;
  createdAt: string;
}

export interface PageData {
  components: EditorComponent[];
  globalStyles?: SiteStyles;
  globalColors?: Record<string, string>;
  globalFonts?: Record<string, string>;
}

export interface HistoryEntry {
  components: EditorComponent[];
  timestamp: number;
  description: string;
  /** `edit:<componentId>`: quick edits to the same element merge into one undo step (spec 0005). */
  mergeKey?: string;
}

export interface ComponentDefinition {
  type: ComponentType;
  label: string;
  icon: string;
  category: 'structure' | 'content' | 'media' | 'widgets' | 'sections';
  defaultProps: Record<string, any>;
  defaultStyles: StyleProperties;
  defaultChildren?: EditorComponent[];
  allowedChildren?: ComponentType[];
  render: (props: Record<string, any>, styles: StyleProperties, children: React.ReactNode) => string;
}

export interface EditorState {
  components: EditorComponent[];
  selectedId: string | null;
  history: HistoryEntry[];
  historyIndex: number;
  device: Device;
  preview: boolean;
  showLayers: boolean;
  showStyles: boolean;
  showComponents: boolean;
  dragging: { type: ComponentType; props: Record<string, any> } | null;
  dropIndex: { parentId: string; index: number } | null;
  clipboard: EditorComponent | null;
  saved: boolean;
  loading: boolean;
}

export interface Page {
  id: string;
  name: string;
  slug: string;
  components: EditorComponent[];
}

export interface Website {
  websiteId: string;
  name: string;
  pages: Page[];
  globalStyles?: SiteStyles;
}
