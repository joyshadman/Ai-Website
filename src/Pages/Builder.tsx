import React, { useEffect, useState, useRef, useCallback } from "react";
import {
  Send, Monitor, Tablet, Smartphone, Code2, Eye,
  RotateCcw, Save, Globe, GlobeLock, Loader2,
  Sparkles, Check, Copy, Download, RefreshCw, ArrowLeft,
  Zap, AlertTriangle, Square, MoreHorizontal, PencilRuler, MessageSquare,
} from "lucide-react";
import { Link, useParams, useNavigate } from "react-router-dom";
import { Button, buttonVariants } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogTitle } from "@/components/ui/dialog";
import { Menu, MenuContent, MenuItem, MenuSeparator, MenuTrigger } from "@/components/ui/menu";
import { Tabs, TabsList, TabsPanel, TabsTab } from "@/components/ui/tabs";
import { Skeleton } from "@/components/ui/skeleton";
import { CreditsChip } from "@/components/shell/CreditsChip";
import { cn } from "@/lib/utils";
import { authClient } from "@/lib/auth-client";
import api from "@/configs/axios.ts";
import { SITE_CANVAS, SITE_SANDBOX, STREAM_RECEIVER_SRCDOC, siteSrcDoc } from "@/lib/siteFrame";
import { toast } from "sonner";
import { setPublished } from "@/lib/publish";
import RefillCountdown, { type RefillInfo } from "@/components/RefillCountdown";
import { useHeaderHeight } from "@/lib/layout";

// ─── Types ─────────────────────────────────────────────────────────────────────

interface Message {
  id: string;
  role: "user" | "assistant";
  content: string;
  timestamp: string;
}

interface Version {
  id: string;
  code: string;
  description: string;
  timestamp: string;
}

interface Project {
  id: string;
  name: string;
  initial_prompt: string;
  current_code: string | null;
  current_version_index: string | null;
  isPublished: boolean;
  conversation: Message[];
  versions: Version[];
  userId: string;
}

type Device = "desktop" | "tablet" | "phone";
type Tab    = "chat" | "versions";

type RunStatus  = "running" | "idle";
type RunPhase   = "thinking" | "writing" | "switching" | "applying";
type RunOutcome = "done" | "failed" | "stopped" | "none";

/** `GET /api/project/progress/:projectId` (spec 0001) */
interface Progress {
  status: RunStatus;
  runId: string | null;
  phase?: RunPhase;
  html: string;
  offset: number;
  outcome?: RunOutcome;
}

// ─── Constants ─────────────────────────────────────────────────────────────────

const PROGRESS_INTERVAL     = 1000;
const PROGRESS_BACKOFF      = 5000;
const BACKOFF_AFTER_ERRORS  = 5;
const EDIT_COST             = 5;

const DEVICE_WIDTH: Record<Device, string> = {
  desktop: "100%",
  tablet:  "768px",
  phone:   "390px",
};

// ─── Helpers ───────────────────────────────────────────────────────────────────

const NOT_ENOUGH_CREDITS = "Not enough credits. Your credits refill at midnight UTC.";

const apiError = (error: any): string =>
  error?.response?.data?.error   ||
  error?.response?.data?.message ||
  error?.message                 ||
  "Unknown error";

/**
 * The part of partial HTML that is safe to write into the streaming frame: cut
 * at the last complete `>`, with inline scripts stripped (they run once, in the
 * final page). External scripts (the Tailwind CDN of legacy projects) are kept so it is styled.
 */
function streamableHtml(html: string): string {
  let safe = html.slice(0, html.lastIndexOf(">") + 1);
  safe = safe.replace(/<script\b([^>]*)>[\s\S]*?<\/script\s*>/gi,
    (tag, attrs: string) => (/\bsrc\s*=/i.test(attrs) ? tag : ""));
  const open = safe.toLowerCase().lastIndexOf("<script");
  if (open !== -1 && !/<\/script/i.test(safe.slice(open))) {
    const tagEnd = safe.indexOf(">", open);
    const tag = tagEnd === -1 ? safe.slice(open) : safe.slice(open, tagEnd);
    if (!/\bsrc\s*=/i.test(tag)) safe = safe.slice(0, open);
  }
  return safe;
}

/** The streamed HTML is inside an unclosed `<style>`, so the frame shows nothing yet (spec 0003 AC-3). */
function insideStyle(html: string): boolean {
  const lower = html.toLowerCase();
  return lower.lastIndexOf("<style") > lower.lastIndexOf("</style");
}

const runLabel = (phase: RunPhase, stopping: boolean, hasCode: boolean, styling: boolean): string =>
  stopping ? "Stopping…"
  : phase === "switching" ? "Trying another AI model…"
  : phase === "applying" ? "Applying your change…"
  : styling ? "Styling your site…"
  : phase === "writing" ? "Building live…"
  : hasCode ? "Planning your changes…"
  : "Planning your site…";

// ─── Hooks ─────────────────────────────────────────────────────────────────────

function useScrollToBottom<T extends HTMLElement>(ref: React.RefObject<T | null>, deps: any[]) {
  useEffect(() => {
    if (ref.current) ref.current.scrollTop = ref.current.scrollHeight;
  }, deps); // eslint-disable-line react-hooks/exhaustive-deps
}

// ─── Presentational components (spec 0024) ────────────────────────────────────

const TypingDots: React.FC = () => (
  <div className="flex items-center gap-1 px-4 py-3" role="status" aria-label="Apexium is replying">
    {[0, 1, 2].map((i) => (
      <span key={i} className="size-1.5 animate-pulse rounded-full bg-accent-text motion-reduce:animate-none"
        style={{ animationDelay: `${i * 200}ms` }} />
    ))}
  </div>
);

const AssistantMark: React.FC = () => (
  <span aria-hidden="true" className="mr-2 mt-1 grid size-7 shrink-0 place-items-center rounded-full bg-accent-subtle text-accent-text">
    <Sparkles className="size-3.5" />
  </span>
);

const MessageBubble: React.FC<{ msg: Message }> = ({ msg }) => (
  <div className={cn("flex", msg.role === "user" ? "justify-end" : "justify-start")}>
    {msg.role === "assistant" && <AssistantMark />}
    <div className={cn(
      "max-w-[85%] whitespace-pre-wrap rounded-lg px-3.5 py-2.5 text-small leading-relaxed text-text",
      msg.role === "user" ? "rounded-tr-sm bg-accent-subtle" : "rounded-tl-sm border border-border bg-bg"
    )}>
      <span className="sr-only">{msg.role === "user" ? "You: " : "Apexium: "}</span>
      {msg.content}
    </div>
  </div>
);

const VersionItem: React.FC<{
  version: Version; isCurrent: boolean; onRollback: (id: string) => void; rolling: boolean;
}> = ({ version, isCurrent, onRollback, rolling }) => (
  <li className={cn(
    "flex items-center justify-between gap-3 rounded-md border p-3",
    isCurrent ? "border-accent-text bg-accent-subtle" : "border-border bg-bg"
  )}>
    <div className="min-w-0 flex-1">
      <p className="truncate text-small font-medium text-text">{version.description}</p>
      <p className="mt-0.5 text-caption text-text-muted">{new Date(version.timestamp).toLocaleString()}</p>
    </div>
    {isCurrent ? (
      <span className="shrink-0 rounded-full bg-accent px-2 py-0.5 text-caption font-medium text-on-accent">Current</span>
    ) : (
      <Button variant="ghost" size="sm" onClick={() => onRollback(version.id)} disabled={rolling}
        aria-label={`Restore version: ${version.description}`}>
        {rolling ? <Loader2 className="animate-spin" /> : <RotateCcw />}
        Restore
      </Button>
    )}
  </li>
);

/** Generating with no page yet: the run text, a soft mark, and a page shaped skeleton (AC-6). */
const GeneratingPanel: React.FC<{ label: string }> = ({ label }) => (
  <div className="flex h-full w-full flex-col items-center justify-center gap-6 p-6">
    <span aria-hidden="true" className="grid size-14 animate-pulse place-items-center rounded-xl bg-accent-subtle text-accent-text motion-reduce:animate-none">
      <Sparkles className="size-6" />
    </span>
    <p className="text-body font-medium text-text">{label}</p>
    <div aria-hidden="true" className="flex w-full max-w-xl flex-col gap-3 rounded-lg border border-border bg-surface p-4">
      <Skeleton className="h-6 w-1/3" />
      <Skeleton className="h-32 w-full" />
      <div className="grid grid-cols-3 gap-3">
        <Skeleton className="h-20" /><Skeleton className="h-20" /><Skeleton className="h-20" />
      </div>
    </div>
  </div>
);

const CreditConfirmDialog: React.FC<{
  open: boolean; credits: number; refillCountdown: React.ReactNode; onConfirm: () => void; onCancel: () => void;
}> = ({ open, credits, refillCountdown, onConfirm, onCancel }) => {
  const insufficient = credits < EDIT_COST;
  return (
    <Dialog open={open} onOpenChange={(o) => !o && onCancel()}>
      <DialogContent>
        <DialogTitle>{insufficient ? "Not enough credits" : `This edit uses ${EDIT_COST} credits`}</DialogTitle>
        <DialogDescription>
          {insufficient ? <>{NOT_ENOUGH_CREDITS} You have {credits}. {refillCountdown}</> : <>You have {credits} credits.</>}
        </DialogDescription>
        <DialogFooter>
          <Button variant="secondary" onClick={onCancel}>{insufficient ? "Close" : "Cancel"}</Button>
          {!insufficient && <Button onClick={onConfirm}>Send · {EDIT_COST} credits</Button>}
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
};

const CenteredScreen: React.FC<{ children: React.ReactNode }> = ({ children }) => (
  <div className="flex min-h-dvh items-center justify-center bg-bg p-4 text-text">{children}</div>
);

const DEVICES: { value: Device; label: string; Icon: typeof Monitor }[] = [
  { value: "desktop", label: "Desktop", Icon: Monitor },
  { value: "tablet", label: "Tablet", Icon: Tablet },
  { value: "phone", label: "Phone", Icon: Smartphone },
];

// ─── Chat and history panel ────────────────────────────────────────────────────

interface SidebarProps {
  activeTab: Tab;
  setActiveTab: (t: Tab) => void;
  project: Project;
  chatRef: React.RefObject<HTMLDivElement | null>;
  sending: boolean;
  generating: boolean;
  runText: string;
  stopping: boolean;
  onStop: () => void;
  credits: number;
  refillCountdown: React.ReactNode;
  message: string;
  setMessage: (m: string) => void;
  handleSendClick: () => void;
  handleKeyDown: (e: React.KeyboardEvent) => void;
  rollback: (id: string) => void;
  rolling: boolean;
}

const SidebarPanel: React.FC<SidebarProps> = ({
  activeTab, setActiveTab, project, chatRef, sending, generating,
  runText, stopping, onStop,
  credits, refillCountdown, message, setMessage, handleSendClick, handleKeyDown,
  rollback, rolling,
}) => (
  <Tabs value={activeTab} onValueChange={(v) => setActiveTab(v as Tab)} className="flex h-full min-h-0 flex-col">
    <TabsList className="mx-3 mt-3 shrink-0">
      <TabsTab value="chat">Chat</TabsTab>
      <TabsTab value="versions">History</TabsTab>
    </TabsList>

    <TabsPanel value="chat" className="flex min-h-0 flex-1 flex-col">
      <div ref={chatRef} className="flex-1 space-y-3 overflow-y-auto p-4">
        {project.conversation.length === 0 && (
          <p className="py-8 text-center text-small text-text-muted">
            Your site is being built. When it's ready, ask here for any change.
          </p>
        )}
        {project.conversation.map((msg) => <MessageBubble key={msg.id} msg={msg} />)}
        {sending && (
          <div className="flex justify-start">
            <AssistantMark />
            <div className="rounded-lg rounded-tl-sm border border-border bg-bg"><TypingDots /></div>
          </div>
        )}
      </div>

      <div className="shrink-0 border-t border-border p-3">
        {generating ? (
          <div className="mb-2 flex items-center gap-2 rounded-md bg-accent-subtle px-3 py-2 text-small text-text">
            <Loader2 aria-hidden="true" className="size-3.5 animate-spin text-accent-text" />
            <span className="min-w-0 flex-1 truncate">{runText}</span>
            <Button variant="outline" size="sm" onClick={onStop} disabled={stopping}>
              <Square aria-hidden="true" />Stop
            </Button>
          </div>
        ) : (
          <p className="mb-2 flex flex-wrap items-center gap-x-1.5 text-caption text-text-muted">
            <Zap aria-hidden="true" className="size-3 text-warning" />
            <span>Each edit uses {EDIT_COST} credits</span>
            <span aria-hidden="true">·</span>
            <span>You have <span className={credits < EDIT_COST ? "font-semibold text-danger" : "font-semibold text-text"}>{credits}</span></span>
            {refillCountdown}
          </p>
        )}
        <div className="flex items-end gap-2 rounded-md border border-border-strong bg-bg p-2 focus-within:border-accent-text focus-within:outline-2 focus-within:outline-offset-2 focus-within:outline-accent-text">
          <label htmlFor="builder-message" className="sr-only">Message</label>
          <textarea
            id="builder-message"
            value={message} onChange={(e) => setMessage(e.target.value)}
            onKeyDown={handleKeyDown}
            placeholder={generating ? "Wait for this run to finish…" : "Ask for a change…"}
            disabled={sending || generating} rows={2}
            className="flex-1 resize-none bg-transparent text-small text-text outline-none placeholder:text-text-muted disabled:opacity-60"
          />
          <Button size="icon" onClick={handleSendClick} disabled={!message.trim() || sending || generating}
            aria-label="Send message" loading={sending}>
            <Send />
          </Button>
        </div>
        <p className="mt-1.5 text-center text-caption text-text-muted">Enter to send · Shift+Enter for a new line</p>
      </div>
    </TabsPanel>

    <TabsPanel value="versions" className="min-h-0 flex-1 overflow-y-auto p-3">
      {project.versions.length === 0 ? (
        <p className="py-8 text-center text-small text-text-muted">No versions yet.</p>
      ) : (
        <ul className="space-y-2">
          {[...project.versions].reverse().map((v) => (
            <VersionItem key={v.id} version={v}
              isCurrent={v.id === project.current_version_index}
              onRollback={rollback} rolling={rolling} />
          ))}
        </ul>
      )}
    </TabsPanel>
  </Tabs>
);

// ─── Main Component ────────────────────────────────────────────────────────────

const Builder: React.FC = () => {
  const { projectId } = useParams<{ projectId: string }>();
  const navigate = useNavigate();
  useHeaderHeight(56); // the builder header, so toasts sit below Publish (spec 0019 AC-7)
  const { data: session } = authClient.useSession();

  const [project,    setProject]    = useState<Project | null>(null);
  const [credits,    setCredits]    = useState<number>(0);
  const [refill,     setRefill]     = useState<RefillInfo | null>(null);
  const [loading,    setLoading]    = useState(true);
  const [message,    setMessage]    = useState("");
  const [sending,    setSending]    = useState(false);
  const [saving,     setSaving]     = useState(false);
  const [publishing, setPublishing] = useState(false);
  const [rolling,    setRolling]    = useState(false);
  const [showCode,   setShowCode]   = useState(false);
  const [copied,     setCopied]     = useState(false);
  const [device,     setDevice]     = useState<Device>("desktop");
  const [activeTab,  setActiveTab]  = useState<Tab>("chat");
  const [pendingMsg, setPendingMsg] = useState<string | null>(null);
  const [mobileView, setMobileView] = useState<"chat" | "preview">("preview");

  // ── Live generation (spec 0001): progress `status` is the only running signal ──
  const [runStatus,     setRunStatus]     = useState<RunStatus | null>(null);
  const [phase,         setPhase]         = useState<RunPhase>("thinking");
  const [outcome,       setOutcome]       = useState<RunOutcome>("none");
  const [streamVisible, setStreamVisible] = useState(false);
  const [stopping,      setStopping]      = useState(false);
  const [styling,       setStyling]       = useState(false);
  const generating = runStatus === "running";

  const chatRef = useRef<HTMLDivElement>(null);

  const statusRef       = useRef<RunStatus | null>(null);
  const runIdRef        = useRef<string | null>(null);
  const offsetRef       = useRef(0);
  const liveHtmlRef     = useRef("");
  const streamFrameRef  = useRef<HTMLIFrameElement | null>(null);
  const openedRunRef    = useRef<string | null>(null);
  const writtenRef      = useRef("");
  const awaitFinalRef   = useRef(false);
  const pollTimerRef    = useRef<number | undefined>(undefined);
  const pollingRef      = useRef(false);
  const pollAgainRef    = useRef(false);
  const pollErrorsRef   = useRef(0);
  const mountedRef      = useRef(true);
  const pollProgressRef = useRef<() => Promise<void>>(async () => {});

  const fetchCredits = useCallback(async () => {
    try {
      const { data } = await api.get<{ credits: number; refillTo: number; refillInMs: number }>("/api/user/credit");
      setCredits(data.credits ?? 0);
      setRefill({ refillTo: data.refillTo, refillInMs: data.refillInMs, receivedAt: Date.now() });
    } catch { /* silent */ }
  }, []);

  const fetchProject = useCallback(async (silent = false) => {
    if (!projectId) return;
    if (!silent) setLoading(true);
    try {
      const { data } = await api.get<{ project: Project }>(`/api/user/project/${projectId}`);
      setProject(data.project);
    } catch (error: any) {
      if (!silent) toast.error(apiError(error));
    } finally {
      if (!silent) setLoading(false);
    }
  }, [projectId]);

  // The streaming frame is an opaque origin receiver (spec 0029): post it the safe part of the page
  // whenever it grows; it applies each snapshot itself. Nothing is sent until it says it's ready.
  const streamReadyRef = useRef(false);
  const flushStream = useCallback(() => {
    const win = streamFrameRef.current?.contentWindow;
    if (!win || !streamReadyRef.current) return;
    if (openedRunRef.current !== runIdRef.current) {
      openedRunRef.current = runIdRef.current;
      writtenRef.current = "";
    }
    const safe = streamableHtml(liveHtmlRef.current);
    if (safe && safe !== writtenRef.current) {
      win.postMessage({ type: "apexium-stream", html: safe }, "*"); // opaque origin: "*" is the only target
      writtenRef.current = safe;
    }
  }, []);

  useEffect(() => {
    const onMessage = (e: MessageEvent) => {
      if (e.source !== streamFrameRef.current?.contentWindow) return;
      if ((e.data as { type?: string } | null)?.type !== "apexium-stream-ready") return;
      streamReadyRef.current = true;
      writtenRef.current = "";
      flushStream();
    };
    window.addEventListener("message", onMessage);
    return () => window.removeEventListener("message", onMessage);
  }, [flushStream]);

  // A remounted frame (e.g. after toggling the code view) starts blank: wait for its ready message.
  const streamFrameCallback = useCallback((el: HTMLIFrameElement | null) => {
    streamFrameRef.current = el;
    streamReadyRef.current = false;
    openedRunRef.current = null;
    writtenRef.current = "";
  }, []);

  const hideStream = useCallback(() => {
    awaitFinalRef.current = false;
    setStreamVisible(false);
  }, []);

  // The final page loads in its own frame behind the streaming one; swap only
  // once it has loaded, so there is no blank flash.
  const onFinalFrameLoad = useCallback(() => {
    if (awaitFinalRef.current && statusRef.current === "idle") hideStream();
  }, [hideStream]);

  const pollProgress = useCallback(async () => {
    if (!projectId) return;
    if (pollingRef.current) { pollAgainRef.current = true; return; }
    pollingRef.current = true;
    window.clearTimeout(pollTimerRef.current);
    try {
      const { data } = await api.get<Progress>(`/api/project/progress/${projectId}`, {
        params: { from: offsetRef.current, runId: runIdRef.current ?? "" },
      });
      if (!mountedRef.current) return;
      pollErrorsRef.current = 0;
      const wasRunning = statusRef.current === "running";

      if (data.status === "running") {
        // A new run (or a reload) catches up from offset 0.
        if (data.runId !== runIdRef.current) {
          runIdRef.current = data.runId;
          liveHtmlRef.current = "";
        }
        liveHtmlRef.current += data.html;
        offsetRef.current = data.offset;
        statusRef.current = "running";
        setRunStatus("running");
        setPhase(data.phase ?? "thinking");
        setStyling(insideStyle(liveHtmlRef.current));
        if (liveHtmlRef.current) {
          setStreamVisible(true);
          flushStream();
        }
      } else {
        statusRef.current = "idle";
        setRunStatus("idle");
        setStopping(false);
        setStyling(false);
        setOutcome(data.outcome ?? "none");
        // Act only on a running → idle change seen by this page.
        if (wasRunning) {
          if (data.outcome === "done") awaitFinalRef.current = true;
          else hideStream();
          void fetchProject(true);
          void fetchCredits();
        }
      }
    } catch {
      pollErrorsRef.current += 1;
    } finally {
      pollingRef.current = false;
      if (mountedRef.current) {
        if (pollAgainRef.current) {
          pollAgainRef.current = false;
          void pollProgressRef.current();
        } else if (statusRef.current !== "idle") {
          const delay = pollErrorsRef.current >= BACKOFF_AFTER_ERRORS ? PROGRESS_BACKOFF : PROGRESS_INTERVAL;
          pollTimerRef.current = window.setTimeout(() => void pollProgressRef.current(), delay);
        }
      }
    }
  }, [projectId, fetchProject, fetchCredits, flushStream, hideStream]);
  pollProgressRef.current = pollProgress;

  useEffect(() => {
    mountedRef.current = true;
    fetchProject(); fetchCredits(); void pollProgress();
    return () => {
      mountedRef.current = false;
      window.clearTimeout(pollTimerRef.current);
    };
  }, [fetchProject, fetchCredits, pollProgress]);
  useScrollToBottom(chatRef, [project?.conversation, sending]);

  const stopRun = async () => {
    if (stopping) return;
    setStopping(true);
    try {
      await api.post(`/api/project/stop/${projectId}`);
    } catch (error: any) {
      setStopping(false);
      // 409: the run already ended; the next poll shows how.
      if (error?.response?.status !== 409) toast.error(apiError(error));
    } finally {
      void pollProgress();
    }
  };

  const handleSendClick = () => {
    if (!message.trim() || sending || generating) return;
    if (!session?.user) return void toast.error("Please sign in");
    setPendingMsg(message.trim());
    void fetchCredits();
  };

  const confirmSend = async () => {
    if (!pendingMsg) return;
    const trimmed = pendingMsg;
    setPendingMsg(null);
    setSending(true);
    setMessage("");

    // Optimistically append user message to chat
    setProject((prev) => prev ? {
      ...prev,
      conversation: [...prev.conversation, {
        id: Date.now().toString(),
        role: "user",
        content: trimmed,
        timestamp: new Date().toISOString(),
      }],
    } : prev);

    try {
      // 202: the edit runs in the background; progress polling shows it live.
      await api.post(`/api/project/edit/${projectId}`, { message: trimmed });
      setMobileView("preview");
      void pollProgress();
      void fetchCredits();
    } catch (error: any) {
      toast.error(apiError(error));
    } finally {
      setSending(false);
      // Sync the chat with the server (user message and working marker).
      fetchProject(true);
    }
  };

  const handleKeyDown = (e: React.KeyboardEvent) => {
    if (e.key === "Enter" && !e.shiftKey) { e.preventDefault(); handleSendClick(); }
  };

  const saveCode = async () => {
    if (!project?.current_code) return;
    setSaving(true);
    try { await api.put(`/api/project/${projectId}/save`, { code: project.current_code }); toast.success("Project saved!"); }
    catch (error: any) { toast.error(apiError(error)); }
    finally { setSaving(false); }
  };

  const togglePublish = async () => {
    if (!project) return;
    setPublishing(true);
    // The shared publish action (spec 0016): explicit state, share link on publish.
    const nowPublished = await setPublished(projectId!, !project.isPublished);
    if (nowPublished !== null) setProject((prev) => prev ? { ...prev, isPublished: nowPublished } : prev);
    setPublishing(false);
  };

  const rollback = async (versionId: string) => {
    setRolling(true);
    try { await api.post(`/api/project/${projectId}/rollback/${versionId}`); await fetchProject(true); toast.success("Rolled back!"); }
    catch (error: any) { toast.error(apiError(error)); }
    finally { setRolling(false); }
  };

  const copyCode = () => {
    if (!project?.current_code) return;
    navigator.clipboard.writeText(project.current_code);
    setCopied(true); setTimeout(() => setCopied(false), 2000);
  };

  const downloadCode = () => {
    if (!project?.current_code) return;
    const blob = new Blob([project.current_code], { type: "text/html" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a"); a.href = url; a.download = `${project.name || "website"}.html`; a.click();
    URL.revokeObjectURL(url);
  };

  const runText = runLabel(phase, stopping, !!project?.current_code, styling);
  const refillCountdown = <RefillCountdown credits={credits} refill={refill} onElapsed={fetchCredits} className="whitespace-nowrap" />;
  const sidebarProps: SidebarProps = {
    activeTab, setActiveTab, project: project!, chatRef, sending, generating,
    runText, stopping, onStop: stopRun,
    credits, refillCountdown, message, setMessage, handleSendClick, handleKeyDown,
    rollback, rolling,
  };

  if (loading) return (
    <div className="flex h-dvh flex-col bg-bg" role="status" aria-label="Loading project">
      <div className="flex h-14 shrink-0 items-center gap-3 border-b border-border bg-surface px-4">
        <Skeleton className="size-9" /><Skeleton className="h-4 w-40" /><Skeleton className="ml-auto h-8 w-24" />
      </div>
      <div className="flex min-h-0 flex-1">
        <div className="hidden w-[360px] flex-col gap-3 border-r border-border bg-surface p-4 lg:flex">
          <Skeleton className="h-9 w-full" /><Skeleton className="h-16 w-3/4" /><Skeleton className="ml-auto h-12 w-2/3" />
        </div>
        <div className="flex-1 p-4"><Skeleton className="h-full w-full" /></div>
      </div>
    </div>
  );

  if (!project) return (
    <CenteredScreen>
      <div className="flex max-w-sm flex-col items-center text-center">
        <h1 className="text-h3 font-semibold">This project doesn't exist or isn't yours.</h1>
        <Link to="/project" className={cn(buttonVariants({ variant: "secondary" }), "mt-6")}>
          <ArrowLeft aria-hidden="true" />Back to your sites
        </Link>
      </div>
    </CenteredScreen>
  );

  // A first run that ended without a page: show the failure state with "Try again".
  const runFailed = runStatus === "idle" && !project.current_code && (outcome === "failed" || outcome === "stopped");
  const showFrames = !!project.current_code || streamVisible;
  const hasCode = !!project.current_code;

  return (
    <div className="flex h-dvh flex-col overflow-hidden bg-bg text-text">
      <CreditConfirmDialog open={pendingMsg !== null} credits={credits} refillCountdown={refillCountdown}
        onConfirm={confirmSend} onCancel={() => setPendingMsg(null)} />

      {/* Header (AC-2) */}
      <header className="flex h-14 shrink-0 items-center gap-2 border-b border-border bg-surface px-2 sm:px-4">
        <Link to="/project" aria-label="Back to your sites" className={buttonVariants({ variant: "ghost", size: "icon" })}>
          <ArrowLeft />
        </Link>
        <div className="min-w-0 flex-1">
          <h1 className="truncate text-small font-semibold" title={project.name}>{project.name}</h1>
          <p aria-live="polite" className="flex items-center gap-1.5 text-caption">
            {generating ? (
              <><Loader2 aria-hidden="true" className="size-3 animate-spin text-accent-text" /><span className="truncate text-text-muted">{runText}</span></>
            ) : runFailed ? (
              <><AlertTriangle aria-hidden="true" className="size-3 text-danger" /><span className="text-danger">{outcome === "stopped" ? "Generation stopped" : "Generation failed"}</span></>
            ) : (
              <><span aria-hidden="true" className="size-1.5 rounded-full bg-success" /><span className="text-text-muted">Ready</span></>
            )}
          </p>
        </div>

        <div className="flex shrink-0 items-center gap-1.5 sm:gap-2">
          {generating && (
            <Button variant="outline" size="sm" onClick={stopRun} disabled={stopping} aria-label={stopping ? "Stopping" : "Stop"}>
              {stopping ? <Loader2 className="animate-spin" /> : <Square />}
              <span className="hidden sm:inline">{stopping ? "Stopping" : "Stop"}</span>
            </Button>
          )}

          <span className="hidden items-center gap-2 sm:flex">
            <CreditsChip credits={credits} className={credits < EDIT_COST ? "text-danger" : undefined} />
            <RefillCountdown credits={credits} refill={refill} onElapsed={fetchCredits} className="hidden whitespace-nowrap text-caption text-text-muted xl:inline" />
          </span>

          <Menu>
            <MenuTrigger aria-label="More actions" className={buttonVariants({ variant: "ghost", size: "icon" })}>
              <MoreHorizontal />
            </MenuTrigger>
            <MenuContent align="end">
              <MenuItem onClick={() => setShowCode((v) => !v)} disabled={!hasCode}>
                {showCode ? <Eye /> : <Code2 />}{showCode ? "Show preview" : "Show code"}
              </MenuItem>
              <MenuItem onClick={copyCode} disabled={!hasCode}>
                {copied ? <Check /> : <Copy />}{copied ? "Copied" : "Copy code"}
              </MenuItem>
              <MenuItem onClick={downloadCode} disabled={!hasCode}><Download />Download HTML</MenuItem>
              <MenuSeparator />
              <MenuItem onClick={saveCode} disabled={saving || !hasCode}>
                {saving ? <Loader2 className="animate-spin" /> : <Save />}Save
              </MenuItem>
            </MenuContent>
          </Menu>

          {hasCode ? (
            <Link to={`/editor/${project.id}`} aria-label="Edit on canvas"
              className={buttonVariants({ variant: "secondary", size: "sm" })}>
              <PencilRuler /><span className="hidden md:inline">Edit on canvas</span>
            </Link>
          ) : (
            <Button variant="secondary" size="sm" disabled aria-label="Edit on canvas">
              <PencilRuler /><span className="hidden md:inline">Edit on canvas</span>
            </Button>
          )}

          <Button size="sm" variant={project.isPublished ? "secondary" : "primary"} onClick={togglePublish}
            disabled={!hasCode} loading={publishing}
            aria-label={project.isPublished ? "Published. Select to unpublish" : "Publish"}>
            {project.isPublished ? <Globe className="text-success" /> : <GlobeLock />}
            <span className="hidden sm:inline">{project.isPublished ? "Published" : "Publish"}</span>
          </Button>
        </div>
      </header>

      {/* Phone view switch (AC-1) */}
      <div role="tablist" aria-label="View" className="flex shrink-0 gap-1 border-b border-border bg-surface p-1 lg:hidden">
        {(["chat", "preview"] as const).map((v) => (
          <button key={v} type="button" role="tab" aria-selected={mobileView === v}
            aria-controls={v === "chat" ? "builder-chat" : "builder-preview"}
            onClick={() => setMobileView(v)}
            className="flex h-9 flex-1 items-center justify-center gap-2 rounded-md text-small font-medium text-text-muted transition-colors duration-fast ease-standard focus-visible:focus-ring aria-selected:bg-accent-subtle aria-selected:text-text">
            {v === "chat" ? <MessageSquare aria-hidden="true" className="size-4" /> : <Eye aria-hidden="true" className="size-4" />}
            {v === "chat" ? "Chat" : "Preview"}
          </button>
        ))}
      </div>

      <div className="flex min-h-0 flex-1">
        <aside id="builder-chat" aria-label="Chat and history"
          className={cn("min-w-0 flex-1 flex-col border-border bg-surface lg:flex lg:w-[360px] lg:flex-none lg:border-r",
            mobileView === "chat" ? "flex" : "hidden")}>
          <SidebarPanel {...sidebarProps} />
        </aside>

        <section id="builder-preview" aria-label="Preview"
          className={cn("min-w-0 flex-1 flex-col lg:flex", mobileView === "preview" ? "flex" : "hidden")}>
          {/* Preview toolbar (AC-3) */}
          <div className="flex h-11 shrink-0 items-center justify-between gap-2 border-b border-border px-3">
            <div role="group" aria-label="Preview size" className="flex items-center gap-0.5 rounded-md border border-border bg-surface p-0.5">
              {DEVICES.map(({ value, label, Icon }) => (
                <button key={value} type="button" aria-pressed={device === value} aria-label={label} title={label}
                  onClick={() => setDevice(value)}
                  className="grid size-8 place-items-center rounded-sm text-text-muted transition-colors duration-fast ease-standard hover:text-text focus-visible:focus-ring aria-pressed:bg-accent-subtle aria-pressed:text-text">
                  <Icon className="size-4" />
                </button>
              ))}
            </div>
            <span className="text-caption text-text-muted">{showCode ? "Source code" : "Live preview"}</span>
            {hasCode ? (
              <Button variant="ghost" size="icon" aria-label="Reload preview" onClick={() => fetchProject(true)}>
                <RefreshCw />
              </Button>
            ) : <span className="size-9" />}
          </div>

          <div className="flex min-h-0 flex-1 items-start justify-center overflow-auto bg-bg p-2 sm:p-4">
            {showCode && hasCode ? (
              <pre className="h-full w-full overflow-auto whitespace-pre-wrap rounded-lg border border-border bg-surface p-4 font-mono text-caption leading-relaxed text-text sm:p-6">
                {project.current_code}
              </pre>
            ) : showFrames ? (
              <div className="relative h-full overflow-hidden rounded-lg border border-border shadow-lg transition-[width] duration-slow ease-standard"
                style={{ width: DEVICE_WIDTH[device], maxWidth: "100%", background: SITE_CANVAS }}>
                {/* The site's own canvas is white before its CSS loads, whatever the app theme (SITE_CANVAS). */}
                {project.current_code && (
                  <iframe
                    key={project.current_version_index ?? "initial"}
                    srcDoc={siteSrcDoc(project.current_code)}
                    onLoad={onFinalFrameLoad}
                    title="Preview of your site"
                    className="absolute inset-0 h-full w-full border-none"
                    sandbox={SITE_SANDBOX}
                  />
                )}
                {/* Streaming frame: an opaque origin receiver fed by postMessage while a run is building (spec 0029) */}
                <iframe
                  ref={streamFrameCallback}
                  srcDoc={STREAM_RECEIVER_SRCDOC}
                  title="Live generation"
                  className={cn("absolute inset-0 h-full w-full border-none", !streamVisible && "invisible")}
                  style={{ background: SITE_CANVAS }}
                  sandbox={SITE_SANDBOX}
                />
                {generating && phase !== "writing" && (
                  <div className="absolute left-1/2 top-3 flex -translate-x-1/2 items-center gap-2 rounded-full border border-border bg-raised px-3 py-1.5 text-caption text-text shadow-md">
                    <Loader2 aria-hidden="true" className="size-3 animate-spin text-accent-text" /><span>{runText}</span>
                  </div>
                )}
              </div>
            ) : generating || runStatus === null ? (
              <GeneratingPanel label={runText} />
            ) : runFailed ? (
              <div className="flex h-full flex-col items-center justify-center gap-4 p-8 text-center">
                <span aria-hidden="true" className="grid size-14 place-items-center rounded-xl bg-danger-subtle text-danger">
                  <AlertTriangle className="size-6" />
                </span>
                <p className="text-body text-text">
                  {outcome === "stopped" ? "Generation stopped." : "Generation failed."} Your credits were refunded.
                </p>
                <Link to="/" className={buttonVariants()}>Try again</Link>
              </div>
            ) : (
              <div className="flex h-full flex-col items-center justify-center gap-3 text-text-muted">
                <Code2 aria-hidden="true" className="size-10" />
                <p className="text-small">No code generated yet.</p>
              </div>
            )}
          </div>
        </section>
      </div>
    </div>
  );
};

export default Builder;