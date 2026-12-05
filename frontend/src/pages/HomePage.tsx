import { Search, Sparkles } from "lucide-react";
import { useCallback, useEffect, useRef, useState } from "react";
import { api, type Decision, type Stats } from "../api";
import type { Navigate } from "../App";
import {
  Badge,
  Button,
  Card,
  EmptyState,
  ErrorBanner,
  PageHeader,
  Skeleton,
  SourceBadge,
  StatCard,
  inputClass,
} from "../components/ui";
import { SAMPLE_DECISIONS, SAMPLE_STATS } from "../sampleFallback";

const EXAMPLES = [
  "Why did we move from MongoDB to PostgreSQL?",
  "Why was the Pulse launch delayed?",
  "Who should I ask about security?",
  "What did customers complain about most, and did we fix it?",
];

export default function HomePage({ navigate }: { navigate: Navigate }) {
  const [stats, setStats] = useState<Stats | null>(null);
  const [decisions, setDecisions] = useState<Decision[] | null>(null);
  const [question, setQuestion] = useState("");
  const [loading, setLoading] = useState(true);
  const [demoLoading, setDemoLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const searchRef = useRef<HTMLInputElement>(null);

  const refresh = useCallback(async () => {
    try {
      const [s, d] = await Promise.all([api.stats(), api.decisions()]);
      setStats(s);
      setDecisions(d.slice(-5).reverse());
      setError(null);
    } catch (e) {
      setError((e as Error).message);
      setStats((prev) => prev ?? SAMPLE_STATS);
      setDecisions((prev) => prev ?? SAMPLE_DECISIONS);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    refresh();
    const t = setInterval(refresh, 5000);
    return () => clearInterval(t);
  }, [refresh]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "/" && document.activeElement?.tagName !== "INPUT" && document.activeElement?.tagName !== "TEXTAREA") {
        e.preventDefault();
        searchRef.current?.focus();
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);

  const loadDemo = async () => {
    setDemoLoading(true);
    setError(null);
    try {
      await api.loadDemo();
      await refresh();
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setDemoLoading(false);
    }
  };

  const empty = !loading && !error && stats && stats.documents === 0 && stats.processing === 0;

  return (
    <div>
      <PageHeader
        hero
        title="Ask what your team already knows"
        subtitle="Meetings, emails, and docs in one place, with the reasons behind every decision."
      />

      <ErrorBanner
        error={error}
        onRetry={refresh}
        fallbackNote="Showing sample team memory below so you can still explore."
      />

      {/* Hero Ask Memory card */}
      <Card className="mb-6 p-6">
        <form
          className="flex flex-col gap-3 sm:flex-row"
          onSubmit={(e) => {
            e.preventDefault();
            if (question.trim()) navigate("ask", question.trim());
          }}
        >
          <div className="relative flex-1">
            <Search
              className="pointer-events-none absolute left-3.5 top-3.5 h-5 w-5 text-[var(--color-text-muted)]"
              strokeWidth={1.5}
            />
            <input
              ref={searchRef}
              aria-label="Ask what your team already knows"
              className={`${inputClass} h-12 pl-11 pr-4 text-base`}
              placeholder="Ask about a decision, project, or person… (press /)"
              value={question}
              onChange={(e) => setQuestion(e.target.value)}
            />
          </div>
          <Button type="submit" className="h-12 px-6 text-base">
            Ask
          </Button>
        </form>
        <div className="mt-4 flex flex-wrap items-center gap-2">
          <span className="text-xs font-medium text-[var(--color-text-muted)]">Try asking:</span>
          {EXAMPLES.map((q) => (
            <button
              key={q}
              type="button"
              onClick={() => navigate("ask", q)}
              className="rounded-full border border-[var(--color-border)] bg-[var(--color-bg)] px-3 py-1.5 text-xs text-[var(--color-text)] transition-colors hover:border-[var(--color-accent)] hover:bg-[var(--color-accent-soft)]"
            >
              {q}
            </button>
          ))}
        </div>
      </Card>

      {empty ? (
        <div className="space-y-6">
          <EmptyState
            title="Add your first project"
            hint="Upload a meeting transcript and the decisions show up here. Or load the sample company (19 meetings, emails, chats, and reports)."
            action={
              <div className="flex flex-wrap justify-center gap-2">
                <Button onClick={loadDemo} loading={demoLoading}>
                  <Sparkles className="h-4 w-4" strokeWidth={1.5} /> Load demo data
                </Button>
                <Button variant="secondary" onClick={() => navigate("library")}>
                  Go to Library
                </Button>
              </div>
            }
          />
          <Card>
            <h2 className="mb-3 font-serif-heading text-lg font-medium text-[var(--color-text)]">
              Getting started
            </h2>
            <div className="grid gap-4 text-sm md:grid-cols-3">
              <div className="rounded-[8px] border border-[var(--color-border)] bg-[var(--color-bg)] p-4">
                <p className="text-xs font-medium uppercase tracking-wide text-[var(--color-accent-text)]">Step 1</p>
                <p className="mt-1 font-medium text-[var(--color-text)]">Load data</p>
                <p className="mt-1 text-xs text-[var(--color-text-muted)]">
                  Click Load demo data above or upload your own documents in the Library.
                </p>
              </div>
              <div className="rounded-[8px] border border-[var(--color-border)] bg-[var(--color-bg)] p-4">
                <p className="text-xs font-medium uppercase tracking-wide text-[var(--color-accent-text)]">Step 2</p>
                <p className="mt-1 font-medium text-[var(--color-text)]">Ask a question</p>
                <p className="mt-1 text-xs text-[var(--color-text-muted)]">
                  Use Ask Memory or click an example question above to get cited answers.
                </p>
              </div>
              <div className="rounded-[8px] border border-[var(--color-border)] bg-[var(--color-bg)] p-4">
                <p className="text-xs font-medium uppercase tracking-wide text-[var(--color-accent-text)]">Step 3</p>
                <p className="mt-1 font-medium text-[var(--color-text)]">Explore graph &amp; timeline</p>
                <p className="mt-1 text-xs text-[var(--color-text-muted)]">
                  See how people, projects, and decisions connect and evolve over time.
                </p>
              </div>
            </div>
          </Card>
        </div>
      ) : (
        <>
          <div className="mb-6 grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
            <StatCard
              loading={loading && !stats}
              label="Documents in memory"
              value={stats?.documents ?? "–"}
              hint={stats?.processing ? `${stats.processing} still reading…` : undefined}
            />
            <StatCard loading={loading && !stats} label="Decisions captured" value={stats?.decisions ?? "–"} />
            <StatCard loading={loading && !stats} label="Questions answered" value={stats?.queries ?? "–"} />
            <StatCard
              loading={loading && !stats}
              label="Avg answer time"
              value={stats ? `${(stats.avg_latency_ms / 1000).toFixed(1)}s` : "–"}
            />
          </div>

          <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
            <Card>
              <div className="mb-4 flex items-center justify-between">
                <h2 className="font-serif-heading text-lg font-semibold text-[var(--color-text)]">
                  Latest decisions
                </h2>
                <Button variant="ghost" className="px-2 py-1 text-xs" onClick={() => navigate("timeline")}>
                  Open timeline →
                </Button>
              </div>
              {loading && !decisions ? (
                <div className="space-y-3">
                  <Skeleton className="h-12 w-full" />
                  <Skeleton className="h-12 w-full" />
                  <Skeleton className="h-12 w-3/4" />
                </div>
              ) : !decisions || decisions.length === 0 ? (
                <p className="text-sm text-[var(--color-text-muted)]">
                  Add your first project. Upload a meeting transcript and the decisions show up here.
                </p>
              ) : (
                <ul className="divide-y divide-[var(--color-border)]">
                  {decisions.map((d) => (
                    <li key={d.id} className="py-3 first:pt-0 last:pb-0">
                      <p className="text-sm font-medium text-[var(--color-text)]">{d.title}</p>
                      <p className="mt-0.5 text-xs text-[var(--color-text-muted)]">
                        {d.decision_date ?? "Undated"} · {d.owner ?? "Unknown owner"}
                        {d.project ? ` · ${d.project}` : ""}
                      </p>
                    </li>
                  ))}
                </ul>
              )}
            </Card>

            <Card>
              <h2 className="mb-4 font-serif-heading text-lg font-semibold text-[var(--color-text)]">
                What&apos;s in memory
              </h2>
              {loading && !stats ? (
                <div className="space-y-3">
                  <Skeleton className="h-8 w-2/3" />
                  <Skeleton className="h-8 w-1/2" />
                </div>
              ) : (
                <>
                  <div className="flex flex-wrap gap-2">
                    {stats?.by_source.map((s) => (
                      <span
                        key={s.source_type}
                        className="inline-flex items-center gap-2 rounded-[8px] border border-[var(--color-border)] bg-[var(--color-bg)] px-2.5 py-1.5 text-xs text-[var(--color-text)]"
                      >
                        <SourceBadge type={s.source_type} />
                        <span className="font-medium">{s.n}</span>
                      </span>
                    ))}
                  </div>
                  {stats && stats.projects.length > 0 && (
                    <div className="mt-5 border-t border-[var(--color-border)] pt-4">
                      <p className="mb-2 text-xs font-medium text-[var(--color-text-muted)]">Projects</p>
                      <div className="flex flex-wrap gap-2">
                        {stats.projects.map((p) => (
                          <Badge key={p} tone="accent">
                            {p}
                          </Badge>
                        ))}
                      </div>
                    </div>
                  )}
                </>
              )}
            </Card>
          </div>
        </>
      )}
    </div>
  );
}
