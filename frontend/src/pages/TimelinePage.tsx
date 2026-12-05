import { useCallback, useEffect, useMemo, useState } from "react";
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
  inputClass,
} from "../components/ui";
import { SAMPLE_DECISIONS, SAMPLE_STATS } from "../sampleFallback";

export default function TimelinePage({ navigate }: { navigate: Navigate }) {
  const [decisions, setDecisions] = useState<Decision[] | null>(null);
  const [stats, setStats] = useState<Stats | null>(null);
  const [project, setProject] = useState("");
  const [query, setQuery] = useState("");
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    setDecisions(null);
    try {
      const [s, d] = await Promise.all([api.stats(), api.decisions(project || undefined)]);
      setStats(s);
      setDecisions(d);
      setError(null);
    } catch (e) {
      setError((e as Error).message);
      setStats((prev) => prev ?? SAMPLE_STATS);
      setDecisions(
        project ? SAMPLE_DECISIONS.filter((d) => d.project === project) : SAMPLE_DECISIONS,
      );
    }
  }, [project]);

  useEffect(() => {
    load();
  }, [load]);

  const filtered = useMemo(() => {
    const q = query.toLowerCase();
    return (decisions ?? []).filter(
      (d) => !q || [d.title, d.decision, d.rationale, d.owner].some((v) => v?.toLowerCase().includes(q)),
    );
  }, [decisions, query]);

  const groups = useMemo(() => {
    const g = new Map<string, Decision[]>();
    filtered.forEach((d) => {
      const key = d.decision_date ? d.decision_date.slice(0, 7) : "Undated";
      g.set(key, [...(g.get(key) ?? []), d]);
    });
    return Array.from(g.entries());
  }, [filtered]);

  const monthName = (key: string) =>
    key === "Undated"
      ? key
      : new Date(`${key}-01T00:00:00`).toLocaleString("en", { month: "long", year: "numeric" });

  return (
    <div>
      <PageHeader
        title="Decision Timeline"
        subtitle="Every decision captured from meetings, emails, and chats: what was decided, by whom, when, and why."
        action={
          <div className="flex flex-wrap gap-2">
            <input
              aria-label="Filter decisions"
              className={`${inputClass} w-48`}
              placeholder="Filter decisions…"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
            />
            <select
              aria-label="Filter by project"
              className={`${inputClass} w-40`}
              value={project}
              onChange={(e) => setProject(e.target.value)}
            >
              <option value="">All projects</option>
              {stats?.projects.map((p) => (
                <option key={p} value={p}>
                  {p}
                </option>
              ))}
            </select>
          </div>
        }
      />

      <ErrorBanner
        error={error}
        onRetry={load}
        fallbackNote="Showing sample decisions below."
      />

      {!decisions ? (
        <div className="space-y-4">
          <Skeleton className="h-28 w-full" />
          <Skeleton className="h-28 w-full" />
        </div>
      ) : filtered.length === 0 ? (
        <EmptyState
          title="Add your first project"
          hint="Upload a meeting transcript and the decisions show up here."
        />
      ) : (
        <div className="relative space-y-8 border-l border-[var(--color-border-strong)] pl-6">
          {groups.map(([month, items]) => (
            <section key={month}>
              <h2 className="-ml-[31px] mb-3 flex items-center gap-3 font-serif-heading text-base font-semibold text-[var(--color-text)]">
                <span className="h-3 w-3 rounded-full border-2 border-[var(--color-accent)] bg-[var(--color-bg)]" />
                {monthName(month)}
              </h2>
              <div className="space-y-3">
                {items.map((d) => (
                  <Card key={d.id} className="p-4">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <p className="font-medium text-[var(--color-text)]">{d.title}</p>
                      <span className="text-xs text-[var(--color-text-muted)]">
                        {d.decision_date ?? "Undated"}
                      </span>
                    </div>
                    <p className="mt-1.5 text-sm leading-relaxed text-[var(--color-text)]">{d.decision}</p>
                    {d.rationale && (
                      <p className="mt-2 text-sm text-[var(--color-text-muted)]">
                        <span className="font-medium text-[var(--color-text)]">Why:</span> {d.rationale}
                      </p>
                    )}
                    <div className="mt-3 flex flex-wrap items-center gap-2.5 text-xs text-[var(--color-text-muted)]">
                      {d.owner && <span>Owner: {d.owner}</span>}
                      {d.project && <Badge tone="accent">{d.project}</Badge>}
                      <span className="inline-flex items-center gap-1.5">
                        <SourceBadge type={d.source_type} /> {d.doc_title}
                      </span>
                      <Button
                        variant="ghost"
                        className="ml-auto px-2.5 py-1 text-xs"
                        onClick={() =>
                          navigate(
                            "ask",
                            `What is the full context behind this decision: "${d.decision}"? Was it changed later?`,
                          )
                        }
                      >
                        Context →
                      </Button>
                    </div>
                  </Card>
                ))}
              </div>
            </section>
          ))}
        </div>
      )}
    </div>
  );
}
