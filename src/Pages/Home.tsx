import { useCallback, useEffect, useRef, useState, type CSSProperties } from "react";
import { useNavigate } from "react-router-dom";
import { toast } from "sonner";
import { authClient } from "@/lib/auth-client";
import api from "@/configs/axios";
import { getApiErrorMessage } from "@/lib/api-error";
import { heroCopy } from "./landing/copy";
import { PromptBox, type PromptBoxHandle } from "./landing/PromptBox";
import { ProductShot } from "./landing/ProductShot";
import { ClosingCta, Examples, Faq, Features, HowItWorks } from "./landing/sections";
import { usePublicConfig } from "./landing/usePublicConfig";
import { clearPendingPrompt, savePendingPrompt, takePendingPrompt } from "./landing/pendingPrompt";

/**
 * index.html paints the headline and subline before the app loads (spec 0021 AC-11) and plays their
 * entrance there. On that first render React's copies skip the entrance, so the swap doesn't flicker.
 * Later visits to "/" (client navigation) animate as usual.
 */
let prerendered = document.documentElement.dataset.prerendered === "1";

/** Delay for the staggered hero entrance (spec 0021 AC-1): 80 ms apart, CSS only. */
const rise = (i: number) => ({ "--ax-delay": `${i * 80}ms` }) as CSSProperties;

/** The landing page (spec 0021). */
export default function Home() {
  const navigate = useNavigate();
  const { data: session, isPending } = authClient.useSession();
  const config = usePublicConfig();
  const [prompt, setPrompt] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const boxRef = useRef<PromptBoxHandle>(null);
  const heroFormRef = useRef<HTMLDivElement>(null);
  const signedIn = Boolean(session?.user);
  const [skipIntro] = useState(prerendered);
  useEffect(() => {
    prerendered = false;
    delete document.documentElement.dataset.prerendered;
  }, []);
  const intro = skipIntro ? "" : "ax-rise ";

  // A failed Google sign in returns here with ?error=<code> (AC-12, unchanged from before).
  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const code = params.get("error");
    if (!code) return;
    toast.error(
      code === "state_mismatch"
        ? "Sign-in session expired. Please try Google sign-in again."
        : `Sign-in failed (${code}). Please try again.`
    );
    window.history.replaceState({}, "", window.location.pathname);
  }, []);

  // AC-2, AC-4: the create is never cancelled on unmount; its response drives the navigation.
  const create = useCallback(
    async (text: string) => {
      setBusy(true);
      setError("");
      try {
        const { data } = await api.post<{ projectId: string }>(
          "/api/user/project",
          { initial_prompt: text },
          { timeout: 30_000 }
        );
        if (!data?.projectId) throw new Error("Project was created but no project id was returned.");
        navigate(`/project/${data.projectId}`);
      } catch (err) {
        setError(getApiErrorMessage(err, heroCopy.createFallback));
        setBusy(false);
      }
    },
    [navigate]
  );

  // AC-3: after sign in, act on the pending prompt once the session has loaded. takePendingPrompt
  // removes it before anything is sent, so StrictMode's second run and reloads find nothing.
  useEffect(() => {
    if (isPending) return;
    const pending = takePendingPrompt();
    if (!pending) return;
    if (!session?.user) {
      setPrompt(pending.prompt); // sign in failed or was refused: give the prompt back, never fire later
      return;
    }
    if (!pending.fresh) return;
    setPrompt(pending.prompt);
    void create(pending.prompt.trim());
  }, [isPending, session?.user, create]);

  const onSubmit = () => {
    const text = prompt.trim();
    if (!text || busy || isPending) return;
    if (!session?.user) {
      if (savePendingPrompt(text)) navigate("/auth/signin?redirectTo=/");
      else toast(heroCopy.storageFallback); // storage blocked: stay, keep the prompt
      return;
    }
    clearPendingPrompt();
    void create(text);
  };

  const startFromCta = () => {
    const reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    heroFormRef.current?.scrollIntoView({ behavior: reduce ? "auto" : "smooth", block: "center" });
    boxRef.current?.focus();
  };

  return (
    <div className="overflow-x-clip bg-bg text-text">
      <section aria-labelledby="hero-title" className="px-6 pb-20 pt-[calc(var(--header-height)+64px)]">
        <div className="mx-auto flex max-w-6xl flex-col items-center text-center">
          <h1
            id="hero-title"
            className={`${intro}${skipIntro ? "" : "ax-rise-lcp "}max-w-4xl text-display font-semibold text-text md:text-display-lg`}
            style={rise(0)}
          >
            {heroCopy.title}
          </h1>
          <p className={`${intro}mt-6 max-w-2xl text-body text-text-muted md:text-h4 md:font-normal`} style={rise(1)}>
            {heroCopy.subline}
          </p>
          <div ref={heroFormRef} className="ax-rise mt-10 w-full max-w-3xl" style={rise(2)}>
            <PromptBox
              ref={boxRef}
              value={prompt}
              onChange={v => {
                setPrompt(v);
                if (error) setError("");
              }}
              onSubmit={onSubmit}
              busy={busy}
              error={error}
              config={config}
              signedIn={signedIn && !isPending}
            />
          </div>
          <div className="ax-rise mt-16 w-full" style={rise(3)}>
            <ProductShot
              name="hero"
              alt="The Apexium builder, with the AI chat beside a generated site"
              width={1600}
              height={1000}
              sizes="(min-width: 1152px) 1104px, calc(100vw - 48px)"
              priority
            />
          </div>
        </div>
      </section>

      <HowItWorks />
      <Examples />
      <Features config={config} />
      <Faq config={config} />
      <ClosingCta onStart={startFromCta} />
    </div>
  );
}
