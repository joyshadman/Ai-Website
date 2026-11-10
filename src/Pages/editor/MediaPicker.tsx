import React, { useState, useRef, useCallback, useEffect } from "react";
import type { MediaAsset } from "@/types/editor";
import api from "@/configs/axios";
import { toast } from "sonner";
import { MEDIA_TYPES, MAX_IMAGE_BYTES, FILE_EXTS, extOf, BAD_FILE_TYPE, MAX_FILE_BYTES, apiErrorText, formatBytes, fileTypeIcon } from "./mediaUtils";
import { AnimatePresence, motion } from "framer-motion";
import { Loader2, Upload, X, AlertTriangle, File as FileIcon, Image, Trash2 } from "lucide-react";

/** `image`: opened from an image field, Images only. `link`: from a File link, Files first and Images beside it (spec 0009 AC-5). */
export type PickerMode = "image" | "link";
type PickerTab = "image" | "file";

export const MediaPicker: React.FC<{
  projectId: string; open: boolean; mode: PickerMode; onClose: () => void;
  onPick: (asset: MediaAsset) => void; usesOf: (url: string) => number;
}> = ({ projectId, open, mode, onClose, onPick, usesOf }) => {
  const [tab, setTab] = useState<PickerTab>("image");
  const [assets, setAssets] = useState<MediaAsset[]>([]);
  const [nextCursor, setNextCursor] = useState<string | null>(null);
  const [usage, setUsage] = useState({ used: 0, limit: 200 * 1024 * 1024 });
  const [status, setStatus] = useState<"loading" | "ready" | "error">("loading");
  const [loadingMore, setLoadingMore] = useState(false);
  const [uploadPct, setUploadPct] = useState<number | null>(null);
  const [message, setMessage] = useState<string | null>(null);
  const [dragOver, setDragOver] = useState(false);
  const [confirm, setConfirm] = useState<{ id: string; uses: number } | null>(null);
  const fileRef = useRef<HTMLInputElement>(null);
  const latestLoad = useRef(0);
  const uploading = uploadPct !== null;

  // Each tab asks for its own kind; the server defaults to images when `kind` is left out.
  const load = useCallback(async (cursor: string | null) => {
    const request = ++latestLoad.current;
    const { data } = await api.get<{ assets: MediaAsset[]; nextCursor: string | null; usedBytes: number; limitBytes: number }>(
      `/api/project/${projectId}/assets`, { params: cursor ? { kind: tab, cursor } : { kind: tab } });
    if (request !== latestLoad.current) return; // a newer load (another tab) owns the list now
    setAssets(prev => cursor ? [...prev, ...data.assets] : data.assets);
    setNextCursor(data.nextCursor);
    setUsage({ used: data.usedBytes, limit: data.limitBytes });
  }, [projectId, tab]);

  useEffect(() => { if (open) setTab(mode === "link" ? "file" : "image"); }, [open, mode]);

  useEffect(() => {
    if (!open) return;
    setStatus("loading"); setConfirm(null);
    load(null).then(() => setStatus("ready")).catch(() => setStatus("error"));
  }, [open, load]);
  useEffect(() => { if (open) setMessage(null); }, [open]);

  const loadMore = () => {
    if (!nextCursor || loadingMore) return;
    setLoadingMore(true);
    load(nextCursor).catch(() => toast.error("Couldn't load more")).finally(() => setLoadingMore(false));
  };

  // The browser checks size and type first; the server checks again from the bytes (spec 0006 AC-4, spec 0009 AC-4).
  const upload = async (file: File | undefined) => {
    if (!file || uploading) return;
    setMessage(null);
    const isImage = MEDIA_TYPES.includes(file.type);
    if (file.size === 0) { setMessage("That file is empty."); return; }
    if (mode === "image" || isImage) {
      if (!isImage) { setMessage("Use a JPEG, PNG, WebP, or GIF image."); return; }
      if (file.size > MAX_IMAGE_BYTES) { setMessage("Images can be up to 5 MB."); return; }
    } else {
      if (!FILE_EXTS.includes(extOf(file.name))) { setMessage(BAD_FILE_TYPE); return; }
      if (file.size > MAX_FILE_BYTES) { setMessage("Files can be up to 20 MB."); return; }
    }
    const form = new FormData();
    form.append("accept", mode === "link" ? "any" : "image");
    form.append("file", file);
    setUploadPct(0);
    try {
      const { data } = await api.post<{ asset: MediaAsset }>(`/api/project/${projectId}/assets`, form, {
        onUploadProgress: e => setUploadPct(e.total ? Math.round((e.loaded / e.total) * 100) : null),
      });
      setUsage(u => ({ ...u, used: u.used + data.asset.size }));
      // A new upload shows in the tab matching its kind; switching tabs reloads it first in the list.
      if (data.asset.kind === tab) { setAssets(prev => [data.asset, ...prev]); setStatus("ready"); }
      else setTab(data.asset.kind);
    } catch (err) {
      setMessage(apiErrorText(err, "Upload failed. Try again."));
    } finally {
      setUploadPct(null);
      if (fileRef.current) fileRef.current.value = "";
    }
  };

  const saveAlt = async (asset: MediaAsset, alt: string) => {
    if (alt.trim() === asset.alt) return;
    try {
      const { data } = await api.patch<{ asset: MediaAsset }>(`/api/project/${projectId}/assets/${asset.id}`, { alt });
      setAssets(prev => prev.map(a => a.id === asset.id ? data.asset : a));
    } catch (err) { toast.error(apiErrorText(err, "Couldn't save the alt text")); }
  };

  const remove = async (asset: MediaAsset) => {
    setConfirm(null);
    try {
      await api.delete(`/api/project/${projectId}/assets/${asset.id}`);
      setAssets(prev => prev.filter(a => a.id !== asset.id));
      setUsage(u => ({ ...u, used: Math.max(0, u.used - asset.size) }));
    } catch (err) { toast.error(apiErrorText(err, "Couldn't delete the upload. Try again.")); }
  };
  const askRemove = (asset: MediaAsset) => {
    const uses = usesOf(asset.url);
    if (uses > 0) setConfirm({ id: asset.id, uses }); else remove(asset);
  };

  return (
    <AnimatePresence>
      {open && (
        <motion.div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 backdrop-blur-sm"
          initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} onClick={onClose}>
          <motion.div role="dialog" aria-modal="true" aria-labelledby="media-picker-title"
            className="w-full max-w-2xl max-h-[80vh] flex flex-col backdrop-blur-xl bg-[#0a0a12]/95 border border-white/10 rounded-3xl shadow-2xl shadow-black/60 overflow-hidden"
            initial={{ opacity: 0, scale: 0.96, y: 12 }} animate={{ opacity: 1, scale: 1, y: 0 }} exit={{ opacity: 0, scale: 0.96, y: 12 }}
            transition={{ type: "spring", stiffness: 340, damping: 28 }}
            onClick={e => e.stopPropagation()}
            onKeyDown={e => { if (e.key === "Escape") { e.stopPropagation(); onClose(); } }}
            onDragOver={e => { if (e.dataTransfer.types.includes("Files")) { e.preventDefault(); setDragOver(true); } }}
            onDragLeave={e => { if (!e.currentTarget.contains(e.relatedTarget as Node | null)) setDragOver(false); }}
            onDrop={e => { e.preventDefault(); setDragOver(false); upload(e.dataTransfer.files[0]); }}>
            <div className="flex items-center justify-between px-5 py-4 border-b border-white/5">
              <div>
                <h2 id="media-picker-title" className="text-sm font-semibold text-white">Project media</h2>
                <p className="text-[10px] text-gray-500">{formatBytes(usage.used)} of {formatBytes(usage.limit)} used · {mode === "link"
                  ? "PDF, Office, OpenDocument, TXT, CSV, or ZIP up to 20 MB · images up to 5 MB"
                  : "JPEG, PNG, WebP, or GIF up to 5 MB"}</p>
              </div>
              <div className="flex items-center gap-2">
                <input ref={fileRef} type="file" className="hidden" onChange={e => upload(e.target.files?.[0])}
                  accept={mode === "link" ? [...FILE_EXTS.map(x => `.${x}`), ...MEDIA_TYPES].join(",") : MEDIA_TYPES.join(",")} />
                <button type="button" autoFocus onClick={() => fileRef.current?.click()} disabled={uploading}
                  className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-purple-600 hover:bg-purple-500 disabled:opacity-50 text-white text-xs font-semibold transition-colors">
                  {uploading ? <Loader2 className="w-3 h-3 animate-spin" /> : <Upload className="w-3 h-3" />}
                  {uploading ? `Uploading ${uploadPct ?? 0}%` : "Upload"}
                </button>
                <button type="button" onClick={onClose} aria-label="Close" className="p-1.5 rounded-lg text-gray-500 hover:text-white hover:bg-white/10 transition-colors"><X className="w-4 h-4" /></button>
              </div>
            </div>
            {message && (
              <p role="alert" className="mx-5 mt-3 flex items-center gap-1.5 px-3 py-2 rounded-lg bg-red-500/10 border border-red-500/20 text-[11px] text-red-300">
                <AlertTriangle className="w-3 h-3 shrink-0" />{message}
              </p>
            )}
            {mode === "link" && (
              <div role="tablist" aria-label="Media type" className="flex gap-1 px-5 pt-3">
                {([["file", "Files"], ["image", "Images"]] as const).map(([value, label]) => (
                  <button key={value} type="button" role="tab" aria-selected={tab === value} onClick={() => setTab(value)}
                    className={`px-3 py-1 rounded-lg text-[11px] font-medium transition-colors ${tab === value ? "bg-purple-500/20 text-purple-200 border border-purple-500/30" : "text-gray-400 hover:text-white border border-transparent"}`}>
                    {label}
                  </button>
                ))}
              </div>
            )}
            <div className={`relative flex-1 overflow-y-auto p-5 ${dragOver ? "ring-2 ring-inset ring-purple-500/60 bg-purple-500/5" : ""}`} style={{ scrollbarWidth: "thin" }}
              onScroll={e => { const el = e.currentTarget; if (el.scrollHeight - el.scrollTop - el.clientHeight < 120) loadMore(); }}>
              {status === "loading" ? (
                <div className="grid grid-cols-3 gap-3">
                  {Array.from({ length: 6 }).map((_, i) => <div key={i} className="aspect-square rounded-xl bg-white/5 animate-pulse" />)}
                </div>
              ) : status === "error" ? (
                <div className="flex flex-col items-center justify-center text-center py-12 gap-2">
                  <AlertTriangle className="w-6 h-6 text-red-400" />
                  <p className="text-xs text-gray-300">Couldn't load this project's media.</p>
                  <button type="button" onClick={() => { setStatus("loading"); load(null).then(() => setStatus("ready")).catch(() => setStatus("error")); }}
                    className="text-[11px] text-purple-300 hover:text-purple-200">Try again</button>
                </div>
              ) : assets.length === 0 ? (
                <div className="flex flex-col items-center justify-center text-center py-12 border-2 border-dashed border-white/10 rounded-2xl">
                  <div className="w-12 h-12 rounded-2xl bg-purple-500/10 border border-purple-500/20 flex items-center justify-center text-purple-400 mb-3">
                    {tab === "file" ? <FileIcon className="w-5 h-5" /> : <Image className="w-5 h-5" />}
                  </div>
                  <h3 className="text-sm font-semibold text-gray-300 mb-1">{tab === "file" ? "No files yet" : "No images yet"}</h3>
                  <p className="text-xs text-gray-600 max-w-xs mb-4">{tab === "file"
                    ? "Upload a PDF, document, or ZIP to offer it as a download."
                    : "Upload your logo or photos, or drop an image anywhere in this window."}</p>
                  <button type="button" onClick={() => fileRef.current?.click()} className="px-3 py-1.5 rounded-lg bg-white/5 border border-white/10 text-xs text-gray-300 hover:text-white hover:border-purple-500/30 transition-colors">{tab === "file" ? "Upload a file" : "Upload an image"}</button>
                </div>
              ) : tab === "file" ? (
                <ul className="space-y-1.5">
                  {assets.map(asset => {
                    const Icon = fileTypeIcon(asset.mimeType);
                    return (
                      <li key={asset.id} className="rounded-xl border border-white/10 bg-white/[0.03]">
                        <div className="flex items-center gap-2 p-2">
                          <button type="button" onClick={() => onPick(asset)} title={`Use ${asset.fileName}`}
                            className="flex-1 min-w-0 flex items-center gap-2.5 text-left rounded-lg focus:outline-none focus:ring-2 focus:ring-purple-500">
                            <span className="w-8 h-8 shrink-0 rounded-lg bg-purple-500/10 border border-purple-500/20 flex items-center justify-center text-purple-300"><Icon className="w-4 h-4" /></span>
                            <span className="min-w-0">
                              <span className="block truncate text-[11px] text-gray-200">{asset.fileName}</span>
                              <span className="block text-[9px] text-gray-600">{formatBytes(asset.size)} · {new Date(asset.createdAt).toLocaleDateString()}</span>
                            </span>
                          </button>
                          <button type="button" onClick={() => askRemove(asset)} aria-label={`Delete ${asset.fileName}`}
                            className="p-1 rounded text-gray-500 hover:text-red-400 hover:bg-red-500/10"><Trash2 className="w-3 h-3" /></button>
                        </div>
                        {confirm?.id === asset.id && (
                          <div className="flex items-center gap-2 px-2 pb-2">
                            <p className="flex-1 text-[10px] text-amber-300">Used in {confirm.uses} place{confirm.uses === 1 ? "" : "s"}. Delete anyway?</p>
                            <button type="button" onClick={() => remove(asset)} className="px-2 py-0.5 rounded bg-red-500/20 text-[10px] text-red-300 hover:bg-red-500/30">Delete</button>
                            <button type="button" onClick={() => setConfirm(null)} className="px-2 py-0.5 rounded bg-white/5 text-[10px] text-gray-400 hover:text-white">Cancel</button>
                          </div>
                        )}
                      </li>
                    );
                  })}
                </ul>
              ) : (
                <div className="grid grid-cols-3 gap-3">
                  {assets.map(asset => (
                    <div key={asset.id} className="group rounded-xl border border-white/10 bg-white/[0.03] overflow-hidden">
                      <button type="button" onClick={() => onPick(asset)} title={`Use ${asset.fileName}`}
                        className="block w-full aspect-square bg-black/40 focus:outline-none focus:ring-2 focus:ring-purple-500">
                        <img src={asset.url} alt={asset.alt} className="w-full h-full object-cover" loading="lazy" />
                      </button>
                      <div className="p-2 space-y-1">
                        <div className="flex items-center gap-1">
                          <span className="flex-1 min-w-0 truncate text-[10px] text-gray-300" title={asset.fileName}>{asset.fileName}</span>
                          <button type="button" onClick={() => askRemove(asset)} aria-label={`Delete ${asset.fileName}`}
                            className="p-0.5 rounded text-gray-500 hover:text-red-400 hover:bg-red-500/10"><Trash2 className="w-3 h-3" /></button>
                        </div>
                        <p className="text-[9px] text-gray-600">{asset.width && asset.height ? `${asset.width}×${asset.height} · ` : ""}{formatBytes(asset.size)}</p>
                        <input defaultValue={asset.alt} placeholder="Default alt text" maxLength={300} aria-label={`Alt text for ${asset.fileName}`}
                          onBlur={e => saveAlt(asset, e.target.value)} onKeyDown={e => { if (e.key === "Enter") (e.target as HTMLInputElement).blur(); }}
                          className="w-full bg-white/5 border border-white/10 rounded px-1.5 py-0.5 text-[10px] text-white placeholder-gray-600 focus:outline-none focus:border-purple-500/40" />
                        {confirm?.id === asset.id && (
                          <div className="space-y-1 pt-1">
                            <p className="text-[10px] text-amber-300">Used in {confirm.uses} place{confirm.uses === 1 ? "" : "s"}. Delete anyway?</p>
                            <div className="flex gap-1">
                              <button type="button" onClick={() => remove(asset)} className="flex-1 py-0.5 rounded bg-red-500/20 text-[10px] text-red-300 hover:bg-red-500/30">Delete</button>
                              <button type="button" onClick={() => setConfirm(null)} className="flex-1 py-0.5 rounded bg-white/5 text-[10px] text-gray-400 hover:text-white">Cancel</button>
                            </div>
                          </div>
                        )}
                      </div>
                    </div>
                  ))}
                </div>
              )}
              {loadingMore ? <div className="flex justify-center pt-4"><Loader2 className="w-4 h-4 animate-spin text-purple-400" /></div>
                : nextCursor && status === "ready" && (
                  <div className="flex justify-center pt-4"><button type="button" onClick={loadMore} className="text-[11px] text-purple-300 hover:text-purple-200">Load more</button></div>
                )}
            </div>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
};
