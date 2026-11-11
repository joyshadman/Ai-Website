import React, { useEffect, useState } from "react";
import { Bold, Italic, Link2, RemoveFormatting } from "lucide-react";
import type { ElementLink, Page } from "@/types/editor";
import { normalizeUrl } from "@/lib/links";
import { type ChooseFile, type SectionTarget, LinkEditor } from "./elementEditors";

/** Where the bar sits, in the editor window's coordinates, plus the command states it shows. */
export type FormatBarState = {
  top: number; left: number; bottom: number;
  bold: boolean; italic: boolean; canLink: boolean;
};

export type LinkDraft = { link: ElementLink | undefined; target?: SectionTarget };

/** Spec 0015 AC-7: Apply waits for a link that can actually publish. */
export function linkComplete(link: ElementLink | undefined): boolean {
  if (!link) return false;
  if (link.kind === "url") return !!normalizeUrl(link.url ?? "");
  if (link.kind === "page") return !!link.pageId;
  if (link.kind === "section") return !!link.pageId && !!link.targetId;
  return !!link.url;
}

// Pressing a bar button must not take focus or the text selection out of the frame (AC-3).
const keepSelection = (e: React.MouseEvent) => e.preventDefault();

/* ===================================================================
   FORMAT BAR: shown while typing in place on the frame canvas (spec 0015 AC-3, AC-4, AC-7)
   =================================================================== */
export const CanvasFormatBar: React.FC<{
  bar: FormatBarState;
  /** The link popover, open when not null; `initial` is the link under the caret. */
  linking: { initial: ElementLink | undefined } | null;
  pages: Page[];
  selfId: string;
  onChooseFile?: ChooseFile;
  onBold: () => void; onItalic: () => void; onClear: () => void; onLink: () => void;
  onApply: (draft: LinkDraft) => void;
  onDismiss: () => void;
}> = ({ bar, linking, pages, selfId, onChooseFile, onBold, onItalic, onClear, onLink, onApply, onDismiss }) => {
  const [draft, setDraft] = useState<LinkDraft>({ link: undefined });
  useEffect(() => { if (linking) setDraft({ link: linking.initial }); }, [linking]);

  const above = bar.top - 40 >= 8;
  const style: React.CSSProperties = { top: above ? bar.top - 6 : bar.bottom + 6, left: Math.max(bar.left, 8), transform: above ? "translateY(-100%)" : undefined };
  const buttons = [
    { label: "Bold (Ctrl+B)", icon: <Bold className="w-3.5 h-3.5" />, onClick: onBold, pressed: bar.bold, enabled: true },
    { label: "Italic (Ctrl+I)", icon: <Italic className="w-3.5 h-3.5" />, onClick: onItalic, pressed: bar.italic, enabled: true },
    { label: "Link (Ctrl+K)", icon: <Link2 className="w-3.5 h-3.5" />, onClick: onLink, pressed: !!linking, enabled: bar.canLink || !!linking },
    { label: "Clear formatting", icon: <RemoveFormatting className="w-3.5 h-3.5" />, onClick: onClear, pressed: false, enabled: true },
  ];
  // None applies only when it removes a link that is there.
  const canApply = draft.link ? linkComplete(draft.link) : !!linking?.initial;

  return (
    <div className="fixed z-50" style={style} onClick={e => e.stopPropagation()}>
      <div role="toolbar" aria-label="Text formatting" onMouseDown={keepSelection}
        className="flex items-center gap-0.5 bg-purple-600 rounded-md px-0.5 py-0.5 shadow-lg shadow-black/40 w-max">
        {buttons.map(b => (
          <button key={b.label} type="button" title={b.label} aria-label={b.label} aria-pressed={b.pressed} disabled={!b.enabled}
            onMouseDown={keepSelection} onClick={b.onClick}
            className={`p-1 rounded text-white transition-colors disabled:opacity-35 ${b.pressed ? "bg-white/25" : "hover:bg-white/20"}`}>
            {b.icon}
          </button>
        ))}
      </div>
      {linking && (
        <div role="dialog" aria-label="Link" className="mt-1.5 w-64 p-3 space-y-3 rounded-xl bg-[#0b0b0f] border border-white/10 shadow-2xl shadow-black/60"
          onKeyDown={e => { if (e.key === "Escape") { e.preventDefault(); e.stopPropagation(); onDismiss(); } }}>
          <LinkEditor link={draft.link} pages={pages} selfId={selfId} onChooseFile={onChooseFile}
            onChange={(link, target) => setDraft(prev => ({ link, target: link?.kind === "section" ? target ?? prev.target : undefined }))} />
          <div className="flex justify-end gap-2">
            <button type="button" onClick={onDismiss} className="px-2.5 py-1 rounded-lg text-[11px] text-gray-400 hover:text-white hover:bg-white/5">Cancel</button>
            <button type="button" disabled={!canApply} onClick={() => onApply(draft)}
              className="px-2.5 py-1 rounded-lg text-[11px] font-medium text-white bg-purple-600 hover:bg-purple-500 disabled:opacity-40 disabled:hover:bg-purple-600">Apply</button>
          </div>
        </div>
      )}
    </div>
  );
};
