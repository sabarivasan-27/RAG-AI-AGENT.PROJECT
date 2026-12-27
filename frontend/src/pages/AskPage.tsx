import { Check, Copy, FileText, Mic, MicOff, Plus, Send, ThumbsDown, ThumbsUp } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import Markdown from "react-markdown";
import { api, type AskResult } from "../api";
import {
  Button,
  Card,
  ErrorBox,
  PageHeader,
  Select,
  Spinner,
  SuggestionChip,
  Tag,
} from "../components/ui";

interface SpeechRecognitionLike {
  lang: string;
  interimResults: boolean;
  onresult: ((e: { results: ArrayLike<ArrayLike<{ transcript: string }>> }) => void) | null;
  onend: (() => void) | null;
  onerror: (() => void) | null;
  start: () => void;
  stop: () => void;
}

type SpeechRecognitionCtor = new () => SpeechRecognitionLike;

function getSpeechRecognition(): SpeechRecognitionCtor | null {
  const w = window as unknown as {
    SpeechRecognition?: SpeechRecognitionCtor;
    webkitSpeechRecognition?: SpeechRecognitionCtor;
  };
  return w.SpeechRecognition ?? w.webkitSpeechRecognition ?? null;
}

function linkCitations(text: string): string {
  return text.replace(/\[(\d+)\](?!\()/g, "[[$1]](#cite-$1)");
}

interface Message {
  role: "user" | "assistant";
  content: string;
  result?: AskResult;
}

const MODES = [
  { id: "mix", label: "Smart (graph + text)" },
  { id: "hybrid", label: "Graph only" },
  { id: "naive", label: "Text search only" },
];

export default function AskPage({ initialQuestion }: { initialQuestion?: string }) {
  const [messages, setMessages] = useState<Message[]>([]);
  const [input, setInput] = useState("");
  const [mode, setMode] = useState("mix");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [lastQuestion, setLastQuestion] = useState<string | null>(null);
  const [selected, setSelected] = useState<AskResult | null>(null);
  const [highlightedRef, setHighlightedRef] = useState<string | null>(null);
  const [copiedIdx, setCopiedIdx] = useState<number | null>(null);
  const [feedback, setFeedback] = useState<Record<number, "like" | "dislike">>({});
  const [listening, setListening] = useState(false);
  const [expandedRefs, setExpandedRefs] = useState<Set<string>>(new Set());
  const asked = useRef(false);
  const bottom = useRef<HTMLDivElement>(null);
  const sourceRefs = useRef<Record<string, HTMLDivElement | null>>({});
  const highlightTimer = useRef<number | null>(null);
  const recognitionRef = useRef<SpeechRecognitionLike | null>(null);
  const speechSupported = typeof window !== "undefined" && getSpeechRecognition() !== null;

  const focusSource = (refId: string) => {
    setHighlightedRef(refId);
    if (highlightTimer.current) window.clearTimeout(highlightTimer.current);
    highlightTimer.current = window.setTimeout(() => setHighlightedRef(null), 2000);
    window.requestAnimationFrame(() => {
      sourceRefs.current[refId]?.scrollIntoView({ behavior: "smooth", block: "nearest" });
    });
  };

  const copyAnswer = async (idx: number, text: string) => {
    try {
      await navigator.clipboard.writeText(text);
      setCopiedIdx(idx);
      window.setTimeout(() => setCopiedIdx((cur) => (cur === idx ? null : cur)), 2000);
    } catch {
      /* clipboard unavailable */
    }
  };

  const toggleVoice = () => {
    if (listening) {
      recognitionRef.current?.stop();
      setListening(false);
      return;
    }
    const Ctor = getSpeechRecognition();
    if (!Ctor) return;
    const rec = new Ctor();
    rec.lang = "en-US";
    rec.interimResults = false;
    rec.onresult = (e) => {
      const transcript = e.results[0]?.[0]?.transcript ?? "";
      if (transcript) setInput((prev) => (prev ? `${prev} ${transcript}` : transcript));
    };
    rec.onend = () => setListening(false);
    rec.onerror = () => setListening(false);
    recognitionRef.current = rec;
    setListening(true);
    rec.start();
  };

  const newChat = () => {
    setMessages([]);
    setSelected(null);
    setError(null);
    setHighlightedRef(null);
    setLastQuestion(null);
  };

  const send = async (question: string, isRetry = false) => {
    if (question.trim().length < 2 || loading) return;
    const baseMessages = isRetry && messages[messages.length - 1]?.role === "user"
      ? messages.slice(0, -1)
      : messages;
    const history = baseMessages.map((m) => ({ role: m.role, content: m.content })).slice(-6);
    if (!isRetry) {
      setMessages((m) => [...m, { role: "user", content: question }]);
    }
    setLastQuestion(question);
    setInput("");
    setLoading(true);
    setError(null);
    try {
      const result = await api.ask(question, mode, history);
      setMessages((m) => [...m, { role: "assistant", content: result.answer, result }]);
      setSelected(result);
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    if (initialQuestion && !asked.current) {
      asked.current = true;
      send(initialQuestion);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [initialQuestion]);

  useEffect(() => {
    bottom.current?.scrollIntoView({ behavior: "smooth" });
  }, [messages, loading]);

  return (
    <div className="grid gap-6 lg:grid-cols-[1fr_340px]">
      <div className="flex min-h-[calc(100vh-3rem)] flex-col lg:h-[calc(100vh-3rem)]">
        <PageHeader
          title="Ask Memory"
          subtitle="Answers come only from your organisation's documents, with cited sources."
          action={
            <div className="flex items-center gap-2">
              {messages.length > 0 && (
                <Button variant="secondary" onClick={newChat}>
                  <Plus className="h-4 w-4" strokeWidth={1.5} />
                  New chat
                </Button>
              )}
              <Select
                aria-label="Search mode"
                className="w-auto"
                value={mode}
                onChange={(e) => setMode(e.target.value)}
              >
                {MODES.map((m) => (
                  <option key={m.id} value={m.id}>
                    {m.label}
                  </option>
                ))}
              </Select>
            </div>
          }
        />

        <div className="flex-1 space-y-4 overflow-y-auto pr-1">
          {messages.length === 0 && (
            <Card className="p-4">
              <p className="text-[13px] text-[var(--text-muted)]">
                Try asking: “Why did we choose Razorpay?” or “What changed about the launch date?”
              </p>
            </Card>
          )}

          {messages.map((m, i) => (
            <div key={i} className={m.role === "user" ? "flex justify-end" : ""}>
              {m.role === "user" ? (
                <div className="max-w-xl rounded-2xl bg-[var(--surface-hover)] px-4 py-2.5 text-[14px] text-[var(--text)]">
                  {m.content}
                </div>
              ) : (
                <div
                  className="cursor-pointer py-1"
                  onClick={() => m.result && setSelected(m.result)}
                >
                  <div className="prose-answer text-[14px] text-[var(--text)]">
                    <Markdown
                      components={{
                        a: ({ href, children }) => {
                          if (href?.startsWith("#cite-")) {
                            const refId = href.slice(6);
                            return (
                              <button
                                type="button"
                                onClick={(e) => {
                                  e.stopPropagation();
                                  if (m.result) setSelected(m.result);
                                  focusSource(refId);
                                }}
                                className="mx-0.5 inline-flex h-[18px] min-w-[18px] -translate-y-[1px] items-center justify-center rounded-full border border-[rgba(37,99,235,0.28)] bg-[rgba(37,99,235,0.12)] px-1.5 text-[11px] font-semibold leading-none tabular-nums text-[#1D4ED8] shadow-[0_1px_4px_rgba(37,99,235,0.12)] backdrop-blur-md transition-all duration-150 hover:-translate-y-[1.5px] hover:border-[rgba(37,99,235,0.45)] hover:bg-[rgba(37,99,235,0.20)] hover:shadow-[0_3px_10px_rgba(37,99,235,0.20)]"
                              >
                                {refId}
                              </button>
                            );
                          }
                          return (
                            <a href={href} target="_blank" rel="noreferrer" className="text-[var(--focus)] underline">
                              {children}
                            </a>
                          );
                        },
                      }}
                    >
                      {linkCitations(m.content)}
                    </Markdown>
                  </div>

                  <div className="mt-3 flex flex-wrap items-center justify-between gap-2 pt-1">
                    {m.result ? (
                      <p className="text-[12px] text-[var(--text-muted)]">
                        {m.result.references.length} sources · {(m.result.latency_ms / 1000).toFixed(1)}s · mode{" "}
                        {m.result.mode}
                      </p>
                    ) : (
                      <span />
                    )}
                    <div
                      className="inline-flex items-center gap-1 rounded-full border border-[rgba(24,24,27,0.10)] bg-[rgba(252,251,248,0.88)] p-1 shadow-[0_2px_8px_rgba(24,24,27,0.04)] backdrop-blur-sm"
                      onClick={(e) => e.stopPropagation()}
                    >
                      <button
                        type="button"
                        aria-label="Like response"
                        title="Like response"
                        aria-pressed={feedback[i] === "like"}
                        onClick={() =>
                          setFeedback((prev) => {
                            const next = { ...prev };
                            if (next[i] === "like") delete next[i];
                            else next[i] = "like";
                            return next;
                          })
                        }
                        className={`inline-flex h-7 items-center gap-1.5 rounded-full border px-2.5 text-[12px] font-medium transition-all ${
                          feedback[i] === "like"
                            ? "border-transparent bg-[var(--accent)] text-[var(--accent-text)]"
                            : "border-transparent text-[var(--text-muted)] hover:bg-[var(--accent)] hover:text-[var(--accent-text)]"
                        }`}
                      >
                        <ThumbsUp
                          className="h-3.5 w-3.5"
                          strokeWidth={1.75}
                          fill={feedback[i] === "like" ? "currentColor" : "none"}
                        />
                        {feedback[i] === "like" && <span>Liked</span>}
                      </button>

                      <button
                        type="button"
                        aria-label="Dislike response"
                        title="Dislike response"
                        aria-pressed={feedback[i] === "dislike"}
                        onClick={() =>
                          setFeedback((prev) => {
                            const next = { ...prev };
                            if (next[i] === "dislike") delete next[i];
                            else next[i] = "dislike";
                            return next;
                          })
                        }
                        className={`inline-flex h-7 items-center gap-1.5 rounded-full border px-2.5 text-[12px] font-medium transition-all ${
                          feedback[i] === "dislike"
                            ? "border-transparent bg-[var(--accent)] text-[var(--accent-text)]"
                            : "border-transparent text-[var(--text-muted)] hover:bg-[var(--accent)] hover:text-[var(--accent-text)]"
                        }`}
                      >
                        <ThumbsDown
                          className="h-3.5 w-3.5"
                          strokeWidth={1.75}
                          fill={feedback[i] === "dislike" ? "currentColor" : "none"}
                        />
                        {feedback[i] === "dislike" && <span>Disliked</span>}
                      </button>

                      <span className="mx-0.5 h-3.5 w-px bg-[var(--border)]" aria-hidden="true" />

                      <button
                        type="button"
                        aria-label="Copy response"
                        title="Copy response"
                        onClick={() => copyAnswer(i, m.content)}
                        className={`inline-flex h-7 items-center gap-1.5 rounded-full border px-2.5 text-[12px] font-medium transition-all ${
                          copiedIdx === i
                            ? "border-transparent bg-[var(--accent)] text-[var(--accent-text)]"
                            : "border-transparent text-[var(--text-muted)] hover:bg-[var(--accent)] hover:text-[var(--accent-text)]"
                        }`}
                      >
                        {copiedIdx === i ? (
                          <Check className="h-3.5 w-3.5" strokeWidth={1.85} />
                        ) : (
                          <Copy className="h-3.5 w-3.5" strokeWidth={1.75} />
                        )}
                        <span>{copiedIdx === i ? "Copied" : "Copy"}</span>
                      </button>
                    </div>
                  </div>

                  {m.result && m.result.entities.length > 0 && (
                    <div className="mt-3 flex flex-wrap gap-2">
                      {m.result.entities.slice(0, 3).map((e) => {
                        const followUp = `Tell me more about ${e.name}`;
                        return (
                          <SuggestionChip
                            key={e.name}
                            onClick={(ev) => {
                              ev.stopPropagation();
                              send(followUp);
                            }}
                          >
                            {followUp}
                          </SuggestionChip>
                        );
                      })}
                    </div>
                  )}
                </div>
              )}
            </div>
          ))}

          {loading && <Spinner label="Searching memory…" />}
          <ErrorBox
            error={error}
            onRetry={lastQuestion ? () => send(lastQuestion, true) : undefined}
          />
          <div ref={bottom} />
        </div>

        <form
          className="sticky bottom-4 z-20 mt-4 flex items-center gap-2 rounded-full border border-[var(--glass-border)] bg-[var(--glass-bg)] px-3 py-1.5 backdrop-blur-md transition-colors focus-within:border-[var(--border-strong)]"
          onSubmit={(e) => {
            e.preventDefault();
            send(input);
          }}
        >
          <textarea
            rows={1}
            className="max-h-28 min-h-[36px] flex-1 resize-none bg-transparent px-2 py-1.5 text-[14px] text-[var(--text)] placeholder:text-[var(--text-muted)] outline-none focus:outline-none focus-visible:outline-none"
            placeholder="Ask a question… (Enter to send, Shift+Enter for new line)"
            value={input}
            onChange={(e) => setInput(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === "Enter" && !e.shiftKey) {
                e.preventDefault();
                send(input);
              }
            }}
          />
          {speechSupported && (
            <Button
              type="button"
              variant="ghost"
              size="sm"
              className="rounded-full"
              onClick={toggleVoice}
              aria-label={listening ? "Stop voice input" : "Ask by voice"}
              title={listening ? "Stop voice input" : "Ask by voice"}
            >
              {listening ? (
                <MicOff className="h-4 w-4 text-[var(--danger)]" strokeWidth={1.5} />
              ) : (
                <Mic className="h-4 w-4" strokeWidth={1.5} />
              )}
            </Button>
          )}
          <Button type="submit" variant="primary" className="rounded-full px-4" loading={loading} aria-label="Send question">
            <Send className="h-4 w-4" strokeWidth={1.5} />
            Ask
          </Button>
        </form>
      </div>

      <aside className="space-y-3.5 pr-1.5 lg:sticky lg:top-6 lg:h-[85vh] lg:overflow-y-auto">
        <h2 className="font-display text-[20px] font-medium leading-[1.3] text-[var(--text)]">Sources</h2>
        {!selected && (
          <p className="text-[13px] leading-[1.4] text-[var(--text-muted)]">
            Sources for the selected answer appear here.
          </p>
        )}
        {selected?.references.map((r) => {
          const isExpanded = expandedRefs.has(r.reference_id);
          return (
            <div
              key={r.reference_id}
              ref={(el) => {
                sourceRefs.current[r.reference_id] = el;
              }}
            >
              <Card
                className={`group cursor-pointer rounded-[12px] border-[rgba(24,24,27,0.10)] bg-[rgba(252,251,248,0.82)] p-3.5 backdrop-blur-md shadow-[0_2px_8px_rgba(24,24,27,0.04),0_1px_2px_rgba(24,24,27,0.03)] transition-all duration-150 hover:-translate-y-[1px] hover:border-[rgba(24,24,27,0.20)] hover:bg-[rgba(252,251,248,0.96)] hover:shadow-[0_8px_20px_rgba(24,24,27,0.07),0_2px_6px_rgba(24,24,27,0.04)] ${
                  highlightedRef === r.reference_id
                    ? "border-[rgba(37,99,235,0.45)] ring-2 ring-[rgba(37,99,235,0.12)] shadow-[0_8px_24px_rgba(37,99,235,0.08)]"
                    : ""
                }`}
                onClick={() =>
                  setExpandedRefs((prev) => {
                    const next = new Set(prev);
                    if (next.has(r.reference_id)) next.delete(r.reference_id);
                    else next.add(r.reference_id);
                    return next;
                  })
                }
              >
                <div className="flex items-center justify-between gap-2">
                  <div className="flex min-w-0 items-center gap-2">
                    <span className="inline-flex h-5 min-w-[24px] shrink-0 items-center justify-center rounded-full border border-[rgba(24,24,27,0.10)] bg-[rgba(24,24,27,0.04)] px-1.5 text-[11px] font-semibold tabular-nums text-[var(--text)]">
                      {r.reference_id}
                    </span>
                    <FileText className="h-3.5 w-3.5 shrink-0 text-[var(--text-muted)]" strokeWidth={1.6} />
                    <span className="truncate text-[13px] font-semibold text-[var(--text)]">
                      {r.file_path}
                    </span>
                  </div>
                  <span className="shrink-0 rounded-full border border-[rgba(24,24,27,0.08)] bg-[rgba(24,24,27,0.03)] px-2 py-0.5 text-[11px] font-medium text-[var(--text-muted)] transition-colors group-hover:border-[rgba(24,24,27,0.15)] group-hover:text-[var(--text)]">
                    {isExpanded ? "Less" : "More"}
                  </span>
                </div>
                {selected.chunks
                  .filter((c) => c.file_path === r.file_path)
                  .slice(0, 1)
                  .map((c, i) => (
                    <p
                      key={i}
                      className={`mt-2.5 border-t border-[rgba(24,24,27,0.07)] pt-2.5 text-[12.5px] leading-[1.55] text-[var(--text-muted)] ${
                        isExpanded ? "whitespace-pre-wrap" : "line-clamp-4"
                      }`}
                    >
                      {c.content}
                    </p>
                  ))}
              </Card>
            </div>
          );
        })}
        {selected && selected.entities.length > 0 && (
          <div className="pt-2">
            <h2 className="font-display mb-2 text-[20px] font-medium leading-[1.3] text-[var(--text)]">Related people & topics</h2>
            <div className="flex flex-wrap gap-1.5">
              {selected.entities.map((e) => (
                <span key={e.name} title={e.description}>
                  <Tag type="neutral">{e.name}</Tag>
                </span>
              ))}
            </div>
          </div>
        )}
      </aside>
    </div>
  );
}
