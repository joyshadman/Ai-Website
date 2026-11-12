import React, { useState, useRef, useEffect } from "react";
import type { EditorComponent, Device } from "@/types/editor";
import { useSortable, SortableContext, verticalListSortingStrategy } from "@dnd-kit/sortable";
import { CONTAINER_TYPES, COMPONENT_LABELS } from "./constants";
import { sanitizeAnimation, playHover } from "@/lib/animations";
import { canvasStyle } from "@/lib/siteStyles";
import { CSS } from "@dnd-kit/utilities";
import { hasOwnLink } from "@/lib/links";
import { Link2, Sparkles } from "lucide-react";

/* ===================================================================
   SORTABLE CANVAS ITEM (using @dnd-kit)
   =================================================================== */
export const SortableItem: React.FC<{
  component: EditorComponent; depth: number; selectedId: string | null;
  device: Device; parentId: string;
  onSelect: (id: string) => void; onUpdate: (comp: EditorComponent) => void;
}> = ({ component, depth, selectedId, device, parentId, onSelect, onUpdate }) => {
  const isSelected = selectedId === component.id;
  const { attributes, listeners, setNodeRef, transform, transition, isDragging } = useSortable({ id: component.id, data: { type: component.type, parentId } });
  const isContainer = CONTAINER_TYPES.has(component.type);
  const [editing, setEditing] = useState<string | null>(null);
  const [imgInput, setImgInput] = useState(false);
  const imgRef = useRef<HTMLInputElement>(null);

  // Hover presets play on the canvas through the Web Animations API, which ranks above dnd-kit's inline styles (spec 0004 AC-7).
  const rootRef = useRef<HTMLDivElement | null>(null);
  const hoverAnimRef = useRef<Animation | null>(null);
  const motion = sanitizeAnimation(component.animation, component.type);
  const hoverPreset = motion?.hover?.preset;
  useEffect(() => () => { hoverAnimRef.current?.cancel(); hoverAnimRef.current = null; }, [hoverPreset, isDragging]);
  const startHover = () => {
    if (!hoverPreset || isDragging || !rootRef.current) return;
    hoverAnimRef.current?.cancel();
    hoverAnimRef.current = playHover(rootRef.current, hoverPreset);
  };
  const endHover = () => { hoverAnimRef.current?.reverse(); };

  const style: React.CSSProperties = {
    ...canvasStyle(component.styles, device),
    transform: CSS.Transform.toString(transform),
    transition,
    opacity: isDragging ? 0.4 : undefined,
    position: "relative" as const,
  };

  const handleInlineEdit = (field: string, value: string) => {
    onUpdate({ ...component, props: { ...component.props, [field]: value } });
    setEditing(null);
  };

  const inlineText = (field: string, text: string, tag?: string, extraStyle?: React.CSSProperties) => {
    if (editing === field) {
      return React.createElement(tag || "div", {
        style: { margin: 0, outline: "none", borderBottom: "1px solid #7c3aed", minWidth: 30, ...extraStyle },
        contentEditable: true,
        suppressContentEditableWarning: true,
        ref: (el: HTMLElement | null) => el && el.focus && setTimeout(() => el.focus(), 0),
        onBlur: (e: React.FocusEvent<HTMLElement>) => handleInlineEdit(field, e.currentTarget.textContent || ""),
        onKeyDown: (e: React.KeyboardEvent) => { if (e.key === "Enter") { e.preventDefault(); (e.target as HTMLElement).blur(); } },
      }, text);
    }
    return React.createElement(tag || "div", {
      style: { margin: 0, cursor: "pointer", ...extraStyle },
      onDoubleClick: () => setEditing(field),
    }, text);
  };

  const childrenIds = component.children.map(c => c.id);

  return (
    <div ref={el => { setNodeRef(el); rootRef.current = el; }} style={style} data-editor-id={component.id}
      data-editor-label={COMPONENT_LABELS[component.type] || component.type} data-selected={isSelected ? "" : undefined}
      className={`relative transition-colors ${isSelected ? "outline outline-2 outline-accent-text outline-offset-2" : ""} ${isDragging ? "z-50" : ""}`}
      onPointerEnter={startHover} onPointerLeave={endHover}
      onClick={e => {
        e.stopPropagation();
        // Links never navigate while editing; a click only selects (AC-12).
        if ((e.target as HTMLElement).closest("a")) e.preventDefault();
        onSelect(component.id);
      }}
      {...attributes}
      {...listeners}
    >
      {isSelected && (
        <div className="absolute -top-5 left-0 z-20 flex items-center gap-0.5 bg-accent rounded-t-md px-1.5 py-0.5">
          <span className="text-[9px] text-text font-medium">{COMPONENT_LABELS[component.type]}</span>
        </div>
      )}
      {hasOwnLink(component) && (
        <div className="absolute top-1 right-1 z-20 p-0.5 rounded bg-accent text-on-accent pointer-events-none" title="Has a link">
          <Link2 className="w-2.5 h-2.5" />
        </div>
      )}
      {motion && (
        <div className={`absolute top-1 ${hasOwnLink(component) ? "right-6" : "right-1"} z-20 p-0.5 rounded bg-accent text-on-accent pointer-events-none`} title="Has an animation">
          <Sparkles className="w-2.5 h-2.5" />
        </div>
      )}
      {/* Render based on type */}
      {component.type === "heading" && (
        editing === "text"
          ? inlineText("text", component.props.text || "", component.props.level || "h2")
          : React.createElement(component.props.level || "h2", { style: { margin: 0, cursor: "pointer" }, onDoubleClick: () => setEditing("text") }, component.props.text || "")
      )}
      {component.type === "text" && (
        editing === "text"
          ? inlineText("text", component.props.text || "", "p")
          : <p style={{ margin: 0, cursor: "pointer" }} onDoubleClick={() => setEditing("text")}>{component.props.text}</p>
      )}
      {component.type === "button" && (
        <a href="#" style={{ textDecoration: "none", cursor: "pointer" }}
          onDoubleClick={e => { e.preventDefault(); setEditing("text"); }}>
          {editing === "text" ? inlineText("text", component.props.text || "Button", "span") : (component.props.text || "Button")}
        </a>
      )}
      {component.type === "image" && (
        <div style={{ position: "relative" }} onDoubleClick={() => setImgInput(true)}>
          <img src={component.props.src || "https://placehold.co/600x400"} alt={component.props.alt || ""} style={{ width: "100%", objectFit: "cover" }} loading="lazy" />
          {isSelected && imgInput && (
            <div className="absolute bottom-2 left-2 right-2 z-20 flex gap-1" onClick={e => e.stopPropagation()}>
              <input ref={imgRef} type="text" placeholder="Image URL..." defaultValue={component.props.src || ""}
                className="flex-1 bg-surface border border-accent-text rounded px-2 py-1 text-xs text-text outline-none"
                onKeyDown={e => { if (e.key === "Enter") { onUpdate({ ...component, props: { ...component.props, src: (e.target as HTMLInputElement).value } }); setImgInput(false); } if (e.key === "Escape") setImgInput(false); }}
                onBlur={e => { const v = e.target.value; if (v) onUpdate({ ...component, props: { ...component.props, src: v } }); setImgInput(false); }} />
            </div>
          )}
        </div>
      )}
      {component.type === "video" && (
        <div style={{ position: "relative", paddingBottom: "56.25%", height: 0, overflow: "hidden", borderRadius: "8px" }}>
          <iframe src={component.props.src} style={{ position: "absolute", top: 0, left: 0, width: "100%", height: "100%", border: "none" }} allowFullScreen />
        </div>
      )}
      {component.type === "divider" && <hr style={{ border: "none" }} />}
      {component.type === "spacer" && <div style={{ minHeight: parseInt(component.props.height) || 48 }} />}
      {component.type === "icon" && <span>{component.props.name}</span>}
      {component.type === "hero" && (
        <div style={{ display: "flex", flexDirection: "column", alignItems: "center", gap: 16 }}>
          {inlineText("title", component.props.title || "Hero Title", "h1", { margin: 0, fontSize: 48, fontWeight: 800 })}
          {inlineText("subtitle", component.props.subtitle || "", "p", { margin: 0, fontSize: 18, opacity: 0.7 })}
          {inlineText("cta", component.props.cta || "Get Started", "span", { padding: "12px 24px", background: "#7c3aed", color: "#fff", borderRadius: 8 })}
        </div>
      )}
      {component.type === "navbar" && (
        <nav style={{ display: "flex", alignItems: "center", justifyContent: "space-between" }}>
          {inlineText("brand", component.props.brand || "Logo", "div", { fontWeight: 700, fontSize: 18 })}
          <div style={{ display: "flex", gap: 16 }}>
            {(component.navItems ?? []).map(item => <span key={item.id} style={{ fontSize: 13, opacity: 0.7 }}>{item.label}</span>)}
          </div>
        </nav>
      )}
      {component.type === "footer" && <footer>{inlineText("text", component.props.text || "© 2026", "p", { margin: 0 })}</footer>}
      {component.type === "gallery" && (
        <div style={{ display: "grid", gridTemplateColumns: "repeat(3,1fr)", gap: 12 }}>
          {(component.props.images || "").split(",").map((url: string, i: number) => <img key={i} src={url.trim()} style={{ width: "100%", aspectRatio: "1", objectFit: "cover", borderRadius: 6 }} loading="lazy" />)}
        </div>
      )}
      {component.type === "pricing" && (
        <div style={{ textAlign: "center" }}>
          {inlineText("plan", component.props.plan || "Plan", "h3", { margin: 0 })}
          <div style={{ fontSize: 36, fontWeight: 700 }}>{component.props.price}<span style={{ fontSize: 14, opacity: 0.6 }}>{component.props.period}</span></div>
          {(component.props.features || "").split(",").map((f: string, i: number) => <p key={i} style={{ margin: "4px 0", fontSize: 13 }}>{f.trim()}</p>)}
          <a href="#" style={{ display: "inline-block", padding: "12px 24px", background: "#7c3aed", color: "#fff", borderRadius: 8, textDecoration: "none", marginTop: 12 }}>{component.props.cta}</a>
        </div>
      )}
      {component.type === "testimonial" && (
        <blockquote style={{ fontStyle: "italic" }}><p>"{component.props.quote}"</p><footer style={{ marginTop: 8, fontStyle: "normal", fontSize: 13 }}><strong>{component.props.author}</strong> {component.props.role}</footer></blockquote>
      )}
      {component.type === "faq" && (
        <div><p style={{ fontWeight: 600, marginBottom: 4 }}>{component.props.question}</p><p style={{ opacity: 0.7, fontSize: 13 }}>{component.props.answer}</p></div>
      )}
      {component.type === "contact-form" && (
        <form style={{ display: "flex", flexDirection: "column", gap: 12 }}>
          <input placeholder="Name" style={{ padding: 12, borderRadius: 8, border: "1px solid rgba(255,255,255,0.1)", background: "rgba(255,255,255,0.05)", color: "#fff" }} />
          <input placeholder="Email" style={{ padding: 12, borderRadius: 8, border: "1px solid rgba(255,255,255,0.1)", background: "rgba(255,255,255,0.05)", color: "#fff" }} />
          <textarea placeholder="Message" rows={3} style={{ padding: 12, borderRadius: 8, border: "1px solid rgba(255,255,255,0.1)", background: "rgba(255,255,255,0.05)", color: "#fff" }} />
          <button type="submit" style={{ padding: "12px 24px", background: "#7c3aed", color: "#fff", border: "none", borderRadius: 8, cursor: "pointer" }}>Send</button>
        </form>
      )}
      {component.type === "newsletter-form" && (
        <div style={{ textAlign: "center" }}>
          <h3>Subscribe</h3>
          <div style={{ display: "flex", gap: 8, maxWidth: 400, margin: "12px auto 0" }}>
            <input placeholder={component.props.placeholder || "Email"} style={{ flex: 1, padding: 12, borderRadius: 8, border: "1px solid rgba(255,255,255,0.1)", background: "rgba(255,255,255,0.05)", color: "#fff" }} />
            <button style={{ padding: "12px 24px", background: "#7c3aed", color: "#fff", border: "none", borderRadius: 8, cursor: "pointer" }}>{component.props.cta}</button>
          </div>
        </div>
      )}
      {component.type === "code-block" && <pre style={{ overflowX: "auto" }}><code>{component.props.code}</code></pre>}
      {component.type === "html-embed" && (
        // Never injected into the app page: a sealed frame with no scripts (spec 0031 AC-6). It runs live in the site preview.
        <iframe title="HTML embed" sandbox="" srcDoc={component.props.html || ""} style={{ border: "none", width: "100%", height: 200, pointerEvents: "none" }} />
      )}
      {component.type === "map" && <iframe style={{ border: "none", width: "100%", height: 400 }} src={`https://maps.google.com/maps?q=${encodeURIComponent(component.props.address || "New York")}&z=${component.props.zoom || "12"}&output=embed`} loading="lazy" />}
      {component.type === "slider" && (
        <div style={{ overflow: "hidden", position: "relative" }}>
          <div style={{ display: "flex", transition: "transform 0.3s" }}>
            {(component.props.slides || "").split(",").map((s: string, i: number) => <div key={i} style={{ minWidth: "100%", padding: 20 }}>{s.trim()}</div>)}
          </div>
        </div>
      )}
      {component.type === "carousel" && (
        <div style={{ display: "flex", overflowX: "auto", scrollSnapType: "x mandatory", gap: 8 }}>
          {(component.props.images || "").split(",").map((url: string, i: number) => <img key={i} src={url.trim()} style={{ scrollSnapAlign: "start", width: "80%", flexShrink: 0, aspectRatio: "16/10", objectFit: "cover", borderRadius: 8 }} />)}
        </div>
      )}
      {/* Container types render children inside a SortableContext; the feature grid renders its own below */}
      {isContainer && component.type !== "feature-grid" && (
        <div style={{ minHeight: 24 }}>
          {component.children.length === 0 && (
            <div className="text-[10px] text-text-muted text-center py-3">Drop components here</div>
          )}
          <SortableContext items={childrenIds} strategy={verticalListSortingStrategy}>
            {component.children.map(child => (
              <SortableItem key={child.id} component={child} depth={depth + 1}
                selectedId={selectedId} device={device} parentId={component.id}
                onSelect={onSelect} onUpdate={onUpdate} />
            ))}
          </SortableContext>
        </div>
      )}
      {component.type === "feature-grid" && (
        <div style={{ display: "grid", gridTemplateColumns: `repeat(${component.props.columns || 3}, 1fr)`, gap: 24, minHeight: 24 }}>
          {component.children.length === 0 && (
            <div className="text-[10px] text-text-muted text-center py-3" style={{ gridColumn: "1 / -1" }}>Drop components here</div>
          )}
          <SortableContext items={childrenIds} strategy={verticalListSortingStrategy}>
            {component.children.map(child => (
              <SortableItem key={child.id} component={child} depth={depth + 1}
                selectedId={selectedId} device={device} parentId={component.id}
                onSelect={onSelect} onUpdate={onUpdate} />
            ))}
          </SortableContext>
        </div>
      )}
    </div>
  );
};
