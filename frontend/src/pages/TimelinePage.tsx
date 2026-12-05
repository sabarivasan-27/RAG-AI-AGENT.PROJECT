import { Download } from "lucide-react";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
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
  const [owner, setOwner] = useState("");
  const [query, setQuery] = useState("");
  const [hideReplaced, setHideReplaced] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const cardRefs = useRef<Record<number, HTMLDivElement | null>>({});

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

  const owners = useMemo(() => {
    const set = new Set<string>();
    (decisions ?? []).forEach((d) => {
      if (d.owner?.trim()) set.add(d.owner.trim());
    });
    return Array.from(set).sort();
  }, [decisions]);

  const byId = useMemo(() => {
    const map = new Map<number, Decision>();
    (decisions ?? []).forEach((d) => map.set(d.id, d));
    return map;
  }, [decisions]);

  // Only trust a "replaced by" link that points to a decision dated the same day or later.
  const replacementOf = useCallback(
    (d: Decision) => {
      const r = d.superseded_by ? byId.get(d.superseded_by) : undefined;
      return r && (r.decision_date ?? "") >= (d.decision_date ?? "") ? r : undefined;
    },
    [byId],
  );

  const jumpTo = (id: number) => {
    setOwner("");
    setQuery("");
    setHideReplaced(false);
    requestAnimationFrame(() => {
      const el = cardRefs.current[id];
      el?.scrollIntoView({ behavior: "smooth", block: "center" });
      el?.animate([{ outline: "2px solid #C4623A" }, { outline: "2px solid transparent" }], { duration: 1600 });
    });
  };

  const filtered = useMemo(() => {
    const q = query.toLowerCase();
    return (decisions ?? []).filter((d) => {
      if (hideReplaced && replacementOf(d)) return false;
      if (owner && d.owner?.trim() !== owner) return false;
      return !q || [d.title, d.decision, d.rationale, d.owner].some((v) => v?.toLowerCase().includes(q));
    });
  }, [decisions, query, owner, hideReplaced, replacementOf]);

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

  const exportMarkdown = () => {
    const lines: string[] = ["# Decision Log", ""];
    groups.forEach(([month, items]) => {
      lines.push(`## ${monthName(month)}`, "");
      items.forEach((d) => {
        lines.push(`### ${d.title} (${d.decision_date ?? "undated"})`);
        lines.push(`- **Decision:** ${d.decision}`);
        if (d.rationale) lines.push(`- **Why:** ${d.rationale}`);
        lines.push(`- **Owner:** ${d.owner ?? "unknown"}`);
        lines.push(`- **Source:** ${d.doc_title} (${d.source_type})`);
        const replacement = replacementOf(d);
        if (replacement) {
          lines.push(
            `- **Changed later:** Replaced by ${replacement.title}${d.change_reason ? ` — ${d.change_reason}` : ""}`,
          );
        }
        lines.push("");
      });
    });
    const blob = new Blob([lines.join("\n")], { type: "text/markdown;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = "decision-log.md";
    a.click();
    URL.revokeObjectURL(url);
  };

  return (
    <div>
      <PageHeader
        title="Decision Timeline"
        subtitle="Every decision captured from meetings, emails, and chats: what was decided, by whom, when, and why."
        action={
          <div className="flex flex-wrap items-center gap-2">
            <input
              aria-label="Filter decisions"
              className={`${inputClass} w-44`}
              placeholder="Filter…"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
            />
            <select
              aria-label="Filter by project"
              className={`${inputClass} w-36`}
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
            <select
              aria-label="Filter by owner"
              className={`${inputClass} w-36`}
              value={owner}
              onChange={(e) => setOwner(e.target.value)}
            >
              <option value="">All owners</option>
              {owners.map((o) => (
                <option key={o} value={o}>
                  {o}
                </option>
              ))}
            </select>
            <label className="flex cursor-pointer items-center gap-1.5 rounded-[8px] border border-[var(--color-border)] bg-[var(--color-surface)] px-3 py-2 text-xs text-[var(--color-text)]">
              <input
                type="checkbox"
                checked={hideReplaced}
                onChange={(e) => setHideReplaced(e.target.checked)}
              />
              Hide replaced decisions
            </label>
            <Button variant="secondary" disabled={filtered.length === 0} onClick={exportMarkdown}>
              <Download className="h-4 w-4" strokeWidth={1.5} /> Export
            </Button>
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
          title={decisions.length ? "No decisions match these filters" : "Add your first project"}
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
                {items.map((d) => {
                  const replacement = replacementOf(d);
                  return (
                    <div
                      key={d.id}
                      ref={(el) => {
                        cardRefs.current[d.id] = el;
                      }}
                    >
                      <Card className={`p-4 transition-opacity ${replacement ? "opacity-65" : ""}`}>
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <div className="flex flex-wrap items-center gap-2">
                            <p className="font-medium text-[var(--color-text)]">{d.title}</p>
                            {replacement && <Badge tone="danger">Changed later</Badge>}
                          </div>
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
                        {replacement && (
                          <div className="mt-2.5 rounded-[8px] border border-[var(--color-danger-border)] bg-[var(--color-danger-soft)] px-3 py-2 text-xs text-[var(--color-danger)]">
                            <button
                              type="button"
                              onClick={() => jumpTo(replacement.id)}
                              className="font-medium underline hover:opacity-80"
                            >
                              Replaced by: {replacement.title}
                            </button>
                            {d.change_reason && (
                              <span className="text-[var(--color-text)]"> — {d.change_reason}</span>
                            )}
                          </div>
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
                    </div>
                  );
                })}
              </div>
            </section>
          ))}
        </div>
      )}
    </div>
  );
}
