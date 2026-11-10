import React from "react";
import { RotateCcw, ChevronDown, ChevronRight } from "lucide-react";

/* ===================================================================
   STYLES PANEL (Right Sidebar)
   =================================================================== */
/** `overridden`: this device sets its own value (spec 0005 AC-11); reset drops it so the layer below shows. */
export const StyleRow: React.FC<{ label: string; children: React.ReactNode; overridden?: boolean; onReset?: () => void }> = ({ label, children, overridden, onReset }) => (
  <div className="flex items-center justify-between gap-2 min-h-0">
    <span className="flex items-center gap-1 shrink-0 w-16 min-w-0">
      <span className={`text-[10px] uppercase tracking-wider truncate ${overridden ? "text-purple-300" : "text-gray-500"}`}>{label}</span>
      {overridden && <span aria-hidden className="w-1.5 h-1.5 rounded-full bg-purple-400 shrink-0" />}
      {overridden && onReset && (
        <button type="button" onClick={onReset} title={`Reset ${label} to the value below`} aria-label={`Reset ${label}`}
          className="shrink-0 text-gray-500 hover:text-purple-300 transition-colors">
          <RotateCcw className="w-2.5 h-2.5" />
        </button>
      )}
    </span>
    <div className="flex-1 flex items-center gap-1 min-w-0">{children}</div>
  </div>
);

export const PanelSection: React.FC<{ title: string; open: boolean; dot: boolean; onToggle: () => void; children: React.ReactNode }> = ({ title, open, dot, onToggle, children }) => (
  <section className="border-b border-white/5">
    <button type="button" onClick={onToggle} aria-expanded={open}
      className="w-full flex items-center gap-1.5 px-3 py-2 text-[10px] font-bold text-gray-500 uppercase tracking-wider hover:text-gray-300 transition-colors">
      {open ? <ChevronDown className="w-3 h-3" /> : <ChevronRight className="w-3 h-3" />}
      {title}
      {dot && <span aria-label="Has device overrides" className="w-1.5 h-1.5 rounded-full bg-purple-400" />}
    </button>
    {open && <div className="px-3 pb-3 space-y-2">{children}</div>}
  </section>
);

export const StyleInput: React.FC<{ value: string; onChange: (v: string) => void; placeholder?: string; type?: string }> = ({ value, onChange, placeholder, type }) => (
  <input type={type || "text"} value={value || ""} onChange={e => onChange(e.target.value)}
    placeholder={placeholder} className="w-full bg-white/5 border border-white/10 rounded-lg px-2 py-1 text-[11px] text-white placeholder-gray-600 focus:outline-none focus:border-purple-500/40 transition-colors" />
);

export const ColorInput: React.FC<{ value: string; onChange: (v: string) => void }> = ({ value, onChange }) => (
  <div className="flex items-center gap-1">
    <input type="color" value={value || "#000000"} onChange={e => onChange(e.target.value)}
      className="w-6 h-6 rounded cursor-pointer border border-white/10 bg-transparent p-0.5" />
    <StyleInput value={value} onChange={onChange} placeholder="#000000" />
  </div>
);

export const NumberInput: React.FC<{ value: string; onChange: (v: string) => void; suffix?: string }> = ({ value, onChange, suffix }) => (
  <div className="flex items-center gap-0.5">
    <StyleInput value={value} onChange={onChange} />
    {suffix && <span className="text-[10px] text-gray-600">{suffix}</span>}
  </div>
);

export const SelectInput: React.FC<{ value: string; onChange: (v: string) => void; options: { label: string; value: string }[] }> = ({ value, onChange, options }) => (
  <select value={value || ""} onChange={e => onChange(e.target.value)}
    className="w-full bg-white/5 border border-white/10 rounded-lg px-2 py-1 text-[11px] text-white focus:outline-none focus:border-purple-500/40 transition-colors">
    <option value="">Default</option>
    {options.map(o => <option key={o.value} value={o.value}>{o.label}</option>)}
  </select>
);
