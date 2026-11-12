import React, { useState, useEffect } from "react";
import type { Page } from "@/types/editor";
import { type ChooseImage, ChooseButton } from "./elementEditors";
import { cleanFavicon } from "@/lib/siteStyles";
import { FileText, Globe, X, Edit3, Plus } from "lucide-react";

export const PagesPanel: React.FC<{
  pages: Page[]; activePageId: string; websiteName: string;
  onSwitchPage: (id: string) => void;
  onAddPage: () => void;
  onRenamePage: (id: string, name: string) => void;
  onDeletePage: (id: string) => void;
  onRenameWebsite: (name: string) => void;
  favicon: string; onFaviconChange: (favicon: string) => void; onChooseImage: ChooseImage;
}> = ({ pages, activePageId, websiteName, onSwitchPage, onAddPage, onRenamePage, onDeletePage, onRenameWebsite, favicon, onFaviconChange, onChooseImage }) => {
  const [editingPageId, setEditingPageId] = useState<string | null>(null);
  const [editingName, setEditingName] = useState("");
  const [editingWebsite, setEditingWebsite] = useState(false);
  const [websiteNameInput, setWebsiteNameInput] = useState(websiteName);
  // The site icon (spec 0006): a typed URL commits on blur or Enter, and only when valid.
  const [iconDraft, setIconDraft] = useState(favicon);
  const [iconError, setIconError] = useState(false);
  useEffect(() => { setIconDraft(favicon); setIconError(false); }, [favicon]);
  const commitIcon = () => {
    const clean = cleanFavicon(iconDraft);
    if (clean === null) { setIconError(true); return; }
    setIconError(false);
    if (clean !== favicon) onFaviconChange(clean);
  };
  return (
    <div className="flex flex-col h-full">
      <div className="p-3 border-b border-border space-y-2">
        {editingWebsite ? (
          <input value={websiteNameInput} onChange={e => setWebsiteNameInput(e.target.value)}
            onBlur={() => { onRenameWebsite(websiteNameInput); setEditingWebsite(false); }}
            onKeyDown={e => { if (e.key === "Enter") { onRenameWebsite(websiteNameInput); setEditingWebsite(false); } if (e.key === "Escape") setEditingWebsite(false); }}
            className="w-full bg-raised border border-accent-text rounded px-2 py-1 text-xs text-text outline-none" autoFocus />
        ) : (
          <h3 className="text-xs font-semibold text-text truncate flex items-center gap-1 cursor-pointer hover:text-accent-text" onClick={() => { setWebsiteNameInput(websiteName); setEditingWebsite(true); }}>
            <FileText className="w-3 h-3 shrink-0" /> {websiteName || "Untitled"}
          </h3>
        )}
        <div className="space-y-1">
          <div className="text-[10px] text-text-muted uppercase tracking-wider">Site icon</div>
          <div className="flex items-center gap-1">
            <div className="w-6 h-6 shrink-0 rounded bg-raised border border-border flex items-center justify-center overflow-hidden">
              {favicon ? <img src={favicon} alt="" className="w-full h-full object-contain" /> : <Globe className="w-3 h-3 text-text-muted" />}
            </div>
            <input value={iconDraft} onChange={e => setIconDraft(e.target.value)} onBlur={commitIcon}
              onKeyDown={e => { if (e.key === "Enter") (e.target as HTMLInputElement).blur(); }}
              placeholder="None" aria-label="Site icon URL" aria-invalid={iconError}
              className={`flex-1 min-w-0 bg-raised border rounded-lg px-2 py-1 text-[11px] text-text placeholder:text-text-muted focus:outline-none ${iconError ? "border-danger" : "border-border focus:border-accent-text"}`} />
            {favicon && (
              <button type="button" onClick={() => onFaviconChange("")} aria-label="Remove site icon" className="p-1 rounded text-text-muted hover:text-danger"><X className="w-3 h-3" /></button>
            )}
          </div>
          {iconError && <p className="text-[10px] text-danger">Use an uploaded image or an http(s) address.</p>}
          <ChooseButton onClick={() => onChooseImage(asset => onFaviconChange(asset.url))} />
        </div>
      </div>
      <div className="flex-1 overflow-y-auto p-2 space-y-0.5" style={{ scrollbarWidth: "thin" }}>
        {pages.map(p => (
          <div key={p.id} className={`group flex items-center gap-1 px-2 py-1.5 rounded-lg cursor-pointer text-[11px] transition-colors ${p.id === activePageId ? "bg-accent-subtle text-accent-text" : "text-text-muted hover:bg-raised hover:text-text"}`}
            onClick={() => onSwitchPage(p.id)}>
            <FileText className="w-3 h-3 shrink-0 opacity-50" />
            {editingPageId === p.id ? (
              <input value={editingName} onChange={e => setEditingName(e.target.value)}
                onBlur={() => { onRenamePage(p.id, editingName); setEditingPageId(null); }}
                onKeyDown={e => { if (e.key === "Enter") { onRenamePage(p.id, editingName); setEditingPageId(null); } if (e.key === "Escape") setEditingPageId(null); }}
                className="flex-1 bg-raised border border-accent-text rounded px-1 py-0.5 text-[11px] text-text outline-none" autoFocus
                onClick={e => e.stopPropagation()} />
            ) : (
              <span className="flex-1 truncate">{p.name}</span>
            )}
            {p.id !== "page-1" && (
              <button onClick={e => { e.stopPropagation(); onDeletePage(p.id); }} className="opacity-0 group-hover:opacity-100 p-0.5 hover:bg-danger-subtle rounded text-danger">
                <X className="w-3 h-3" />
              </button>
            )}
            <button onClick={e => { e.stopPropagation(); setEditingPageId(p.id); setEditingName(p.name); }} className="opacity-0 group-hover:opacity-100 p-0.5 hover:bg-raised rounded text-text-muted">
              <Edit3 className="w-3 h-3" />
            </button>
          </div>
        ))}
      </div>
      <div className="p-2 border-t border-border">
        <button onClick={onAddPage} className="w-full flex items-center justify-center gap-1 px-2 py-1.5 rounded-lg text-[11px] text-text-muted hover:text-text hover:bg-raised transition-colors">
          <Plus className="w-3 h-3" /> Add Page
        </button>
      </div>
    </div>
  );
};
