import { Search, Sparkles } from "lucide-react";
import { useEffect, useState } from "react";
import { api, type Decision, type Stats } from "../api";
import type { Navigate } from "../App";
import { Button, Card, EmptyState, ErrorBox, PageHeader, SourceBadge, Stat, inputClass } from "../components/ui";

const EXAMPLES = [
  "Why did we move from MongoDB to PostgreSQL?",
  "Why was the Pulse launch delayed?",
  "Who should I ask about security?",
  "What did customers complain about most, and did we fix it?",
];

export default function HomePage({ navigate }: { navigate: Navigate }) {
  const [stats, setStats] = useState<Stats | null>(null);
  const [decisions, setDecisions] = useState<Decision[]>([]);
  const [question, setQuestion] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const refresh = () => {
    api.stats().then((s) => { setStats(s); setError(null); }).catch((e) => setError(e.message));
    api.decisions().then((d) => setDecisions(d.slice(-5).reverse())).catch(() => undefined);
  };

  useEffect(() => {
    refresh();
    const t = setInterval(refresh, 5000); // keeps counts live while documents are processing
    return () => clearInterval(t);
  }, []);

  const loadDemo = async () => {
    setLoading(true);
    setError(null);
    try {
      await api.loadDemo();
      refresh();
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setLoading(false);
    }
  };

  const empty = stats && stats.documents === 0 && stats.processing === 0;

  return (
    <div className="mx-auto max-w-6xl">
      <PageHeader
        title="Your organisation's living memory"
        subtitle="Meetings, emails, chats and documents in one searchable memory that remembers decisions and why they were made."
      />
      <ErrorBox error={error} />

      <Card className="mb-6">
        <form
          className="flex gap-3"
          onSubmit={(e) => {
            e.preventDefault();
            if (question.trim()) navigate("ask", question.trim());
          }}
        >
          <div className="relative flex-1">
            <Search className="absolute left-3 top-2.5 h-4 w-4 text-slate-500" />
            <input
              className={`${inputClass} pl-9`}
              placeholder="Ask anything your organisation knows…"
              value={question}
              onChange={(e) => setQuestion(e.target.value)}
            />
          </div>
          <Button type="submit">Ask</Button>
        </form>
        <div className="mt-3 flex flex-wrap gap-2">
          {EXAMPLES.map((q) => (
            <button key={q} onClick={() => navigate("ask", q)}
              className="rounded-full border border-slate-700 px-3 py-1 text-xs text-slate-300 hover:border-indigo-400">
              {q}
            </button>
          ))}
        </div>
      </Card>

      {empty ? (
        <div className="space-y-6">
          <EmptyState
            title="Memory is empty"
            hint="Load the demo company (19 meetings, emails, chats and reports) or upload your own files in the Library."
            action={<Button onClick={loadDemo} loading={loading}><Sparkles className="h-4 w-4" /> Load demo data</Button>}
          />
          <Card>
            <h2 className="mb-3 font-medium text-white">Getting started</h2>
            <div className="grid gap-4 text-sm md:grid-cols-3">
              <div className="rounded-lg border border-slate-800 bg-slate-950/60 p-4">
                <p className="text-xs font-medium uppercase tracking-wide text-indigo-300">Step 1</p>
                <p className="mt-1 font-medium text-white">Load data</p>
                <p className="mt-1 text-xs text-slate-400">Click Load demo data above or upload your own documents in the Library.</p>
              </div>
              <div className="rounded-lg border border-slate-800 bg-slate-950/60 p-4">
                <p className="text-xs font-medium uppercase tracking-wide text-indigo-300">Step 2</p>
                <p className="mt-1 font-medium text-white">Ask a question</p>
                <p className="mt-1 text-xs text-slate-400">Use Ask Memory or click an example question above to get cited answers.</p>
              </div>
              <div className="rounded-lg border border-slate-800 bg-slate-950/60 p-4">
                <p className="text-xs font-medium uppercase tracking-wide text-indigo-300">Step 3</p>
                <p className="mt-1 font-medium text-white">Explore graph & timeline</p>
                <p className="mt-1 text-xs text-slate-400">See how people, projects and decisions connect and evolve over time.</p>
              </div>
            </div>
          </Card>
        </div>
      ) : (
        <>
          <div className="mb-6 grid grid-cols-2 gap-4 md:grid-cols-4">
            <Stat label="Documents in memory" value={stats?.documents ?? "–"}
              hint={stats?.processing ? `${stats.processing} still processing…` : undefined} />
            <Stat label="Decisions captured" value={stats?.decisions ?? "–"} />
            <Stat label="Questions answered" value={stats?.queries ?? "–"} />
            <Stat label="Avg answer time" value={stats ? `${(stats.avg_latency_ms / 1000).toFixed(1)}s` : "–"} />
          </div>
          <div className="grid gap-6 md:grid-cols-2">
            <Card>
              <h2 className="mb-3 font-medium text-white">Latest decisions</h2>
              {decisions.length === 0 && <p className="text-sm text-slate-400">No decisions captured yet.</p>}
              <ul className="space-y-3">
                {decisions.map((d) => (
                  <li key={d.id} className="text-sm">
                    <p className="text-slate-100">{d.title}</p>
                    <p className="text-xs text-slate-500">{d.decision_date ?? "undated"} · {d.owner ?? "unknown owner"}</p>
                  </li>
                ))}
              </ul>
              <Button variant="ghost" className="mt-3 px-0" onClick={() => navigate("timeline")}>Open timeline →</Button>
            </Card>
            <Card>
              <h2 className="mb-3 font-medium text-white">What's in memory</h2>
              <div className="flex flex-wrap gap-2">
                {stats?.by_source.map((s) => (
                  <span key={s.source_type} className="flex items-center gap-2 text-sm">
                    <SourceBadge type={s.source_type} /> {s.n}
                  </span>
                ))}
              </div>
              <p className="mt-4 text-sm text-slate-400">Projects: {stats?.projects.join(", ") || "none yet"}</p>
              <Button variant="ghost" className="mt-3 px-0" onClick={() => navigate("graph")}>Explore the knowledge graph →</Button>
            </Card>
          </div>
        </>
      )}
    </div>
  );
}
