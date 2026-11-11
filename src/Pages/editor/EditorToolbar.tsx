import React from "react";
import type { Device } from "@/types/editor";
import { ArrowLeft, Undo2, Redo2, Loader2, Save, EyeOff, Eye, RotateCw } from "lucide-react";
import { DEVICE_ICONS } from "./constants";

/* ===================================================================
   TOOLBAR
   =================================================================== */
export const EditorToolbar: React.FC<{
  device: Device; onDeviceChange: (d: Device) => void;
  onUndo: () => void; onRedo: () => void; canUndo: boolean; canRedo: boolean;
  onSave: () => void; saving: boolean; saved: boolean; saveFailed: boolean; preview: boolean;
  onPreviewToggle: () => void;
  projectName: string; onBack: () => void;
}> = ({ device, onDeviceChange, onUndo, onRedo, canUndo, canRedo, onSave, saving, saved, saveFailed, preview, onPreviewToggle, projectName, onBack }) => (
  <header className="h-12 border-b border-white/10 bg-black/40 backdrop-blur-xl px-4 flex items-center justify-between shrink-0 z-30">
    <div className="flex items-center gap-3">
      <button onClick={onBack} className="p-1.5 rounded-lg hover:bg-white/10 text-gray-400 hover:text-white transition-colors"><ArrowLeft className="w-4 h-4" /></button>
      <h1 className="text-sm font-semibold text-white truncate max-w-[160px]">{projectName || "Untitled"}</h1>
    </div>
    <div className="flex items-center gap-1.5">
      <div className="flex items-center gap-0.5 p-0.5 bg-white/5 border border-white/10 rounded-lg">
        {(["desktop", "tablet", "mobile"] as Device[]).map(d => (
          <button key={d} onClick={() => onDeviceChange(d)} className={`p-1.5 rounded-md transition-colors ${device === d ? "bg-purple-500/20 text-purple-400" : "text-gray-500 hover:text-gray-300"}`}>{DEVICE_ICONS[d]}</button>
        ))}
      </div>
      <div className="w-px h-5 bg-white/10 mx-1" />
      <button onClick={onUndo} disabled={!canUndo} title="Undo (Ctrl+Z)" aria-label="Undo" className="p-1.5 rounded-lg hover:bg-white/10 text-gray-500 hover:text-white disabled:opacity-30 transition-colors"><Undo2 className="w-3.5 h-3.5" /></button>
      <button onClick={onRedo} disabled={!canRedo} title="Redo (Ctrl+Shift+Z)" aria-label="Redo" className="p-1.5 rounded-lg hover:bg-white/10 text-gray-500 hover:text-white disabled:opacity-30 transition-colors"><Redo2 className="w-3.5 h-3.5" /></button>
      <div className="w-px h-5 bg-white/10 mx-1" />
      <span role="status" aria-live="polite" className={`text-[11px] mr-1 ${saveFailed ? "text-red-400" : "text-gray-500"}`}>
        {saving ? "Saving…" : saveFailed ? "Save failed" : saved ? "All changes saved" : "Unsaved changes"}
      </span>
      <button onClick={onSave} disabled={saving} className={`flex items-center gap-1.5 px-3 py-1.5 rounded-lg disabled:opacity-50 text-white text-xs font-semibold transition-colors ${saveFailed ? "bg-red-600 hover:bg-red-500" : "bg-purple-600 hover:bg-purple-500"}`}>
        {saving ? <Loader2 className="w-3 h-3 animate-spin" /> : saveFailed ? <RotateCw className="w-3 h-3" /> : <Save className="w-3 h-3" />}{saving ? "Saving" : saveFailed ? "Retry" : saved ? "Saved" : "Save"}
      </button>
      <button onClick={onPreviewToggle} title="Preview" aria-label="Preview" className={`p-1.5 rounded-lg transition-colors ${preview ? "bg-purple-500/20 text-purple-400" : "hover:bg-white/10 text-gray-500 hover:text-white"}`}>{preview ? <EyeOff className="w-3.5 h-3.5" /> : <Eye className="w-3.5 h-3.5" />}</button>
    </div>
  </header>
);
