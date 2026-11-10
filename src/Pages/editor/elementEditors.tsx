import type { ElementLink, MediaAsset, Page, NavItem, EditorComponent, ElementAnimation, EntrancePreset, HoverPreset } from "@/types/editor";
import React, { useState, useEffect } from "react";
import { cleanDownloadName, normalizeUrl, defaultNewTab, walkComponents, LINKABLE_TYPES, isBrokenLink, fileLinkLabel, isMediaFileUrl } from "@/lib/links";
import { COMPONENT_LABELS, uid } from "./constants";
import { StyleRow, StyleInput } from "./fields";
import { AlertTriangle, Trash2, Plus, Image, ArrowUp, ArrowDown } from "lucide-react";
import { sanitizeAnimation, cleanDelay, playEntrance, ENTRANCE_PRESETS, ENTRANCE_LABELS, SPEEDS, SPEED_LABELS, HOVER_PRESETS, HOVER_LABELS } from "@/lib/animations";
import { canvasElement } from "./canvasFrame";

/* ===================================================================
   LINK EDITOR (Link tab): URL, page, or section links (spec 0002)
   =================================================================== */
export type SectionTarget = { pageId: string; targetId: string };
type LinkChange = (link: ElementLink | undefined, target?: SectionTarget) => void;
/** Opens the media picker in link mode (Files tab first, Images beside it; spec 0009). */
export type ChooseFile = (onPick: (asset: MediaAsset) => void) => void;

export const LinkEditor: React.FC<{
  link?: ElementLink; pages: Page[]; selfId: string; disabledReason?: string | null; onChange: LinkChange; onChooseFile?: ChooseFile;
}> = ({ link, pages, selfId, disabledReason, onChange, onChooseFile }) => {
  const [urlDraft, setUrlDraft] = useState(link?.kind === "url" ? link.url ?? "" : "");
  const [urlError, setUrlError] = useState<string | null>(null);
  const [tabTouched, setTabTouched] = useState(false);
  const [sectionPageId, setSectionPageId] = useState(link?.kind === "section" ? link.pageId ?? "" : pages[0]?.id ?? "");
  const fileNameNow = link?.kind === "file" && typeof link.fileName === "string" ? link.fileName : "";
  const [nameDraft, setNameDraft] = useState(fileNameNow);
  useEffect(() => { setUrlDraft(link?.kind === "url" ? link.url ?? "" : ""); setUrlError(null); }, [selfId]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => { setNameDraft(fileNameNow); }, [selfId, fileNameNow]);

  if (disabledReason) {
    return <p className="text-[10px] text-gray-500 leading-relaxed bg-white/[0.03] border border-white/10 rounded-lg p-2">{disabledReason}</p>;
  }

  const kind = link?.kind ?? "none";
  const setKind = (k: string) => {
    if (k === "none") return onChange(undefined);
    if (k === "url") { setUrlDraft(""); setUrlError(null); setTabTouched(false); return onChange({ kind: "url", url: "", newTab: true }); }
    if (k === "page") return onChange({ kind: "page", pageId: pages[0]?.id ?? "", newTab: false });
    if (k === "section") { const pid = sectionPageId || pages[0]?.id || ""; setSectionPageId(pid); return onChange({ kind: "section", pageId: pid, targetId: "", newTab: false }); }
    if (k === "file") return onChange({ kind: "file", url: "", fileName: "", newTab: false });
  };
  const pickFile = () => onChooseFile?.(asset =>
    onChange({ kind: "file", url: asset.url, fileName: cleanDownloadName(asset.fileName, asset.url), newTab: false }));
  const commitName = () => {
    if (link?.kind !== "file") return;
    const fileName = cleanDownloadName(nameDraft, link.url ?? "");
    setNameDraft(fileName);
    if (fileName !== fileNameNow) onChange({ ...link, fileName, newTab: false });
  };
  const commitUrl = (text: string) => {
    setUrlDraft(text);
    if (!text.trim()) { setUrlError(null); return onChange({ kind: "url", url: "", newTab: link?.newTab ?? true }); }
    const url = normalizeUrl(text);
    if (!url) { setUrlError("Use a web address, email, or phone (http, https, mailto, tel)."); return; }
    setUrlError(null);
    onChange({ kind: "url", url, newTab: tabTouched ? link?.newTab ?? true : defaultNewTab("url", url) });
  };
  const targets: { id: string; label: string }[] = [];
  const sectionPage = pages.find(p => p.id === sectionPageId);
  if (sectionPage) walkComponents(sectionPage.components, c => {
    if (LINKABLE_TYPES.has(c.type) && c.id !== selfId) targets.push({ id: c.id, label: `${c.name || COMPONENT_LABELS[c.type]}${c.anchor ? ` (#${c.anchor})` : ""}` });
  });
  const broken = isBrokenLink(link, pages);

  return (
    <div className="space-y-2">
      <StyleRow label="Link">
        <select value={kind} onChange={e => setKind(e.target.value)}
          className="w-full bg-white/5 border border-white/10 rounded-lg px-2 py-1 text-[11px] text-white focus:outline-none focus:border-purple-500/40">
          <option value="none">None</option><option value="url">Web address</option><option value="page">Page</option><option value="section">Section</option>
          {onChooseFile && <option value="file">File download</option>}
        </select>
      </StyleRow>
      {kind === "file" && link && <>
        <StyleRow label="File">
          <div className="flex items-center gap-1 min-w-0">
            <span className="flex-1 min-w-0 truncate text-[11px] text-gray-300" title={fileLinkLabel(link)}>{fileLinkLabel(link) || "No file chosen"}</span>
            <ChooseButton onClick={pickFile} />
          </div>
        </StyleRow>
        {isMediaFileUrl(link.url) && (
          <StyleRow label="Save as">
            <input value={nameDraft} onChange={e => setNameDraft(e.target.value)} onBlur={commitName}
              onKeyDown={e => { if (e.key === "Enter") (e.target as HTMLInputElement).blur(); }}
              placeholder="File name" maxLength={220} aria-label="Download file name"
              className="w-full bg-white/5 border border-white/10 rounded-lg px-2 py-1 text-[11px] text-white placeholder-gray-600 focus:outline-none focus:border-purple-500/40" />
          </StyleRow>
        )}
        {!isMediaFileUrl(link.url) && <p className="text-[10px] text-gray-500">Choose a file. Until then it publishes without a link.</p>}
      </>}
      {kind === "url" && <>
        <StyleRow label="URL"><StyleInput value={urlDraft} onChange={commitUrl} placeholder="example.com" /></StyleRow>
        {urlError && <p className="text-[10px] text-red-400">{urlError}</p>}
      </>}
      {kind === "page" && (
        <StyleRow label="Page">
          <select value={link?.pageId ?? ""} onChange={e => onChange({ kind: "page", pageId: e.target.value, newTab: link?.newTab ?? false })}
            className="w-full bg-white/5 border border-white/10 rounded-lg px-2 py-1 text-[11px] text-white focus:outline-none focus:border-purple-500/40">
            {!pages.some(p => p.id === link?.pageId) && <option value="">Choose a page</option>}
            {pages.map(p => <option key={p.id} value={p.id}>{p.name} ({p.slug})</option>)}
          </select>
        </StyleRow>
      )}
      {kind === "section" && <>
        <StyleRow label="Page">
          <select value={sectionPageId} onChange={e => { setSectionPageId(e.target.value); onChange({ kind: "section", pageId: e.target.value, targetId: "", newTab: link?.newTab ?? false }); }}
            className="w-full bg-white/5 border border-white/10 rounded-lg px-2 py-1 text-[11px] text-white focus:outline-none focus:border-purple-500/40">
            {pages.map(p => <option key={p.id} value={p.id}>{p.name}</option>)}
          </select>
        </StyleRow>
        <StyleRow label="Section">
          <select value={link?.targetId ?? ""}
            onChange={e => { const targetId = e.target.value; onChange({ kind: "section", pageId: sectionPageId, targetId, newTab: link?.newTab ?? false }, targetId ? { pageId: sectionPageId, targetId } : undefined); }}
            className="w-full bg-white/5 border border-white/10 rounded-lg px-2 py-1 text-[11px] text-white focus:outline-none focus:border-purple-500/40">
            <option value="">Choose a section</option>
            {targets.map(t => <option key={t.id} value={t.id}>{t.label}</option>)}
          </select>
        </StyleRow>
      </>}
      {link && link.kind !== "file" && (
        <label className="flex items-center gap-2 text-[11px] text-gray-400 cursor-pointer">
          <input type="checkbox" checked={link.newTab} className="accent-purple-500"
            onChange={e => { setTabTouched(true); onChange({ ...link, newTab: e.target.checked }); }} />
          Open in new tab
        </label>
      )}
      {link && broken && (
        <p className="flex items-center gap-1 text-[10px] text-amber-400"><AlertTriangle className="w-3 h-3" />Broken link: its {link.kind === "page" ? "page" : "section"} no longer exists. It publishes without a link.</p>
      )}
      {link && (
        <button onClick={() => onChange(undefined)} className="text-[10px] text-red-400 hover:text-red-300">Remove link</button>
      )}
    </div>
  );
};

export const NavItemsEditor: React.FC<{
  items: NavItem[]; pages: Page[]; selfId: string; disabledReason?: string | null;
  onChange: (items: NavItem[], target?: SectionTarget) => void; onChooseFile?: ChooseFile;
}> = ({ items, pages, selfId, disabledReason, onChange, onChooseFile }) => (
  <div className="space-y-3">
    {items.map((item, i) => (
      <div key={item.id} className="space-y-1.5 p-2 rounded-lg bg-white/[0.02] border border-white/5">
        <div className="flex items-center gap-1">
          <StyleInput value={item.label} onChange={v => onChange(items.map(x => x.id === item.id ? { ...x, label: v } : x))} placeholder="Label" />
          <button onClick={() => onChange(items.filter(x => x.id !== item.id))} className="p-1 rounded hover:bg-red-500/20 text-red-400" title="Remove item"><Trash2 className="w-3 h-3" /></button>
        </div>
        <LinkEditor link={item.link} pages={pages} selfId={`${selfId}:${i}`} disabledReason={disabledReason} onChooseFile={onChooseFile}
          onChange={(link, target) => onChange(items.map(x => {
            if (x.id !== item.id) return x;
            const { link: _old, ...rest } = x;
            return link ? { ...rest, link } : rest;
          }), target)} />
      </div>
    ))}
    <button onClick={() => onChange([...items, { id: uid(), label: "New link" }])}
      className="w-full flex items-center justify-center gap-1 px-2 py-1.5 rounded-lg text-[11px] text-gray-400 hover:text-white hover:bg-white/5 transition-colors">
      <Plus className="w-3 h-3" /> Add item
    </button>
  </div>
);

/* Motion tab (spec 0004): entrance, speed, delay, hover, and Play on the canvas. */
const MOTION_SELECT = "w-full bg-white/5 border border-white/10 rounded-lg px-2 py-1 text-[11px] text-white focus:outline-none focus:border-purple-500/40 transition-colors";

export const MotionEditor: React.FC<{ component: EditorComponent; onChange: (animation: ElementAnimation | undefined) => void }> = ({ component, onChange }) => {
  const anim = sanitizeAnimation(component.animation, component.type);
  const entrance = anim?.entrance;
  const [delayDraft, setDelayDraft] = useState(String(entrance?.delay ?? 0));
  useEffect(() => { setDelayDraft(String(entrance?.delay ?? 0)); }, [component.id, entrance?.delay]);
  const commit = (next: ElementAnimation) => onChange(sanitizeAnimation(next, component.type));
  const setEntrance = (preset: string) => commit({
    ...anim,
    entrance: preset ? { preset: preset as EntrancePreset, speed: entrance?.speed ?? "normal", delay: entrance?.delay ?? 0 } : undefined,
  });
  // The delay commits on blur or Enter; text that is not a number reverts.
  const commitDelay = () => {
    if (!entrance) return;
    const n = Number(delayDraft.trim());
    if (delayDraft.trim() === "" || !Number.isFinite(n)) { setDelayDraft(String(entrance.delay)); return; }
    const delay = cleanDelay(n);
    setDelayDraft(String(delay));
    if (delay !== entrance.delay) commit({ ...anim, entrance: { ...entrance, delay } });
  };
  const play = () => {
    const el = canvasElement(component.id);
    if (el && entrance) playEntrance(el, entrance);
  };
  return <>
    <div className="text-[10px] font-bold text-gray-500 uppercase tracking-wider mb-1">Entrance</div>
    <StyleRow label="Effect">
      <select value={entrance?.preset ?? ""} onChange={e => setEntrance(e.target.value)} className={MOTION_SELECT}>
        <option value="">None</option>
        {ENTRANCE_PRESETS.map(p => <option key={p} value={p}>{ENTRANCE_LABELS[p]}</option>)}
      </select>
    </StyleRow>
    {entrance && <>
      <StyleRow label="Speed">
        <div className="flex w-full rounded-lg border border-white/10 overflow-hidden">
          {SPEEDS.map(sp => (
            <button key={sp} type="button" onClick={() => commit({ ...anim, entrance: { ...entrance, speed: sp } })}
              className={`flex-1 py-1 text-[10px] transition-colors ${entrance.speed === sp ? "bg-purple-500/20 text-purple-300" : "text-gray-500 hover:text-gray-300"}`}>
              {SPEED_LABELS[sp]}
            </button>
          ))}
        </div>
      </StyleRow>
      <StyleRow label="Delay">
        <input type="number" min={0} max={2} step={0.1} value={delayDraft}
          onChange={e => setDelayDraft(e.target.value)} onBlur={commitDelay}
          onKeyDown={e => { if (e.key === "Enter") (e.target as HTMLInputElement).blur(); }}
          className={MOTION_SELECT} />
        <span className="text-[10px] text-gray-600">s</span>
      </StyleRow>
    </>}
    <button type="button" onClick={play} disabled={!entrance}
      className="w-full mt-1 py-1.5 rounded-lg border border-white/10 text-[11px] text-gray-300 hover:text-white hover:border-purple-500/40 disabled:opacity-30 disabled:pointer-events-none transition-colors">
      Play entrance
    </button>
    <div className="text-[10px] font-bold text-gray-500 uppercase tracking-wider mb-1 mt-3">Hover</div>
    <StyleRow label="Effect">
      <select value={anim?.hover?.preset ?? ""} className={MOTION_SELECT}
        onChange={e => commit({ ...anim, hover: e.target.value ? { preset: e.target.value as HoverPreset } : undefined })}>
        <option value="">None</option>
        {HOVER_PRESETS.map(p => <option key={p} value={p}>{HOVER_LABELS[p]}</option>)}
      </select>
    </StyleRow>
    <p className="text-[10px] text-gray-600 pt-1">Entrances play once when the element scrolls into view. Visitors who reduce motion get a simple fade.</p>
  </>;
};

/* Image fields (spec 0006): every one keeps its URL box and gains a Choose button for the media picker. */
export type ChooseImage = (onPick: (asset: MediaAsset) => void) => void;

export const ChooseButton: React.FC<{ onClick: () => void; label?: string }> = ({ onClick, label = "Choose" }) => (
  <button type="button" onClick={onClick} title="Upload or pick an image"
    className="shrink-0 flex items-center gap-1 px-2 py-1 rounded-lg border border-white/10 text-[10px] text-gray-300 hover:text-white hover:border-purple-500/40 transition-colors">
    <Image className="w-3 h-3" />{label}
  </button>
);

/** Gallery and carousel images: the same comma separated `props.images`, edited as a list (AC-2). */
export const GalleryListEditor: React.FC<{ value: string; onChange: (value: string) => void; onChoose: ChooseImage }> = ({ value, onChange, onChoose }) => {
  const items = value.split(",").map(s => s.trim()).filter(Boolean);
  const [draft, setDraft] = useState("");
  const commit = (next: string[]) => onChange(next.join(","));
  const move = (i: number, delta: number) => {
    const next = [...items];
    const [item] = next.splice(i, 1);
    next.splice(i + delta, 0, item);
    commit(next);
  };
  return (
    <div className="space-y-1.5">
      {items.length === 0 && <p className="text-[10px] text-gray-600">No images yet.</p>}
      {items.map((url, i) => (
        <div key={`${i}:${url}`} className="flex items-center gap-1">
          <img src={url} alt="" className="w-8 h-8 rounded object-cover bg-white/5 shrink-0" loading="lazy" />
          <span className="flex-1 min-w-0 truncate text-[10px] text-gray-400" title={url}>{url}</span>
          <button type="button" onClick={() => move(i, -1)} disabled={i === 0} aria-label="Move image up" className="p-0.5 rounded text-gray-500 hover:text-white disabled:opacity-30"><ArrowUp className="w-3 h-3" /></button>
          <button type="button" onClick={() => move(i, 1)} disabled={i === items.length - 1} aria-label="Move image down" className="p-0.5 rounded text-gray-500 hover:text-white disabled:opacity-30"><ArrowDown className="w-3 h-3" /></button>
          <button type="button" onClick={() => commit(items.filter((_, j) => j !== i))} aria-label="Remove image" className="p-0.5 rounded text-red-400 hover:bg-red-500/20"><Trash2 className="w-3 h-3" /></button>
        </div>
      ))}
      <div className="flex items-center gap-1 pt-1">
        <StyleInput value={draft} onChange={setDraft} placeholder="Paste an image URL" />
        <button type="button" disabled={!draft.trim() || draft.includes(",")} onClick={() => { commit([...items, draft.trim()]); setDraft(""); }}
          className="shrink-0 px-2 py-1 rounded-lg border border-white/10 text-[10px] text-gray-300 hover:text-white disabled:opacity-30">Add</button>
      </div>
      <ChooseButton label="Add from media" onClick={() => onChoose(asset => commit([...items, asset.url]))} />
    </div>
  );
};
