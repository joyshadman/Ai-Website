import React, { useState } from "react";
import type { ComponentType } from "@/types/editor";
import { Layout, Type, Image, Grid3X3, Search } from "lucide-react";
import { COMPONENT_LABELS } from "./constants";

/* ===================================================================
   COMPONENTS PANEL (Left Sidebar)
   =================================================================== */
export const ComponentsPanel: React.FC<{ onAddComponent: (type: ComponentType) => void }> = ({ onAddComponent }) => {
  const [search, setSearch] = useState("");
  const CATEGORIES: { key: string; label: string; icon: React.ReactNode; types: ComponentType[] }[] = [
    { key: "structure", label: "Structure", icon: <Layout className="w-3.5 h-3.5" />, types: ["container", "section", "row", "column"] },
    { key: "content", label: "Content", icon: <Type className="w-3.5 h-3.5" />, types: ["heading", "text", "button", "icon", "divider", "spacer"] },
    { key: "media", label: "Media", icon: <Image className="w-3.5 h-3.5" />, types: ["image", "video", "gallery"] },
    { key: "widgets", label: "Widgets", icon: <Grid3X3 className="w-3.5 h-3.5" />, types: ["card", "testimonial", "faq", "pricing", "feature-grid", "map", "code-block", "html-embed", "slider", "carousel"] },
    { key: "sections", label: "Sections", icon: <Layout className="w-3.5 h-3.5" />, types: ["hero", "navbar", "footer", "contact-form", "newsletter-form"] },
  ];
  return (
    <div className="flex flex-col h-full">
      <div className="p-3 border-b border-white/5">
        <div className="relative">
          <Search className="absolute left-2.5 top-1/2 -translate-y-1/2 w-3 h-3 text-gray-500" />
          <input value={search} onChange={e => setSearch(e.target.value)}
            placeholder="Search components..." className="w-full bg-white/5 border border-white/10 rounded-lg pl-7 pr-2 py-1.5 text-xs text-white placeholder-gray-600 focus:outline-none focus:border-purple-500/40" />
        </div>
      </div>
      <div className="flex-1 overflow-y-auto p-3 space-y-3" style={{ scrollbarWidth: "thin" }}>
        {CATEGORIES.map(cat => {
          const types = cat.types.filter(t => !search || COMPONENT_LABELS[t]?.toLowerCase().includes(search.toLowerCase()));
          if (types.length === 0) return null;
          return (
            <div key={cat.key}>
              <div className="flex items-center gap-1.5 mb-1.5 text-[10px] font-bold uppercase tracking-widest text-gray-500">
                {cat.icon}{cat.label}
              </div>
              <div className="grid grid-cols-2 gap-1">
                {types.map(type => (
                  <button key={type} onClick={() => onAddComponent(type)}
                    draggable onDragStart={e => e.dataTransfer.setData("text/plain", type)}
                    className="text-[10px] text-left px-2 py-1.5 rounded-lg bg-white/5 border border-white/5 hover:bg-white/10 hover:border-purple-500/30 text-gray-400 hover:text-white transition-all truncate">
                    {COMPONENT_LABELS[type] || type}
                  </button>
                ))}
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
};
