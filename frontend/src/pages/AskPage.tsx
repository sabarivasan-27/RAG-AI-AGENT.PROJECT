import { Check, Copy, FileText, Mic, MicOff, Plus, Send } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import Markdown from "react-markdown";
import { api, type AskResult } from "../api";
import { Button, Card, ErrorBox, PageHeader, Spinner, inputClass } from "../components/ui";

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
    if (question.trim().length < 3 || loading) return;
    const history = messages.map((m) => ({ role: m.role, content: m.content })).slice(-6);
    setMessages((m) => [...m, { role: "user", content: question }]);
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
    <div className="mx-auto grid max-w-7xl gap-6 lg:grid-cols-[1fr_360px]">
      <div className="flex min-h-[80vh] flex-col">
        <PageHeader
          title="Ask Memory"
          subtitle="Answers come only from your organisation's documents, with sources."
          action={
            <div className="flex items-center gap-2">
              {messages.length > 0 && (
                <Button variant="secondary" onClick={newChat}>
                  <Plus className="h-4 w-4" /> New chat
                </Button>
              )}
              <select className={`${inputClass} w-auto`} value={mode} onChange={(e) => setMode(e.target.value)}>
                {MODES.map((m) => <option key={m.id} value={m.id}>{m.label}</option>)}
              </select>
            </div>
          }
        />
        <div className="flex-1 space-y-4 overflow-y-auto">
          {messages.length === 0 && (
            <p className="text-sm text-slate-400">Try: "Why did we choose Razorpay?" or "What changed about the launch date?"</p>
          )}
          {messages.map((m, i) => (
            <div key={i} className={m.role === "user" ? "flex justify-end" : ""}>
              {m.role === "user" ? (
                <div className="max-w-xl rounded-2xl bg-indigo-500 px-4 py-2 text-sm text-white">{m.content}</div>
              ) : (
                <Card className="cursor-pointer hover:border-slate-700">
                  <div className="prose-answer text-sm text-slate-200" onClick={() => m.result && setSelected(m.result)}>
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
                                className="mx-0.5 inline-flex items-center rounded-full bg-indigo-500/20 px-1.5 py-0.5 text-xs font-medium text-indigo-300 hover:bg-indigo-500/30"
                              >
                                {children}
                              </button>
                            );
                          }
                          return (
                            <a href={href} target="_blank" rel="noreferrer" className="text-indigo-300 underline">
                              {children}
                            </a>
                          );
                        },
                      }}
                    >
                      {linkCitations(m.content)}
                    </Markdown>
                  </div>
                  <div className="mt-3 flex flex-wrap items-center justify-between gap-2">
                    {m.result ? (
                      <p className="text-xs text-slate-500">
                        {m.result.references.length} sources · {(m.result.latency_ms / 1000).toFixed(1)}s · mode {m.result.mode}
                      </p>
                    ) : <span />}
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        copyAnswer(i, m.content);
                      }}
                      className="inline-flex items-center gap-1 rounded-md border border-slate-700 px-2 py-1 text-xs text-slate-300 hover:border-slate-500 hover:text-white"
                    >
                      {copiedIdx === i ? <Check className="h-3.5 w-3.5 text-emerald-400" /> : <Copy className="h-3.5 w-3.5" />}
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
                            className="rounded-full border border-slate-700 px-2.5 py-1 text-xs text-slate-300 hover:border-indigo-400 hover:text-white"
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
          {loading && <Spinner label="Searching memory…" />}
          <ErrorBox error={error} />
          <div ref={bottom} />
        </div>
        <form className="mt-4 flex items-end gap-3" onSubmit={(e) => { e.preventDefault(); send(input); }}>
          <textarea
            rows={1}
            className={`${inputClass} resize-none`}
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
            <Button type="button" variant="secondary" onClick={toggleVoice} title={listening ? "Stop voice input" : "Ask by voice"}>
              {listening ? <MicOff className="h-4 w-4 text-rose-400" /> : <Mic className="h-4 w-4" />}
            </Button>
          )}
          <Button type="submit" loading={loading}><Send className="h-4 w-4" /></Button>
        </form>
      </div>

      <aside className="space-y-4 lg:sticky lg:top-8 lg:h-[85vh] lg:overflow-y-auto">
        <h2 className="font-medium text-white">Sources</h2>
        {!selected && <p className="text-sm text-slate-400">Sources for the selected answer appear here.</p>}
        {selected?.references.map((r) => (
          <div
            key={r.reference_id}
            ref={(el) => { sourceRefs.current[r.reference_id] = el; }}
          >
            <Card className={`p-3 transition-colors ${highlightedRef === r.reference_id ? "border-indigo-400 ring-1 ring-indigo-400" : ""}`}>
              <p className="flex items-center gap-2 text-sm text-slate-100">
                <FileText className="h-4 w-4 text-indigo-300" /> [{r.reference_id}] {r.file_path}
              </p>
              {selected.chunks.filter((c) => c.file_path === r.file_path).slice(0, 1).map((c, i) => (
                <p key={i} className="mt-2 line-clamp-5 text-xs text-slate-400">{c.content}</p>
              ))}
            </Card>
          </div>
        ))}
        {selected && selected.entities.length > 0 && (
          <>
            <h2 className="pt-2 font-medium text-white">Related people & topics</h2>
            <div className="flex flex-wrap gap-2">
              {selected.entities.map((e) => (
                <span key={e.name} title={e.description}
                  className="rounded-full border border-slate-700 px-2 py-0.5 text-xs text-slate-300">
                  {e.name}
                </span>
              ))}
            </div>
          </>
        )}
      </aside>
    </div>
  );
}
