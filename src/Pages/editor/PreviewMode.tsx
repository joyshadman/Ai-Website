import React, { useRef, useEffect } from "react";
import type { Device } from "@/types/editor";
import { withPreviewLinkGuard } from "@/lib/previewLinks";
import { DEVICE_WIDTHS } from "./constants";

/* ===================================================================
   PREVIEW MODE
   =================================================================== */
export const PreviewMode: React.FC<{ html: string; device: Device }> = ({ html, device }) => {
  const iframeRef = useRef<HTMLIFrameElement>(null);
  useEffect(() => {
    if (iframeRef.current) {
      const doc = iframeRef.current.contentDocument || iframeRef.current.contentWindow?.document;
      if (doc) { doc.open(); doc.write(withPreviewLinkGuard(html)); doc.close(); }
    }
  }, [html]);
  return (
    <div className="flex-1 flex items-start justify-center p-4 overflow-auto bg-gray-950">
      <div style={{ width: DEVICE_WIDTHS[device], maxWidth: "100%", transition: "width 0.3s" }}>
        <iframe ref={iframeRef} title="Preview" className="w-full border border-white/10 rounded-lg bg-white" style={{ height: "calc(100vh - 100px)" }} />
      </div>
    </div>
  );
};
