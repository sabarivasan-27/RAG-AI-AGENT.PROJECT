import { Check, Copy, FileText, Mic, MicOff, Plus, Send } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import Markdown from "react-markdown";
import { api, type AskResult } from "../api";
import {
  Badge,
  Button,
  Card,
  EmptyState,
  ErrorBanner,
  PageHeader,
  Skeleton,
  inputClass,
} from "../components/ui";
import { sampleAskFallback } from "../sampleFallback";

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

function sourceTypeHint(filePath: string): string {
  const lower = filePath.toLowerCase();
  if (lower.includes("meeting") || lower.includes("retro")) return "meeting";
  if (lower.endsWith(".eml") || lower.includes("email")) return "email";
  if (lower.endsWith(".json") || lower.includes("slack")) return "chat";
  if (lower.includes("report")) return "report";
  if (lower.includes("adr")) return "decision";
  return "doc";
}

function sourceDateHint(filePath: string): string | null {
  const match = filePath.match(/^(\d{4}-\d{2}-\d{2})/);
  return match ? match[1] : null;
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

const SUGGESTED = [
  "Why did we choose Razorpay?",
  "What changed about the Pulse launch date?",
  "Why did we move from MongoDB to PostgreSQL?",
  "Who should I ask about security?",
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
  const [listening, setListening] = useState(false);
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
  };

  const send = async (question: string) => {
    const trimmed = question.trim();
    if (trimmed.length < 3 || loading) return;
    const history = messages.map((m) => ({ role: m.role, content: m.content })).slice(-6);
    setMessages((m) => [...m, { role: "user", content: trimmed }]);
    setInput("");
    setLastQuestion(trimmed);
    setLoading(true);
    setError(null);
    try {
      const result = await api.ask(trimmed, mode, history);
      setMessages((m) => [...m, { role: "assistant", content: result.answer, result }]);
      setSelected(result);
    } catch (e) {
      setError((e as Error).message);
      const fallback = sampleAskFallback(trimmed);
      setMessages((m) => [...m, { role: "assistant", content: fallback.answer, result: fallback }]);
      setSelected(fallback);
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

  useEffect(() => bottom.current?.scrollIntoView({ behavior: "smooth" }), [messages, loading]);

  return (
    <div className="grid gap-6 lg:grid-cols-[1fr_340px]">
      <div className="flex min-h-[78vh] flex-col">
        <PageHeader
          title="Ask Memory"
          subtitle="Answers come from your team's documents, with clickable sources."
          action={
            <div className="flex flex-wrap items-center gap-2">
              {messages.length > 0 && (
                <Button variant="secondary" type="button" onClick={newChat}>
                  <Plus className="h-4 w-4" strokeWidth={1.5} /> New chat
                </Button>
              )}
              <select
                aria-label="Search mode"
                className={`${inputClass} w-auto`}
                value={mode}
                onChange={(e) => setMode(e.target.value)}
              >
                {MODES.map((m) => (
                  <option key={m.id} value={m.id}>
                    {m.label}
                  </option>
                ))}
              </select>
            </div>
          }
        />

        <ErrorBanner
          error={error}
          onRetry={lastQuestion ? () => send(lastQuestion) : undefined}
          fallbackNote="Showing a sample answer from local team notes."
        />

        <div className="flex-1 space-y-4 overflow-y-auto pb-4">
          {messages.length === 0 && (
            <EmptyState
              title="Start a conversation with your team's memory"
              hint="Ask about a past decision, a project trade-off, or who owns a system."
              action={
                <div className="mt-2 flex flex-wrap justify-center gap-2">
                  {SUGGESTED.map((q) => (
                    <button
                      key={q}
                      type="button"
                      onClick={() => send(q)}
                      className="rounded-full border border-[var(--color-border)] bg-[var(--color-bg)] px-3 py-1.5 text-xs text-[var(--color-text)] transition-colors hover:border-[var(--color-accent)] hover:bg-[var(--color-accent-soft)]"
                    >
                      {q}
                    </button>
                  ))}
                </div>
              }
            />
          )}

          {messages.map((m, i) => (
            <div key={i} className={m.role === "user" ? "flex justify-end" : ""}>
              {m.role === "user" ? (
                <div className="max-w-xl rounded-[10px] bg-[var(--color-accent)] px-4 py-2.5 text-sm text-white">
                  {m.content}
                </div>
              ) : (
                <Card
                  className="cursor-pointer transition-colors hover:border-[var(--color-border-strong)]"
                  onClick={() => m.result && setSelected(m.result)}
                >
                  <div className="prose-answer text-sm">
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
                                className="mx-0.5 inline-flex items-center rounded-full border border-[#E9C9BA] bg-[var(--color-accent-soft)] px-2 py-0.5 text-xs font-medium text-[var(--color-accent-text)] hover:border-[var(--color-accent)]"
                              >
                                {children}
                              </button>
                            );
                          }
                          return (
                            <a href={href} target="_blank" rel="noreferrer" className="text-[var(--color-accent-text)] underline">
                              {children}
                            </a>
                          );
                        },
                      }}
                    >
                      {linkCitations(m.content)}
                    </Markdown>
                  </div>

                  {m.result && m.result.references.length > 0 && (
                    <div className="mt-3 flex flex-wrap gap-1.5 border-t border-[var(--color-border)] pt-3">
                      {m.result.references.map((r) => {
                        const kind = sourceTypeHint(r.file_path);
                        const date = sourceDateHint(r.file_path);
                        return (
                          <button
                            key={r.reference_id}
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              if (m.result) setSelected(m.result);
                              focusSource(r.reference_id);
                            }}
                            className="inline-flex items-center gap-1.5 rounded-full border border-[var(--color-border)] bg-[var(--color-bg)] px-2.5 py-1 text-xs text-[var(--color-text)] transition-colors hover:border-[var(--color-accent)] hover:bg-[var(--color-accent-soft)]"
                          >
                            <span className="font-medium text-[var(--color-accent-text)]">[{r.reference_id}]</span>
                            <span className="capitalize text-[var(--color-text-muted)]">{kind}</span>
                            {date && <span className="text-[var(--color-text-muted)]">· {date}</span>}
                          </button>
                        );
                      })}
                    </div>
                  )}

                  <div className="mt-3 flex flex-wrap items-center justify-between gap-2">
                    {m.result ? (
                      <p className="text-xs text-[var(--color-text-muted)]">
                        {m.result.references.length} sources · {(m.result.latency_ms / 1000).toFixed(1)}s · {m.result.mode}
                      </p>
                    ) : (
                      <span />
                    )}
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        copyAnswer(i, m.content);
                      }}
                      className="inline-flex items-center gap-1.5 rounded-[8px] border border-[var(--color-border)] px-2.5 py-1 text-xs text-[var(--color-text-muted)] hover:bg-[var(--color-surface-subtle)] hover:text-[var(--color-text)]"
                    >
                      {copiedIdx === i ? (
                        <Check className="h-3.5 w-3.5 text-[var(--color-success)]" strokeWidth={1.5} />
                      ) : (
                        <Copy className="h-3.5 w-3.5" strokeWidth={1.5} />
                      )}
                      {copiedIdx === i ? "Copied" : "Copy"}
                    </button>
                  </div>

                  {m.result && m.result.entities.length > 0 && (
                    <div className="mt-3 flex flex-wrap gap-2">
                      {m.result.entities.slice(0, 3).map((e) => {
                        const followUp = `Tell me more about ${e.name}`;
                        return (
                          <button
                            key={e.name}
                            type="button"
                            onClick={(ev) => {
                              ev.stopPropagation();
                              send(followUp);
                            }}
                            className="rounded-full border border-[var(--color-border)] bg-[var(--color-surface)] px-2.5 py-1 text-xs text-[var(--color-text-muted)] hover:border-[var(--color-accent)] hover:text-[var(--color-text)]"
                          >
                            {followUp}
                          </button>
                        );
                      })}
                    </div>
                  )}
                </Card>
              )}
            </div>
          ))}

          {loading && (
            <Card>
              <div className="space-y-2.5">
                <Skeleton className="h-4 w-5/6" />
                <Skeleton className="h-4 w-full" />
                <Skeleton className="h-4 w-2/3" />
              </div>
            </Card>
          )}
          <div ref={bottom} />
        </div>

        <form
          className="mt-2 flex items-end gap-3 border-t border-[var(--color-border)] pt-4"
          onSubmit={(e) => {
            e.preventDefault();
            send(input);
          }}
        >
          <textarea
            rows={1}
            aria-label="Ask a question"
            className={`${inputClass} min-h-[44px] resize-none py-2.5`}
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
              variant="secondary"
              className="h-[44px] px-3"
              onClick={toggleVoice}
              title={listening ? "Stop voice input" : "Ask by voice"}
              aria-label={listening ? "Stop voice input" : "Ask by voice"}
            >
              {listening ? (
                <MicOff className="h-4 w-4 text-[var(--color-danger)]" strokeWidth={1.5} />
              ) : (
                <Mic className="h-4 w-4" strokeWidth={1.5} />
              )}
            </Button>
          )}
          <Button type="submit" loading={loading} className="h-[44px] px-5">
            <Send className="h-4 w-4" strokeWidth={1.5} /> Ask
          </Button>
        </form>
      </div>

      <aside className="space-y-4 lg:sticky lg:top-8 lg:h-[82vh] lg:overflow-y-auto">
        <h2 className="font-serif-heading text-lg font-semibold text-[var(--color-text)]">Sources</h2>
        {!selected && (
          <Card>
            <p className="text-sm text-[var(--color-text-muted)]">
              Click any answer or citation chip to inspect its source documents.
            </p>
          </Card>
        )}
        {selected?.references.map((r) => {
          const isHighlighted = highlightedRef === r.reference_id;
          return (
            <div
              key={r.reference_id}
              ref={(el) => {
                sourceRefs.current[r.reference_id] = el;
              }}
            >
              <Card
                className={`p-4 transition-colors ${
                  isHighlighted ? "border-[var(--color-accent)] bg-[var(--color-accent-soft)]/40" : ""
                }`}
              >
                <p className="flex items-center gap-2 text-sm font-medium text-[var(--color-text)]">
                  <FileText className="h-4 w-4 shrink-0 text-[var(--color-accent)]" strokeWidth={1.5} />
                  <span>
                    [{r.reference_id}] {r.file_path}
                  </span>
                </p>
                {selected.chunks
                  .filter((c) => c.file_path === r.file_path)
                  .slice(0, 1)
                  .map((c, i) => (
                    <p key={i} className="mt-2 line-clamp-5 text-xs leading-relaxed text-[var(--color-text-muted)]">
                      {c.content}
                    </p>
                  ))}
              </Card>
            </div>
          );
        })}

        {selected && selected.entities.length > 0 && (
          <Card className="p-4">
            <h3 className="mb-2.5 font-serif-heading text-base font-medium text-[var(--color-text)]">
              Related people &amp; topics
            </h3>
            <div className="flex flex-wrap gap-1.5">
              {selected.entities.map((e) => (
                <span key={e.name} title={e.description}>
                  <Badge>{e.name}</Badge>
                </span>
              ))}
            </div>
          </Card>
        )}
      </aside>
    </div>
  );
}
