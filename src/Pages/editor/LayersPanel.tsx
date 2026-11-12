import React, { useState, useRef, useEffect } from "react";
import type { EditorComponent } from "@/types/editor";
import { COMPONENT_LABELS } from "./constants";
import { ChevronDown, ChevronRight, Trash2 } from "lucide-react";
import { type Placement, findComponent, containsId, isContainerNode, locate } from "./tree";

/* ===================================================================
   LAYERS PANEL
   =================================================================== */
/* Layers drag (AC-7): native drag and drop, so the pointer's row zone picks above, below, or inside. */
type LayerZone = "above" | "below" | "inside" | "first";
type LayerDrag = {
  id: string | null;
  indicator: { id: string; zone: LayerZone } | null;
  canDrop: (overId: string) => boolean;
  start: (id: string) => void;
  over: (id: string, zone: LayerZone) => void;
  drop: () => void;
  end: () => void;
};

const AUTO_EXPAND_MS = 600;

const LayerTreeItem: React.FC<{
  component: EditorComponent; depth: number; selectedId: string | null; drag: LayerDrag;
  onSelect: (id: string) => void; onDelete: (id: string) => void;
}> = ({ component, depth, selectedId, drag, onSelect, onDelete }) => {
  const [open, setOpen] = useState(true);
  const expandTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  // A lone space between inline elements keeps the layout, but means nothing in this list.
  const shownChildren = component.children.filter(c => c.tag !== "#text" || (c.props.html ?? "").trim() !== "");
  const hasChildren = shownChildren.length > 0;
  const isContainer = isContainerNode(component);
  const zone = drag.indicator?.id === component.id ? drag.indicator.zone : null;
  const clearTimer = () => { if (expandTimer.current) { clearTimeout(expandTimer.current); expandTimer.current = null; } };
  useEffect(() => clearTimer, []);

  const handleDragOver = (e: React.DragEvent<HTMLDivElement>) => {
    if (!drag.id || !drag.canDrop(component.id)) return;
    e.preventDefault();
    e.stopPropagation();
    e.dataTransfer.dropEffect = "move";
    const r = e.currentTarget.getBoundingClientRect();
    const y = (e.clientY - r.top) / r.height;
    // Containers: top 25% above, middle 50% inside, bottom 25% below; other rows split in half.
    let next: LayerZone = isContainer ? (y < 0.25 ? "above" : y > 0.75 ? "below" : "inside") : (y < 0.5 ? "above" : "below");
    if (next === "below" && isContainer && open && hasChildren) next = "first";
    if (zone !== next) drag.over(component.id, next);
    if (isContainer && hasChildren && !open && !expandTimer.current) {
      expandTimer.current = setTimeout(() => { expandTimer.current = null; setOpen(true); }, AUTO_EXPAND_MS);
    }
  };

  return (
    <div>
      <div data-layer-id={component.id} onClick={() => onSelect(component.id)}
        draggable
        onDragStart={e => { e.stopPropagation(); e.dataTransfer.effectAllowed = "move"; e.dataTransfer.setData("application/x-apexium-layer", component.id); drag.start(component.id); }}
        onDragEnd={() => { clearTimer(); drag.end(); }}
        onDragOver={handleDragOver}
        onDragLeave={clearTimer}
        onDrop={e => { e.preventDefault(); e.stopPropagation(); clearTimer(); drag.drop(); }}
        className={`relative flex items-center gap-1 px-2 py-1.5 rounded-lg cursor-pointer text-[11px] transition-colors group ${selectedId === component.id ? "bg-accent-subtle text-accent-text" : "text-text-muted hover:bg-raised hover:text-text"} ${zone === "inside" ? "ring-1 ring-accent-text bg-accent-subtle" : ""} ${drag.id === component.id ? "opacity-40" : ""}`}
        style={{ paddingLeft: `${12 + depth * 16}px` }}>
        {(zone === "above" || zone === "below" || zone === "first") && (
          <span aria-hidden className="absolute right-1 h-0.5 rounded-full bg-accent pointer-events-none"
            style={{ left: `${8 + (zone === "first" ? depth + 1 : depth) * 16}px`, ...(zone === "above" ? { top: -1 } : { bottom: -1 }) }} />
        )}
        {hasChildren ? (
          <button onClick={e => { e.stopPropagation(); setOpen(!open); }} className="p-0.5" aria-label={open ? "Collapse" : "Expand"}>{open ? <ChevronDown className="w-3 h-3" /> : <ChevronRight className="w-3 h-3" />}</button>
        ) : <span className="w-4" />}
        <span className="truncate">{component.name || COMPONENT_LABELS[component.type] || component.type}</span>
        {component.type !== "element" && <span className="text-[10px] text-text-muted shrink-0">{COMPONENT_LABELS[component.type] || component.type}</span>}
        <button onClick={e => { e.stopPropagation(); onDelete(component.id); }} aria-label="Delete" className="ml-auto opacity-0 group-hover:opacity-100 p-0.5 hover:bg-danger-subtle rounded text-danger"><Trash2 className="w-3 h-3" /></button>
      </div>
      {open && hasChildren && shownChildren.map(child => (
        <LayerTreeItem key={child.id} component={child} depth={depth + 1} selectedId={selectedId} drag={drag} onSelect={onSelect} onDelete={onDelete} />
      ))}
    </div>
  );
};

export const LayersPanel: React.FC<{
  components: EditorComponent[]; selectedId: string | null;
  onSelect: (id: string) => void; onDelete: (id: string) => void;
  onMove: (id: string, to: Placement) => void; onDraggingChange: (dragging: boolean) => void;
}> = ({ components, selectedId, onSelect, onDelete, onMove, onDraggingChange }) => {
  const [dragId, setDragId] = useState<string | null>(null);
  const [indicator, setIndicator] = useState<LayerDrag["indicator"]>(null);
  const dragged = dragId ? findComponent(components, dragId) : null;
  const end = () => { setDragId(null); setIndicator(null); onDraggingChange(false); };
  const drag: LayerDrag = {
    id: dragId,
    indicator,
    // Never into itself or its own descendants.
    canDrop: overId => !!dragged && !containsId(dragged, overId),
    start: id => { setDragId(id); onDraggingChange(true); },
    over: (id, zone) => setIndicator({ id, zone }),
    drop: () => {
      if (dragId && indicator) {
        const over = findComponent(components, indicator.id);
        const overLoc = locate(components, indicator.id);
        if (over && overLoc) {
          const to: Placement = indicator.zone === "inside" ? { parentId: over.id, index: over.children.length }
            : indicator.zone === "first" ? { parentId: over.id, index: 0 }
            : { parentId: overLoc.parentId, index: overLoc.index + (indicator.zone === "below" ? 1 : 0) };
          // `moveTo` counts the index after removal.
          const from = locate(components, dragId);
          if (from && from.parentId === to.parentId && from.index < to.index) to.index -= 1;
          onMove(dragId, to);
        }
      }
      end();
    },
    end,
  };
  return (
    <div className="flex flex-col h-full">
      <div className="flex-1 overflow-y-auto p-2 space-y-0.5" style={{ scrollbarWidth: "thin" }}
        onDragLeave={e => { if (!e.currentTarget.contains(e.relatedTarget as Node | null)) setIndicator(null); }}>
        {components.length === 0 ? <p className="text-xs text-text-muted text-center py-8">No components yet. Add one from the Add tab.</p> : components.map(c => (
          <LayerTreeItem key={c.id} component={c} depth={0} selectedId={selectedId} drag={drag} onSelect={onSelect} onDelete={onDelete} />
        ))}
      </div>
    </div>
  );
};
