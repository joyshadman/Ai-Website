import React, { useEffect, useState, useRef, useCallback } from "react";
import { motion, AnimatePresence } from "framer-motion";
import {
  Send, Monitor, Tablet, Smartphone, Code2, Eye,
  RotateCcw, Save, Globe, GlobeLock, Loader2,
  Sparkles, Check, Copy, Download, RefreshCw, ArrowLeft,
  Zap, AlertTriangle, X, Menu, Square,
} from "lucide-react";
import { useParams, useNavigate } from "react-router-dom";
import { authClient } from "@/lib/auth-client";
import api from "@/configs/axios.ts";
import { attachPreviewLinkGuard, withPreviewLinkGuard } from "@/lib/previewLinks";
import { toast } from "sonner";
import RefillCountdown, { type RefillInfo } from "@/components/RefillCountdown";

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

// ─── Standalone sub-components ────────────────────────────────────────────────

const TypingDots: React.FC = () => (
  <div className="flex items-center gap-1 px-4 py-3">
    {[0, 1, 2].map((i) => (
      <motion.span key={i} className="w-1.5 h-1.5 rounded-full bg-purple-400"
        animate={{ opacity: [0.3, 1, 0.3], y: [0, -4, 0] }}
        transition={{ duration: 1, repeat: Infinity, delay: i * 0.2 }} />
    ))}
  </div>
);

const MessageBubble: React.FC<{ msg: Message }> = ({ msg }) => (
  <motion.div initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }}
    className={`flex ${msg.role === "user" ? "justify-end" : "justify-start"}`}>
    {msg.role === "assistant" && (
      <div className="w-7 h-7 rounded-full bg-purple-500/20 border border-purple-500/30 flex items-center justify-center mr-2 mt-1 shrink-0">
        <Sparkles className="w-3.5 h-3.5 text-purple-400" />
      </div>
    )}
    <div className={`max-w-[80%] rounded-2xl px-4 py-2.5 text-sm leading-relaxed ${
      msg.role === "user"
        ? "bg-purple-600/30 border border-purple-500/30 text-white rounded-tr-sm"
        : "bg-white/5 border border-white/10 text-gray-300 rounded-tl-sm"
    }`}>
      {msg.content}
    </div>
  </motion.div>
);

const VersionItem: React.FC<{
  version: Version; isCurrent: boolean; onRollback: (id: string) => void; rolling: boolean;
}> = ({ version, isCurrent, onRollback, rolling }) => (
  <div className={`group flex items-center justify-between p-3 rounded-xl border transition-all ${
    isCurrent ? "border-purple-500/40 bg-purple-500/10" : "border-white/5 bg-white/[0.02] hover:border-white/10"
  }`}>
    <div className="flex-1 min-w-0">
      <p className="text-xs text-white font-medium truncate">{version.description}</p>
      <p className="text-[10px] text-gray-500 mt-0.5">{new Date(version.timestamp).toLocaleString()}</p>
    </div>
    <div className="flex items-center gap-2 ml-2 shrink-0">
      {isCurrent ? (
        <span className="text-[9px] font-bold uppercase tracking-widest text-purple-400 border border-purple-500/30 rounded-full px-2 py-0.5">Current</span>
      ) : (
        <button onClick={() => onRollback(version.id)} disabled={rolling}
          className="opacity-0 group-hover:opacity-100 transition-opacity text-gray-400 hover:text-white p-1 rounded-lg hover:bg-white/10">
          {rolling ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <RotateCcw className="w-3.5 h-3.5" />}
        </button>
      )}
    </div>
  </div>
);

const GeneratingPanel: React.FC<{ label: string }> = ({ label }) => (
  <div className="flex flex-col items-center justify-center h-full gap-6 p-8">
    <div className="relative">
      <div className="w-20 h-20 rounded-3xl bg-purple-500/10 border border-purple-500/20 flex items-center justify-center">
        <Sparkles className="w-9 h-9 text-purple-400" />
      </div>
      <motion.div className="absolute inset-0 rounded-3xl border border-purple-500/30"
        animate={{ scale: [1, 1.4, 1], opacity: [0.5, 0, 0.5] }}
        transition={{ duration: 2, repeat: Infinity }} />
    </div>
    <p className="text-white font-semibold">{label}</p>
    <div className="flex gap-1.5">
      {[0, 1, 2, 3].map((i) => (
        <motion.div key={i} className="w-2 h-2 rounded-full bg-purple-500"
          animate={{ opacity: [0.3, 1, 0.3] }}
          transition={{ duration: 1.2, repeat: Infinity, delay: i * 0.3 }} />
      ))}
    </div>
  </div>
);

const CreditConfirmDialog: React.FC<{
  credits: number; refillCountdown: React.ReactNode; onConfirm: () => void; onCancel: () => void;
}> = ({ credits, refillCountdown, onConfirm, onCancel }) => {
  const insufficient = credits < EDIT_COST;
  return (
    <AnimatePresence>
      <motion.div
        className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 backdrop-blur-sm p-4"
        initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}
        onClick={onCancel}>
        <motion.div
          className="relative bg-[#0e0e14] border border-white/10 rounded-2xl p-6 w-full max-w-sm shadow-2xl"
          initial={{ scale: 0.92, opacity: 0, y: 16 }}
          animate={{ scale: 1, opacity: 1, y: 0 }}
          exit={{ scale: 0.92, opacity: 0, y: 16 }}
          transition={{ type: "spring", stiffness: 380, damping: 28 }}
          onClick={(e) => e.stopPropagation()}>
          <button onClick={onCancel} className="absolute top-3 right-3 p-1.5 rounded-lg hover:bg-white/10 text-gray-500 hover:text-white transition-colors">
            <X className="w-3.5 h-3.5" />
          </button>
          <div className={`w-12 h-12 rounded-2xl flex items-center justify-center mb-4 ${insufficient ? "bg-red-500/10 border border-red-500/20" : "bg-purple-500/10 border border-purple-500/20"}`}>
            {insufficient ? <AlertTriangle className="w-5 h-5 text-red-400" /> : <Zap className="w-5 h-5 text-purple-400" />}
          </div>
          <h3 className="text-white font-semibold text-sm mb-1">{insufficient ? "Not enough credits" : "This will use credits"}</h3>
          {insufficient ? (
            <div className="text-gray-400 text-xs leading-relaxed mb-5">
              <p>{NOT_ENOUGH_CREDITS}</p>
              <p className="mt-2">
                An edit costs <span className="text-white font-semibold">{EDIT_COST} credits</span>, and you have <span className="text-red-400 font-semibold">{credits}</span>. {refillCountdown}
              </p>
            </div>
          ) : (
            <p className="text-gray-400 text-xs leading-relaxed mb-5">
              Making this edit will cost <span className="text-purple-300 font-semibold">{EDIT_COST} credits</span>. You currently have <span className="text-white font-semibold">{credits} credits</span> remaining.
            </p>
          )}
          <div className="flex gap-2">
            <button onClick={onCancel} className="flex-1 py-2.5 rounded-xl text-xs font-semibold border border-white/10 text-gray-400 hover:text-white hover:border-white/20 transition-all">Cancel</button>
            {!insufficient && (
              <button onClick={onConfirm} className="flex-1 py-2.5 rounded-xl text-xs font-bold bg-purple-600 hover:bg-purple-500 text-white transition-all">
                Confirm · {EDIT_COST} credits
              </button>
            )}
          </div>
        </motion.div>
      </motion.div>
    </AnimatePresence>
  );
};

const CenteredScreen: React.FC<{ children: React.ReactNode }> = ({ children }) => (
  <div className="min-h-screen bg-[#030303] flex items-center justify-center p-4">{children}</div>
);

const DeviceIcon: Record<Device, React.ReactNode> = {
  desktop: <Monitor className="w-4 h-4" />,
  tablet:  <Tablet  className="w-4 h-4" />,
  phone:   <Smartphone className="w-4 h-4" />,
};

// ─── Sidebar Panel ─────────────────────────────────────────────────────────────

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
  <div className="flex flex-col h-full">
    <div className="flex border-b border-white/5 shrink-0">
      {(["chat", "versions"] as Tab[]).map((tab) => (
        <button key={tab} onClick={() => setActiveTab(tab)}
          className={`flex-1 py-3 text-xs font-bold uppercase tracking-widest transition-all ${
            activeTab === tab ? "text-purple-400 border-b-2 border-purple-500" : "text-gray-500 hover:text-gray-300"
          }`}>
          {tab === "chat" ? "Chat" : "History"}
        </button>
      ))}
    </div>

    <AnimatePresence mode="wait">
      {activeTab === "chat" ? (
        <motion.div key="chat" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}
          className="flex flex-col flex-1 overflow-hidden">
          <div ref={chatRef} className="flex-1 overflow-y-auto p-4 space-y-3" style={{ scrollbarWidth: "thin" }}>
            {project.conversation.length === 0 && (
              <div className="text-center py-8 text-gray-600 text-xs leading-relaxed">
                Your website is being generated.<br />Ask me to make any changes once it's ready!
              </div>
            )}
            {project.conversation.map((msg) => <MessageBubble key={msg.id} msg={msg} />)}
            {sending && (
              <div className="flex justify-start">
                <div className="w-7 h-7 rounded-full bg-purple-500/20 border border-purple-500/30 flex items-center justify-center mr-2 mt-1 shrink-0">
                  <Sparkles className="w-3.5 h-3.5 text-purple-400" />
                </div>
                <div className="bg-white/5 border border-white/10 rounded-2xl rounded-tl-sm"><TypingDots /></div>
              </div>
            )}
          </div>

          <div className="p-3 border-t border-white/5 shrink-0">
            {generating && (
              <div className="mb-2 flex items-center gap-2 text-xs text-purple-400 bg-purple-500/10 border border-purple-500/20 rounded-xl px-3 py-2">
                <Loader2 className="w-3 h-3 animate-spin" />
                <span>{runText}</span>
                <button onClick={onStop} disabled={stopping}
                  className="ml-auto flex items-center gap-1 px-2 py-0.5 rounded-lg border border-red-500/30 text-red-300 hover:bg-red-500/10 disabled:opacity-40 disabled:cursor-not-allowed transition-colors">
                  <Square className="w-2.5 h-2.5" /><span>Stop</span>
                </button>
              </div>
            )}
            {!generating && (
              <div className="mb-2 flex items-center gap-1.5 text-[10px] text-gray-500">
                <Zap className="w-3 h-3" />
                <span>Each edit costs <span className="text-purple-400 font-semibold">{EDIT_COST} credits</span></span>
                <span className="ml-auto">You have <span className={credits < EDIT_COST ? "text-red-400" : "text-white"}>{credits}</span></span>
                {refillCountdown}
              </div>
            )}
            <div className="flex gap-2 items-end bg-white/5 border border-white/10 rounded-2xl p-2 focus-within:border-purple-500/40 transition-colors">
              <textarea
                value={message} onChange={(e) => setMessage(e.target.value)}
                onKeyDown={handleKeyDown}
                placeholder={generating ? "Wait for generation to finish…" : "Ask for changes…"}
                disabled={sending || generating} rows={2}
                className="flex-1 bg-transparent text-sm text-white placeholder-gray-600 outline-none resize-none disabled:opacity-50"
              />
              <button onClick={handleSendClick} disabled={!message.trim() || sending || generating}
                className="w-8 h-8 rounded-xl bg-purple-600 hover:bg-purple-500 disabled:opacity-30 disabled:cursor-not-allowed flex items-center justify-center transition-colors shrink-0">
                {sending ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Send className="w-3.5 h-3.5" />}
              </button>
            </div>
            <p className="text-[10px] text-gray-600 mt-1.5 text-center">Enter to send · Shift+Enter for new line</p>
          </div>
        </motion.div>
      ) : (
        <motion.div key="versions" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}
          className="flex-1 overflow-y-auto p-3 space-y-2" style={{ scrollbarWidth: "thin" }}>
          {project.versions.length === 0 ? (
            <div className="text-center py-8 text-gray-600 text-xs">No versions yet.</div>
          ) : (
            [...project.versions].reverse().map((v) => (
              <VersionItem key={v.id} version={v}
                isCurrent={v.id === project.current_version_index}
                onRollback={rollback} rolling={rolling} />
            ))
          )}
        </motion.div>
      )}
    </AnimatePresence>
  </div>
);

// ─── Main Component ────────────────────────────────────────────────────────────

const Builder: React.FC = () => {
  const { projectId } = useParams<{ projectId: string }>();
  const navigate = useNavigate();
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
  const [showSidebar, setShowSidebar] = useState(false);
  const [showPreview, setShowPreview] = useState(true);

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

  // Writes whatever is new into the streaming frame: `open()` once per run,
  // then `write()` the safe part. The link guard is attached from here, not
  // written into the HTML.
  const flushStream = useCallback(() => {
    const doc = streamFrameRef.current?.contentDocument;
    if (!doc) return;
    const safe = streamableHtml(liveHtmlRef.current);
    if (openedRunRef.current !== runIdRef.current || !safe.startsWith(writtenRef.current)) {
      doc.open();
      attachPreviewLinkGuard(doc);
      openedRunRef.current = runIdRef.current;
      writtenRef.current = "";
    }
    if (safe.length > writtenRef.current.length) {
      doc.write(safe.slice(writtenRef.current.length));
      writtenRef.current = safe;
    }
  }, []);

  // A remounted frame (e.g. after toggling the code view) starts blank: rewrite it.
  const streamFrameCallback = useCallback((el: HTMLIFrameElement | null) => {
    streamFrameRef.current = el;
    openedRunRef.current = null;
    writtenRef.current = "";
    if (el) flushStream();
  }, [flushStream]);

  const hideStream = useCallback(() => {
    awaitFinalRef.current = false;
    setStreamVisible(false);
    try { streamFrameRef.current?.contentDocument?.close(); } catch { /* frame gone */ }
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
      setShowPreview(true);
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
    try {
      await api.put(`/api/project/published/${projectId}`);
      const nowPublished = !project.isPublished;
      setProject((prev) => prev ? { ...prev, isPublished: nowPublished } : prev);
      toast.success(nowPublished ? "Project published!" : "Project unpublished");
    } catch (error: any) { toast.error(apiError(error)); }
    finally { setPublishing(false); }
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
    <CenteredScreen>
      <div className="flex flex-col items-center gap-4">
        <div className="w-12 h-12 rounded-2xl bg-purple-500/20 border border-purple-500/30 flex items-center justify-center">
          <Loader2 className="w-6 h-6 text-purple-400 animate-spin" />
        </div>
        <p className="text-gray-500 text-sm">Loading project…</p>
      </div>
    </CenteredScreen>
  );

  if (!project) return (
    <CenteredScreen>
      <div className="text-center">
        <p className="text-gray-400 mb-4">Project not found.</p>
        <button onClick={() => navigate("/project")} className="text-purple-400 hover:underline text-sm">← Back to projects</button>
      </div>
    </CenteredScreen>
  );

  // A first run that ended without a page: show the failure state with "Try again".
  const runFailed = runStatus === "idle" && !project.current_code && (outcome === "failed" || outcome === "stopped");
  const showFrames = !!project.current_code || streamVisible;

  return (
    <div className="h-screen bg-[#030303] text-white flex flex-col overflow-hidden font-sans">

      {pendingMsg !== null && (
        <CreditConfirmDialog credits={credits} refillCountdown={refillCountdown} onConfirm={confirmSend} onCancel={() => setPendingMsg(null)} />
      )}

      {/* Mobile sidebar drawer */}
      <AnimatePresence>
        {showSidebar && (
          <>
            <motion.div className="fixed inset-0 z-40 bg-black/60 backdrop-blur-sm lg:hidden"
              initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}
              onClick={() => setShowSidebar(false)} />
            <motion.div
              className="fixed inset-y-0 left-0 z-50 w-80 bg-[#0a0a0f] border-r border-white/5 flex flex-col lg:hidden"
              initial={{ x: -320 }} animate={{ x: 0 }} exit={{ x: -320 }}
              transition={{ type: "spring", stiffness: 320, damping: 30 }}>
              <div className="flex items-center justify-between px-4 py-3 border-b border-white/5 shrink-0">
                <span className="text-sm font-semibold text-white">Panel</span>
                <button onClick={() => setShowSidebar(false)} className="p-1.5 rounded-lg hover:bg-white/10 text-gray-400">
                  <X className="w-4 h-4" />
                </button>
              </div>
              <div className="flex-1 overflow-hidden">
                <SidebarPanel {...sidebarProps} />
              </div>
            </motion.div>
          </>
        )}
      </AnimatePresence>

      {/* Top Bar */}
      <div className="h-14 border-b border-white/5 flex items-center justify-between px-3 sm:px-4 shrink-0 bg-black/40 backdrop-blur-xl gap-2">
        <div className="flex items-center gap-2 min-w-0">
          <button onClick={() => setShowSidebar(true)}
            className="lg:hidden p-2 rounded-xl hover:bg-white/5 text-gray-400 hover:text-white transition-colors shrink-0">
            <Menu className="w-4 h-4" />
          </button>
          <button onClick={() => navigate("/project")}
            className="p-2 rounded-xl hover:bg-white/5 text-gray-400 hover:text-white transition-colors shrink-0">
            <ArrowLeft className="w-4 h-4" />
          </button>
          <div className="min-w-0">
            <p className="text-sm font-semibold text-white truncate max-w-[100px] sm:max-w-[160px] md:max-w-[240px]">{project.name}</p>
            <p className="text-[10px] flex items-center gap-1">
              {generating ? (
                <><Loader2 className="w-2.5 h-2.5 animate-spin text-purple-400" /><span className="text-purple-400">{runText}</span></>
              ) : runFailed ? (
                <><AlertTriangle className="w-2.5 h-2.5 text-red-400" /><span className="text-red-400">{outcome === "stopped" ? "Generation stopped" : "Generation failed"}</span></>
              ) : (
                <><span className="w-1.5 h-1.5 rounded-full bg-green-400 inline-block" /><span className="text-gray-500">Ready</span></>
              )}
            </p>
          </div>
        </div>

        <div className="hidden md:flex items-center gap-1 bg-white/5 border border-white/10 rounded-xl p-1 shrink-0">
          {(["desktop", "tablet", "phone"] as Device[]).map((d) => (
            <button key={d} onClick={() => setDevice(d)}
              className={`p-2 rounded-lg transition-all ${device === d ? "bg-purple-500/30 text-purple-300" : "text-gray-500 hover:text-white"}`}>
              {DeviceIcon[d]}
            </button>
          ))}
        </div>

        <div className="flex items-center gap-1 sm:gap-1.5 shrink-0">
          {generating && (
            <button onClick={stopRun} disabled={stopping}
              className="flex items-center gap-1.5 px-2 sm:px-3 py-1.5 rounded-xl text-xs font-semibold border border-red-500/30 bg-red-500/10 text-red-300 hover:bg-red-500/20 transition-all disabled:opacity-40 disabled:cursor-not-allowed">
              {stopping ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Square className="w-3.5 h-3.5" />}
              <span className="hidden sm:inline">{stopping ? "Stopping" : "Stop"}</span>
            </button>
          )}

          <div className={`flex items-center gap-1 sm:gap-1.5 px-2 sm:px-3 py-1.5 rounded-xl border text-xs font-bold ${
            credits < EDIT_COST ? "bg-red-500/10 border-red-500/20 text-red-400"
            : credits < 20 ? "bg-amber-500/10 border-amber-500/20 text-amber-400"
            : "bg-purple-500/10 border-purple-500/20 text-purple-300"
          }`}>
            <Zap className="w-3.5 h-3.5" /><span>{credits}</span>
            <RefillCountdown credits={credits} refill={refill} onElapsed={fetchCredits} className="hidden sm:inline font-medium whitespace-nowrap" />
          </div>

          <button onClick={() => setShowPreview((v) => !v)}
            className="lg:hidden flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-semibold border border-white/10 text-gray-400 hover:text-white transition-all">
            {showPreview ? <Code2 className="w-3.5 h-3.5" /> : <Eye className="w-3.5 h-3.5" />}
          </button>

          <button onClick={() => setShowCode((v) => !v)}
            className={`hidden lg:flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-semibold transition-all border ${
              showCode ? "bg-purple-500/20 border-purple-500/30 text-purple-300" : "border-white/10 text-gray-400 hover:text-white hover:border-white/20"
            }`}>
            <Code2 className="w-3.5 h-3.5" /><span>Code</span>
          </button>

          <button onClick={copyCode} disabled={!project.current_code}
            className="hidden sm:flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-semibold border border-white/10 text-gray-400 hover:text-white hover:border-white/20 transition-all disabled:opacity-30">
            {copied ? <Check className="w-3.5 h-3.5 text-green-400" /> : <Copy className="w-3.5 h-3.5" />}
          </button>

          <button onClick={downloadCode} disabled={!project.current_code}
            className="hidden sm:flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-semibold border border-white/10 text-gray-400 hover:text-white hover:border-white/20 transition-all disabled:opacity-30">
            <Download className="w-3.5 h-3.5" />
          </button>

          <button onClick={saveCode} disabled={saving || !project.current_code}
            className="flex items-center gap-1.5 px-2 sm:px-3 py-1.5 rounded-xl text-xs font-semibold border border-white/10 text-gray-400 hover:text-white hover:border-white/20 transition-all disabled:opacity-30">
            {saving ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Save className="w-3.5 h-3.5" />}
            <span className="hidden sm:inline">Save</span>
          </button>

          <button onClick={() => navigate(`/editor/${project.id}`)}
            disabled={!project.current_code}
            className="flex items-center gap-1.5 px-2 sm:px-3 py-1.5 rounded-xl text-xs font-bold border border-indigo-500/40 bg-indigo-500/10 text-indigo-300 hover:bg-indigo-500/20 transition-all disabled:opacity-30">
            <svg className="w-3.5 h-3.5" fill="none" viewBox="0 0 24 24" stroke="currentColor">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M4 6h16M4 12h16M4 18h16" />
            </svg>
            <span className="hidden sm:inline">Drag & Drop</span>
          </button>

          <button onClick={togglePublish} disabled={publishing || !project.current_code}
            className={`flex items-center gap-1.5 px-2 sm:px-3 py-1.5 rounded-xl text-xs font-bold transition-all disabled:opacity-30 ${
              project.isPublished
                ? "bg-green-500/20 border border-green-500/30 text-green-400 hover:bg-red-500/10 hover:border-red-500/30 hover:text-red-400"
                : "bg-purple-600/30 border border-purple-500/40 text-purple-300 hover:bg-purple-600/50"
            }`}>
            {publishing ? <Loader2 className="w-3.5 h-3.5 animate-spin" />
              : project.isPublished ? <Globe className="w-3.5 h-3.5" /> : <GlobeLock className="w-3.5 h-3.5" />}
            <span className="hidden sm:inline">{project.isPublished ? "Published" : "Publish"}</span>
          </button>
        </div>
      </div>

      {/* Main Layout */}
      <div className="flex flex-1 overflow-hidden">

        <div className="hidden lg:flex w-80 shrink-0 border-r border-white/5 flex-col bg-black/20">
          <SidebarPanel {...sidebarProps} />
        </div>

        <div className="flex-1 flex flex-col overflow-hidden bg-[#050505]">

          {!showPreview && (
            <div className="flex flex-col flex-1 overflow-hidden lg:hidden bg-[#0a0a0f]">
              <SidebarPanel {...sidebarProps} />
            </div>
          )}

          <div className={`flex-col flex-1 overflow-hidden ${!showPreview ? "hidden lg:flex" : "flex"}`}>
            <div className="h-10 border-b border-white/5 flex items-center justify-between px-4 shrink-0">
              <div className="flex items-center gap-2 text-xs text-gray-500">
                <Eye className="w-3.5 h-3.5" />
                {showCode ? "Source Code" : "Live Preview"}
              </div>
              <div className="flex items-center gap-2">
                <div className="flex md:hidden items-center gap-1">
                  {(["desktop", "tablet", "phone"] as Device[]).map((d) => (
                    <button key={d} onClick={() => setDevice(d)}
                      className={`p-1.5 rounded-lg transition-all ${device === d ? "bg-purple-500/30 text-purple-300" : "text-gray-500 hover:text-white"}`}>
                      {DeviceIcon[d]}
                    </button>
                  ))}
                </div>
                {project.current_code && (
                  <button onClick={() => fetchProject(true)}
                    className="p-1.5 rounded-lg hover:bg-white/5 text-gray-500 hover:text-white transition-colors">
                    <RefreshCw className="w-3.5 h-3.5" />
                  </button>
                )}
              </div>
            </div>

            <div className="flex-1 overflow-auto flex items-start justify-center p-2 sm:p-4 bg-[#060606]">
              {showCode && project.current_code ? (
                <div className="w-full h-full">
                  <pre className="text-xs text-gray-300 bg-black/40 border border-white/5 rounded-2xl p-4 sm:p-6 overflow-auto h-full whitespace-pre-wrap font-mono leading-relaxed" style={{ scrollbarWidth: "thin" }}>
                    {project.current_code}
                  </pre>
                </div>
              ) : showFrames ? (
                <div className="relative transition-all duration-500 h-full rounded-2xl overflow-hidden border border-white/5 shadow-2xl bg-white"
                  style={{ width: DEVICE_WIDTH[device], maxWidth: "100%" }}>
                  {project.current_code && (
                    <iframe
                      key={project.current_version_index ?? "initial"}
                      srcDoc={withPreviewLinkGuard(project.current_code)}
                      onLoad={onFinalFrameLoad}
                      title="Preview"
                      className="absolute inset-0 w-full h-full border-none"
                      sandbox="allow-scripts allow-same-origin allow-forms allow-popups allow-downloads"
                    />
                  )}
                  {/* Streaming frame: written with document.write while a run is building */}
                  <iframe
                    ref={streamFrameCallback}
                    title="Live generation"
                    className={`absolute inset-0 w-full h-full border-none bg-white ${streamVisible ? "" : "invisible"}`}
                    sandbox="allow-scripts allow-same-origin allow-forms allow-popups allow-downloads"
                  />
                  {generating && phase !== "writing" && (
                    <div className="absolute top-3 left-1/2 -translate-x-1/2 flex items-center gap-2 text-xs text-purple-200 bg-black/70 backdrop-blur-xl border border-purple-500/30 rounded-full px-3 py-1.5">
                      <Loader2 className="w-3 h-3 animate-spin" /><span>{runText}</span>
                    </div>
                  )}
                </div>
              ) : generating || runStatus === null ? (
                <GeneratingPanel label={runText} />
              ) : runFailed ? (
                <div className="flex flex-col items-center justify-center h-full text-gray-600 gap-4 p-8">
                  <div className="w-14 h-14 rounded-2xl bg-red-500/10 border border-red-500/20 flex items-center justify-center">
                    <AlertTriangle className="w-6 h-6 text-red-400" />
                  </div>
                  <p className="text-sm text-gray-400">
                    {outcome === "stopped" ? "Generation stopped." : "Generation failed."} Your credits have been refunded.
                  </p>
                  <button onClick={() => navigate("/")}
                    className="px-4 py-2 rounded-xl text-xs font-semibold bg-purple-600 hover:bg-purple-500 text-white transition-colors">
                    Try again
                  </button>
                </div>
              ) : (
                <div className="flex flex-col items-center justify-center h-full text-gray-600 gap-3">
                  <Code2 className="w-12 h-12" />
                  <p className="text-sm">No code generated yet.</p>
                </div>
              )}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};

export default Builder;