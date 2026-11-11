import type { Device, EditorComponent, StyleProperties } from "@/types/editor";
import { layeredStyles, withoutInlineStyle } from "@/lib/siteStyles";

/**
 * Writes a style change for one device, the same way from the styles panel and from canvas
 * resize (spec 0003 AC-9, spec 0013 AC-15 and AC-16, spec 0017). Only this device's delta is
 * stored, a value matching the layer below drops the override, and an edited property leaves
 * the inline `style` attribute so the new value wins.
 */
export function applyStylePatch(component: EditorComponent, device: Device, patch: Partial<Record<keyof StyleProperties, any>>): EditorComponent {
  const own: StyleProperties = { ...(component.styles[device] ?? {}) };
  const below = device === "desktop" ? {} : layeredStyles(component.styles, device === "mobile" ? "tablet" : "desktop");
  const edits = new Set(component.editedStyles ?? []);
  let inline = component.attrs?.style ?? "";
  for (const [k, value] of Object.entries(patch)) {
    const key = k as keyof StyleProperties;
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
  const extra = component.type === "element" ? { editedStyles: [...edits], attrs: inline ? { ...otherAttrs, style: inline } : otherAttrs } : {};
  return { ...component, ...extra, styles: { ...component.styles, [device]: own } };
}
