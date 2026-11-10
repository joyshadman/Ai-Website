import React from "react";
import { FileArchive, FileSpreadsheet, Presentation, FileText, File as FileIcon } from "lucide-react";
import { isAxiosError } from "axios";
import type { Page, SiteStyles, ElementLink, Device } from "@/types/editor";
import { walkComponents } from "@/lib/links";

/* ===================================================================
   PAGES PANEL
   =================================================================== */
/* ===================================================================
   MEDIA PICKER (spec 0006): upload or pick from this project's library
   =================================================================== */
export const MEDIA_TYPES = ["image/jpeg", "image/png", "image/webp", "image/gif"];
export const MAX_IMAGE_BYTES = 5 * 1024 * 1024;
/* Files (spec 0009): the browser checks the extension and size; the server decides from the bytes. */
export const FILE_EXTS = ["pdf", "docx", "xlsx", "pptx", "odt", "ods", "odp", "txt", "csv", "zip"];
export const MAX_FILE_BYTES = 20 * 1024 * 1024;
export const BAD_FILE_TYPE = "Use a PDF, Word, Excel, PowerPoint, OpenDocument, TXT, CSV, or ZIP file.";
export const extOf = (name: string) => { const i = name.lastIndexOf("."); return i > 0 ? name.slice(i + 1).toLowerCase() : ""; };

/** Icon by type, compared on the part before `;` (spec 0009 AC-6). */
export function fileTypeIcon(mimeType: string): React.ElementType {
  const t = mimeType.split(";")[0].trim();
  if (t === "application/zip") return FileArchive;
  if (t === "text/csv" || t.endsWith(".sheet") || t.endsWith(".spreadsheet")) return FileSpreadsheet;
  if (t.endsWith(".presentation")) return Presentation;
  if (t === "application/pdf" || t === "text/plain" || t.endsWith(".document") || t.endsWith(".text")) return FileText;
  return FileIcon;
}

export const formatBytes = (n: number) => n >= 1024 * 1024 ? `${(n / (1024 * 1024)).toFixed(1)} MB` : `${Math.max(1, Math.round(n / 1024))} KB`;


export const apiErrorText = (err: unknown, fallback: string): string => {
  const data = isAxiosError(err) ? err.response?.data : undefined;
  return data && typeof data === "object" && typeof (data as { error?: unknown }).error === "string" ? (data as { error: string }).error : fallback;
};

/** "Used in N places" (spec 0006 AC-6, spec 0009 AC-7): sources, background layers, gallery lists, File links, the body background, and the favicon. */
export function countMediaUses(pages: Page[], site: SiteStyles, url: string): number {
  let n = 0;
  const inBackground = (value: unknown) => typeof value === "string" && value.includes(url);
  const fileLink = (link: ElementLink | undefined) => link?.kind === "file" && link.url === url;
  for (const page of pages) {
    walkComponents(page.components || [], c => {
      if (c.props?.src === url) n++;
      // File links on the element, its CTA, and navbar items (spec 0009 AC-7).
      if (fileLink(c.link)) n++;
      if (fileLink(c.ctaLink)) n++;
      for (const item of c.navItems ?? []) if (fileLink(item.link)) n++;
      for (const d of ["desktop", "tablet", "mobile"] as Device[]) if (inBackground(c.styles?.[d]?.backgroundImage)) n++;
      if ((c.type === "gallery" || c.type === "carousel") && typeof c.props?.images === "string") {
        n += c.props.images.split(",").filter((s: string) => s.trim() === url).length;
      }
    });
  }
  if (inBackground(site.body?.backgroundImage)) n++;
  if (site.favicon === url) n++;
  return n;
}
