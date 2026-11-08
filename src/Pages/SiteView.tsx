import React, { useEffect, useRef, useState } from "react";
import { Link, useParams } from "react-router-dom";
import { isAxiosError } from "axios";
import { Globe, GlobeLock, Loader2, Pencil } from "lucide-react";
import api from "@/configs/axios";
import { withPreviewLinkGuard } from "@/lib/previewLinks";
import { withStartHash } from "@/lib/links";
import { authClient } from "@/lib/auth-client";
import Btn from "@/components/Btn";

type ViewState =
  | { status: "loading" }
  | { status: "ready"; code: string; isDraft: boolean; favicon?: string }
  | { status: "unavailable" };

const SiteView: React.FC = () => {
  const { projectId } = useParams();
  const { data: session, isPending } = authClient.useSession();
  const [state, setState] = useState<ViewState>({ status: "loading" });

  // Multipage sites switch pages inside the frame; mirror them to the real address
  // so `#/about` is shareable and back and forward work (spec 0002).
  const frameRef = useRef<HTMLIFrameElement>(null);
  const [startHash] = useState(() => window.location.hash);
  useEffect(() => {
    const onMessage = (e: MessageEvent) => {
      if (e.source !== frameRef.current?.contentWindow) return;
      const data = e.data as { type?: string; hash?: unknown } | null;
      if (data?.type === "apexium-nav" && typeof data.hash === "string" && data.hash !== window.location.hash) {
        window.history.pushState(null, "", data.hash);
      }
    };
    const onPopState = () => {
      frameRef.current?.contentWindow?.postMessage({ type: "apexium-go", hash: window.location.hash || "#/" }, "*");
    };
    window.addEventListener("message", onMessage);
    window.addEventListener("popstate", onPopState);
    return () => {
      window.removeEventListener("message", onMessage);
      window.removeEventListener("popstate", onPopState);
    };
  }, []);

  // The site renders in an iframe, whose icon link never reaches the browser tab, so set it here (spec 0006 AC-3).
  const favicon = state.status === "ready" ? state.favicon ?? "" : "";
  useEffect(() => {
    if (!favicon) return;
    const link = document.createElement("link");
    link.rel = "icon";
    link.href = favicon;
    link.dataset.apexiumSiteIcon = "";
    document.head.appendChild(link);
    return () => link.remove();
  }, [favicon]);

  useEffect(() => {
    if (!projectId || isPending) return;
    let cancelled = false;

    const load = async () => {
      setState({ status: "loading" });
      try {
        // Published sites are public; anyone with the link can view them.
        const { data } = await api.get<{ code: string; favicon?: string }>(`/api/project/project/${projectId}`);
        if (!cancelled) setState({ status: "ready", code: data.code, isDraft: false, favicon: data.favicon || "" });
        return;
      } catch (error) {
        if (!isAxiosError(error) || error.response?.status !== 404) {
          if (!cancelled) setState({ status: "unavailable" });
          return;
        }
      }

      // Not published: only the owner can still preview their draft.
      if (!session?.user) {
        if (!cancelled) setState({ status: "unavailable" });
        return;
      }
      try {
        const { data } = await api.get<{ project: { current_code?: string | null } }>(
          `/api/project/preview/${projectId}`
        );
        const code = data.project.current_code;
        if (!cancelled) setState(code ? { status: "ready", code, isDraft: true } : { status: "unavailable" });
      } catch {
        if (!cancelled) setState({ status: "unavailable" });
      }
    };

    load();
    return () => { cancelled = true; };
  }, [projectId, isPending, session?.user?.id]);

  if (state.status === "loading") {
    return (
      <div className="h-screen bg-[#030303] flex items-center justify-center">
        <div className="w-12 h-12 rounded-2xl bg-purple-500/20 border border-purple-500/30 flex items-center justify-center">
          <Loader2 className="w-6 h-6 text-purple-400 animate-spin" />
        </div>
      </div>
    );
  }

  if (state.status === "unavailable") {
    return (
      <div className="min-h-screen bg-[#030303] text-white flex flex-col items-center justify-center p-6 text-center">
        <div className="w-20 h-20 rounded-full bg-white/5 flex items-center justify-center mb-6">
          <Globe className="w-10 h-10 text-gray-600" />
        </div>
        <h2 className="text-2xl font-bold text-gray-400 mb-2">This site isn't available</h2>
        <p className="text-gray-600 mb-8 max-w-sm">
          It may not be published yet, or the link is wrong.
        </p>
        <Link to="/" className="no-underline">
          <Btn variant="primary" size="lg">Go to Apexium</Btn>
        </Link>
      </div>
    );
  }

  return (
    <div className="h-screen w-screen bg-white overflow-hidden relative">
      <iframe
        ref={frameRef}
        srcDoc={withPreviewLinkGuard(withStartHash(state.code, startHash))}
        title="Website"
        className="w-full h-full border-none"
        sandbox="allow-scripts allow-same-origin allow-forms allow-popups allow-downloads"
      />
      {state.isDraft && (
        <div className="fixed bottom-4 left-1/2 -translate-x-1/2 z-50 flex items-center gap-3 px-4 py-2 rounded-2xl backdrop-blur-xl bg-black/70 border border-white/10 shadow-2xl">
          <span className="flex items-center gap-1.5 text-xs font-semibold text-yellow-400">
            <GlobeLock className="w-3.5 h-3.5" /> Draft, only you can see this
          </span>
          <Link
            to={`/project/${projectId}`}
            className="flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-semibold border border-white/10 text-gray-300 hover:text-white hover:border-white/20 transition-all no-underline"
          >
            <Pencil className="w-3.5 h-3.5" /> Edit
          </Link>
        </div>
      )}
    </div>
  );
};

export default SiteView;
