import React, { useEffect, useRef, useState } from "react";
import { Link, useParams } from "react-router-dom";
import { Globe, GlobeLock, Loader2, Pencil, RotateCw, TriangleAlert } from "lucide-react";
import axios from "axios";
import api from "@/configs/axios";
import { SITE_CANVAS, SITE_SANDBOX, siteSrcDoc } from "@/lib/siteFrame";
import { withStartHash } from "@/lib/links";
import { authClient } from "@/lib/auth-client";
import { Button, buttonVariants } from "@/components/ui/button";



type ViewState =
  | { status: "loading" }
  | { status: "ready"; code: string; isDraft: boolean; favicon?: string }
  | { status: "unavailable" }
  | { status: "error" };

const SiteView: React.FC = () => {
  const { projectId } = useParams();
  const { data: session, isPending } = authClient.useSession();
  const [state, setState] = useState<ViewState>({ status: "loading" });
  const [attempt, setAttempt] = useState(0);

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
        // Published sites are public. An unpublished one comes back only for its signed in owner, marked as a
        // draft, in this same request, so the owner's preview never logs a 404 first.
        const { data } = await api.get<{ code: string; favicon?: string; isDraft?: boolean }>(`/api/project/project/${projectId}`);
        if (!cancelled) setState({ status: "ready", code: data.code, isDraft: data.isDraft === true, favicon: data.favicon || "" });
      } catch (err) {
        // 404: not published, or not yours. Anything else is a load failure worth retrying (spec 0028 AC-4).
        const notFound = axios.isAxiosError(err) && err.response?.status === 404;
        if (!cancelled) setState({ status: notFound ? "unavailable" : "error" });
      }
    };

    load();
    return () => { cancelled = true; };
  }, [projectId, isPending, session?.user?.id, attempt]);

  if (state.status === "loading") {
    return (
      <div role="status" className="flex h-dvh flex-col items-center justify-center gap-3 bg-bg text-text-muted">
        <Loader2 aria-hidden="true" className="size-6 animate-spin text-accent-text" />
        <span className="text-small">Loading site</span>
      </div>
    );
  }

  if (state.status === "unavailable" || state.status === "error") {
    const failed = state.status === "error";
    return (
      <div className="flex min-h-dvh flex-col items-center justify-center bg-bg p-6 text-center text-text">
        <span aria-hidden="true" className={failed ? "grid size-16 place-items-center rounded-full bg-warning-subtle text-warning" : "grid size-16 place-items-center rounded-full bg-raised text-text-muted"}>
          {failed ? <TriangleAlert className="size-7" /> : <Globe className="size-7" />}
        </span>
        <h1 className="mt-6 text-h3 font-semibold">{failed ? "Couldn't load this site." : "This site isn't available"}</h1>
        <p className="mt-2 max-w-sm text-body text-text-muted">
          {failed ? "Check your connection and try again." : "It may not be published yet, or the link is wrong."}
        </p>
        {failed ? (
          <Button size="lg" className="mt-8" onClick={() => setAttempt(a => a + 1)}>
            <RotateCw aria-hidden="true" />Try again
          </Button>
        ) : (
          <Link to="/" className={buttonVariants({ size: "lg", className: "mt-8" })}>Go to Apexium</Link>
        )}
      </div>
    );
  }

  return (
    <div className="relative h-dvh w-screen overflow-hidden" style={{ background: SITE_CANVAS }}>
      <iframe
        ref={frameRef}
        srcDoc={siteSrcDoc(withStartHash(state.code, startHash))}
        title="Website"
        className="w-full h-full border-none"
        sandbox={SITE_SANDBOX} // opaque origin: the site can't act as the viewer (spec 0029)
      />
      {state.isDraft && (
        <div className="fixed bottom-4 left-1/2 z-50 flex -translate-x-1/2 items-center gap-3 rounded-lg border border-border bg-raised px-4 py-2 shadow-lg">
          <span className="flex items-center gap-1.5 text-caption font-semibold text-warning">
            <GlobeLock className="w-3.5 h-3.5" /> Draft, only you can see this
          </span>
          <Link
            to={`/project/${projectId}`}
            className={buttonVariants({ variant: "secondary", size: "sm" })}
          >
            <Pencil className="w-3.5 h-3.5" /> Edit
          </Link>
        </div>
      )}
    </div>
  );
};

export default SiteView;
