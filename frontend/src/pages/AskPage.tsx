import { FileText, Send } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import Markdown from "react-markdown";
import { api, type AskResult } from "../api";
import { Button, Card, ErrorBox, PageHeader, Spinner, inputClass } from "../components/ui";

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
  const asked = useRef(false);
  const bottom = useRef<HTMLDivElement>(null);

  const send = async (question: string) => {
    if (!question.trim() || loading) return;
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

  useEffect(() => bottom.current?.scrollIntoView({ behavior: "smooth" }), [messages, loading]);

  return (
    <div className="mx-auto grid max-w-7xl gap-6 lg:grid-cols-[1fr_360px]">
      <div className="flex min-h-[80vh] flex-col">
        <PageHeader
          title="Ask Memory"
          subtitle="Answers come only from your organisation's documents, with sources."
          action={
            <select className={`${inputClass} w-auto`} value={mode} onChange={(e) => setMode(e.target.value)}>
              {MODES.map((m) => <option key={m.id} value={m.id}>{m.label}</option>)}
            </select>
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
                <Card className="cursor-pointer hover:border-slate-700" >
                  <div className="prose-answer text-sm text-slate-200" onClick={() => m.result && setSelected(m.result)}>
                    <Markdown>{m.content}</Markdown>
                  </div>
                  {m.result && (
                    <p className="mt-3 text-xs text-slate-500">
                      {m.result.references.length} sources · {(m.result.latency_ms / 1000).toFixed(1)}s · mode {m.result.mode}
                    </p>
                  )}
                </Card>
              )}
            </div>
          ))}
          {loading && <Spinner label="Searching memory…" />}
          <ErrorBox error={error} />
          <div ref={bottom} />
        </div>
        <form className="mt-4 flex gap-3" onSubmit={(e) => { e.preventDefault(); send(input); }}>
          <input className={inputClass} placeholder="Ask a question…" value={input} onChange={(e) => setInput(e.target.value)} />
          <Button type="submit" loading={loading}><Send className="h-4 w-4" /></Button>
        </form>
      </div>

      <aside className="space-y-4 lg:sticky lg:top-8 lg:h-[85vh] lg:overflow-y-auto">
        <h2 className="font-medium text-white">Sources</h2>
        {!selected && <p className="text-sm text-slate-400">Sources for the selected answer appear here.</p>}
        {selected?.references.map((r) => (
          <Card key={r.reference_id} className="p-3">
            <p className="flex items-center gap-2 text-sm text-slate-100">
              <FileText className="h-4 w-4 text-indigo-300" /> [{r.reference_id}] {r.file_path}
            </p>
            {selected.chunks.filter((c) => c.file_path === r.file_path).slice(0, 1).map((c, i) => (
              <p key={i} className="mt-2 line-clamp-5 text-xs text-slate-400">{c.content}</p>
            ))}
          </Card>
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
