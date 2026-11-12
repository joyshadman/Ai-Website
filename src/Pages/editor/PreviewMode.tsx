import React from "react";
import type { Device } from "@/types/editor";
import { DEVICE_WIDTHS } from "./constants";
import { SITE_CANVAS, SITE_SANDBOX, siteSrcDoc } from "@/lib/siteFrame";

/* ===================================================================
   PREVIEW MODE: the site runs its scripts in an opaque origin frame (spec 0029).
   =================================================================== */
export const PreviewMode: React.FC<{ html: string; device: Device }> = ({ html, device }) => (
  <div className="flex-1 flex items-start justify-center p-4 overflow-auto bg-bg">
    <div style={{ width: DEVICE_WIDTHS[device], maxWidth: "100%", transition: "width 0.3s" }}>
      <iframe title="Preview" srcDoc={siteSrcDoc(html)} sandbox={SITE_SANDBOX}
        className="w-full border border-border rounded-lg" style={{ height: "calc(100vh - 100px)", background: SITE_CANVAS }} />
    </div>
  </div>
);
