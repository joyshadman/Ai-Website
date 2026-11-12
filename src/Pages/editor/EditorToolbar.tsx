import React from "react";
import type { Device } from "@/types/editor";
import { ArrowLeft, Undo2, Redo2, Loader2, Save, EyeOff, Eye, RotateCw, Layers, SlidersHorizontal, Globe, GlobeLock } from "lucide-react";
import { Button, buttonVariants } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import { DEVICE_ICONS } from "./constants";

const DEVICE_LABELS: Record<Device, string> = { desktop: "Desktop", tablet: "Tablet", mobile: "Phone" };

const iconButton = cn(buttonVariants({ variant: "ghost", size: "icon" }), "size-8");

/* ===================================================================
   TOOLBAR (spec 0025): save status and Publish read at a glance.
   =================================================================== */
export const EditorToolbar: React.FC<{
  device: Device; onDeviceChange: (d: Device) => void;
  onUndo: () => void; onRedo: () => void; canUndo: boolean; canRedo: boolean;
  onSave: () => void; saving: boolean; saved: boolean; saveFailed: boolean; preview: boolean;
  onPreviewToggle: () => void;
  projectName: string; onBack: () => void;
  /** Below 768px the side panels open as drawers from these buttons. */
  drawer: "left" | "right" | null; onDrawerToggle: (side: "left" | "right") => void;
  isPublished: boolean; publishing: boolean; onPublish: () => void;
}> = ({ device, onDeviceChange, onUndo, onRedo, canUndo, canRedo, onSave, saving, saved, saveFailed, preview, onPreviewToggle, projectName, onBack, drawer, onDrawerToggle, isPublished, publishing, onPublish }) => {
  const status = saving ? "Saving" : saveFailed ? "Save failed" : saved ? "All changes saved" : "Unsaved changes";
  return (
    <header className="z-30 flex h-12 shrink-0 items-center justify-between gap-1 border-b border-border bg-surface px-2 md:px-4">
      <div className="flex min-w-0 items-center gap-1 md:gap-2">
        <button type="button" onClick={onBack} aria-label="Back to the AI chat" title="Back to the AI chat" className={iconButton}>
          <ArrowLeft />
        </button>
        <h1 className="hidden max-w-[160px] truncate text-small font-semibold text-text sm:block">{projectName || "Untitled"}</h1>
        {!preview && (["left", "right"] as const).map(side => (
          <button key={side} type="button" onClick={() => onDrawerToggle(side)} aria-expanded={drawer === side}
            aria-controls={side === "left" ? "editor-left-panel" : "editor-right-panel"}
            aria-label={side === "left" ? "Pages and layers" : "Styles"} title={side === "left" ? "Pages and layers" : "Styles"}
            className={cn(iconButton, "md:hidden", drawer === side && "bg-accent-subtle text-accent-text")}>
            {side === "left" ? <Layers /> : <SlidersHorizontal />}
          </button>
        ))}
      </div>

      <div className="flex shrink-0 items-center gap-1 md:gap-1.5">
        {/* Hidden on phones: the canvas is already phone sized there. */}
        <div role="group" aria-label="Canvas size" className="hidden items-center gap-0.5 rounded-md border border-border bg-bg p-0.5 sm:flex">
          {(["desktop", "tablet", "mobile"] as Device[]).map(d => (
            <button key={d} type="button" onClick={() => onDeviceChange(d)} aria-pressed={device === d} aria-label={DEVICE_LABELS[d]} title={DEVICE_LABELS[d]}
              className="grid size-7 place-items-center rounded-sm text-text-muted transition-colors duration-fast ease-standard hover:text-text focus-visible:focus-ring aria-pressed:bg-accent-subtle aria-pressed:text-accent-text">
              {DEVICE_ICONS[d]}
            </button>
          ))}
        </div>
        <span aria-hidden="true" className="mx-1 hidden h-5 w-px bg-border md:block" />
        <button type="button" onClick={onUndo} disabled={!canUndo} title="Undo (Ctrl+Z)" aria-label="Undo" className={iconButton}><Undo2 /></button>
        <button type="button" onClick={onRedo} disabled={!canRedo} title="Redo (Ctrl+Shift+Z)" aria-label="Redo" className={iconButton}><Redo2 /></button>
        <span aria-hidden="true" className="mx-1 hidden h-5 w-px bg-border md:block" />

        {/* Save status pill (AC-1): the dot stays on phones, the words from 640px. */}
        <span role="status" aria-live="polite" aria-label={status} title={status}
          className="flex items-center gap-1.5 rounded-full border border-border bg-bg px-2 py-1 text-caption text-text-muted">
          {saving ? (
            <Loader2 aria-hidden="true" className="size-3 animate-spin" />
          ) : (
            <span aria-hidden="true" className={cn("size-2 rounded-full", saveFailed ? "bg-danger" : saved ? "bg-success" : "bg-warning")} />
          )}
          <span aria-hidden="true" className={cn("hidden sm:inline", saveFailed && "text-danger")}>{status}</span>
        </span>

        <Button variant={saveFailed ? "destructive" : "secondary"} size="sm" onClick={onSave} disabled={saving} className="h-8"
          aria-label={saving ? "Saving" : saveFailed ? "Retry save" : "Save"}>
          {saving ? <Loader2 className="animate-spin" /> : saveFailed ? <RotateCw /> : <Save />}
          <span className="hidden lg:inline">{saving ? "Saving" : saveFailed ? "Retry" : "Save"}</span>
        </Button>
        <button type="button" onClick={onPreviewToggle} title="Preview" aria-label="Preview" aria-pressed={preview}
          className={cn(iconButton, preview && "bg-accent-subtle text-accent-text")}>
          {preview ? <EyeOff /> : <Eye />}
        </button>
        <Button size="sm" variant={isPublished ? "secondary" : "primary"} onClick={onPublish} loading={publishing} className="h-8"
          title={isPublished ? "Your site is live. Select to unpublish." : "Save and publish your site"}
          aria-label={isPublished ? "Live. Select to unpublish" : "Publish"}>
          {isPublished ? <Globe className="text-success" /> : <GlobeLock />}
          <span className="hidden sm:inline">{isPublished ? "Live" : "Publish"}</span>
        </Button>
      </div>
    </header>
  );
};
