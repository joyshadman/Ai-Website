import React, { useState } from "react";
import type { EditorComponent, Device, Page, ElementLink, StyleProperties, ElementAnimation, MediaAsset } from "@/types/editor";
import type { ElementKind } from "@/lib/siteStyles";
import { type SectionTarget, type ChooseImage, type ChooseFile, ChooseButton, GalleryListEditor, LinkEditor, NavItemsEditor, MotionEditor } from "./elementEditors";
import { readCollapsed, type SectionKey, writeCollapsed, SECTION_STYLE_KEYS, FLEX_KEYS, GRID_KEYS, CONTENT_TYPES, NO_TYPOGRAPHY } from "./styleSections";
import { LINKABLE_TYPES, CTA_TYPES } from "@/lib/links";
import { elementKind, escapeText, layeredStyles, withoutInlineStyle } from "@/lib/siteStyles";
import { StyleRow, StyleInput, SelectInput, NumberInput, ColorInput, PanelSection } from "./fields";
import { AlignLeft, AlignCenter, AlignRight } from "lucide-react";
import { COMPONENT_LABELS } from "./constants";

const PANEL_INPUT = "w-full bg-white/5 border border-white/10 rounded-lg px-2 py-1 text-[11px] text-white focus:outline-none focus:border-purple-500/40";

/* The Content section for a generic element (AC-8): by kind, and never raw markup or attributes. */
const ElementContent: React.FC<{
  component: EditorComponent; kind: ElementKind | null;
  onHtml: (html: string) => void; onAttr: (key: string, value: string) => void;
  onImage: (asset: MediaAsset) => void; onChooseImage: ChooseImage;
}> = ({ component, kind, onHtml, onAttr, onImage, onChooseImage }) => {
  const attrs = component.attrs ?? {};
  if (kind === "image") return <>
    <StyleRow label="Source">
      <StyleInput value={attrs.src || ""} onChange={v => onAttr("src", v)} placeholder="https://..." />
      <ChooseButton onClick={() => onChooseImage(onImage)} />
    </StyleRow>
    <StyleRow label="Alt"><StyleInput value={attrs.alt || ""} onChange={v => onAttr("alt", v)} placeholder="Describe the image" /></StyleRow>
  </>;
  if (kind === "field") return (
    <StyleRow label="Hint"><StyleInput value={attrs.placeholder || ""} onChange={v => onAttr("placeholder", v)} placeholder="Shown when empty" /></StyleRow>
  );
  const html = String(component.props.html ?? "");
  const loose = component.tag === "#text";
  if (!loose && /<[a-z]/i.test(html)) return <p className="text-[10px] text-gray-500 leading-relaxed">Double click this text on the page to edit it. That keeps its formatting.</p>;
  const value = loose ? html : new DOMParser().parseFromString(html, "text/html").body.textContent ?? "";
  return (
    <StyleRow label="Text">
      <input type="text" value={value} onChange={e => onHtml(loose ? e.target.value : escapeText(e.target.value))} className={PANEL_INPUT} />
    </StyleRow>
  );
};

export const StylesPanel: React.FC<{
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
  // Generic elements (spec 0013): what the panel offers depends on the element's kind.
  const isElement = component.type === "element";
  const kind = isElement ? elementKind(component) : null;
  const tag = component.tag ?? "";
  const isLooseText = tag === "#text";
  const typeLabel = isElement ? (tag === "#text" ? "text" : tag) : (COMPONENT_LABELS[component.type] || component.type);
  const linkable = LINKABLE_TYPES.has(component.type) && (!isElement || tag === "a");
  const hasLink = linkable || CTA_TYPES.has(component.type) || component.type === "navbar";
  const setOwnLink = (field: "link" | "ctaLink", link: ElementLink | undefined, target?: SectionTarget) => {
    const { [field]: _old, ...rest } = component;
    // The link picker owns a generic link once it is used, so the imported address goes.
    if (isElement) {
      const { href: _href, target: _target, rel: _rel, ...attrs } = component.attrs ?? {};
      rest.attrs = attrs;
    }
    onLinkUpdate(link ? { ...rest, [field]: link } as EditorComponent : rest as EditorComponent, target);
  };
  // The panel shows layered values and writes only this device's delta (spec 0003 AC-9).
  const s = layeredStyles(component.styles, device);
  const updateStyles = (patch: Partial<Record<keyof StyleProperties, any>>) => {
    const own: StyleProperties = { ...(component.styles[device] ?? {}) };
    const below = device === "desktop" ? {} : layeredStyles(component.styles, device === "mobile" ? "tablet" : "desktop");
    // Recorded per device, so a tablet change never exports the imported desktop value (spec 0013 AC-15).
    const edits = new Set(component.editedStyles ?? []);
    // An inline value beats every rule, so an edited property has to leave the attribute (AC-16).
    let inline = component.attrs?.style ?? "";
    for (const [k, value] of Object.entries(patch)) {
      const key = k as keyof StyleProperties;
      // Clearing a field, or matching the layer below, removes the override.
      const cleared = value === "" || value === undefined || value === null;
      if (cleared || (device !== "desktop" && below[key] === value)) {
        delete own[key];
        edits.delete(`${device}:${k}`);
        if (cleared && device === "desktop") inline = withoutInlineStyle(inline, k);
      } else {
        (own as any)[key] = value;
        edits.add(`${device}:${k}`);
        const without = withoutInlineStyle(inline, k);
        // The old inline value still applies on desktop, now as a rule.
        if (without !== inline && device !== "desktop") edits.add(`desktop:${k}`);
        inline = without;
      }
    }
    const { style: _style, ...otherAttrs } = component.attrs ?? {};
    const editedStyles = isElement ? { editedStyles: [...edits], attrs: inline ? { ...otherAttrs, style: inline } : otherAttrs } : {};
    onUpdate({ ...component, ...editedStyles, styles: { ...component.styles, [device]: own } });
  };
  const updateStyle = (key: keyof StyleProperties, value: any) => updateStyles({ [key]: value });
  const updateProp = (key: string, value: any) => { onUpdate({ ...component, props: { ...component.props, [key]: value } }); };
  const updateAttr = (key: string, value: string) => { onUpdate({ ...component, attrs: { ...component.attrs, [key]: value } }); };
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
      key: "content", title: "Content", show: isElement ? kind === "text" || kind === "image" || (kind === "field" && tag !== "select") : CONTENT_TYPES.has(component.type), body: isElement ? (
        <ElementContent component={component} kind={kind} onHtml={html => updateProp("html", html)} onAttr={updateAttr}
          onImage={asset => onUpdate({ ...component, attrs: { ...component.attrs, src: asset.url, alt: component.attrs?.alt || asset.alt } })} onChooseImage={onChooseImage} />
      ) : component.type === "image" ? <>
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
      key: "typography", title: "Typography", show: !NO_TYPOGRAPHY.has(component.type) && kind !== "image", body: <>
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
    { key: "motion", title: "Motion", show: component.type !== "html-embed" && !isLooseText, body: <MotionEditor component={component} onChange={setAnimation} /> },
  ];

  return (
    <div className="flex flex-col h-full">
      <div className="p-3 border-b border-white/5">
        <h3 className="text-xs font-semibold text-white truncate">{component.name || COMPONENT_LABELS[component.type] || component.type}</h3>
        <p className="text-[10px] text-gray-600"><span>{typeLabel}</span> · <span className="font-mono">{component.id.slice(0, 10)}</span></p>
      </div>
      <div className="flex-1 overflow-y-auto" style={{ scrollbarWidth: "thin" }}>
        {sections.filter(sec => sec.show && (!isLooseText || sec.key === "content")).map(sec => (
          <PanelSection key={sec.key} title={sec.title} open={!collapsed.has(sec.key)} dot={sectionDot(sec.key)} onToggle={() => toggle(sec.key)}>
            {sec.body}
          </PanelSection>
        ))}
        <div className="text-[10px] text-gray-600 text-center pt-3 pb-4">
          Editing {typeLabel} on <span className="uppercase">{device}</span>
        </div>
      </div>
    </div>
  );
};
