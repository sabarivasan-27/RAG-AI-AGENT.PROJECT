import { ArrowRight, Download } from "lucide-react";
import { useEffect, useMemo, useRef, useState } from "react";
import { api, type Decision, type Stats } from "../api";
import type { Navigate } from "../App";
import {
  Button,
  Card,
  CardSkeleton,
  EmptyState,
  ErrorBox,
  Input,
  PageHeader,
  RubberBand,
  Select,
  Tag,
} from "../components/ui";

type TimelineDecision = Decision & {
  superseded_by?: number | null;
  change_reason?: string | null;
};

export default function TimelinePage({ navigate }: { navigate: Navigate }) {
  const [decisions, setDecisions] = useState<TimelineDecision[] | null>(null);
  const [stats, setStats] = useState<Stats | null>(null);
  const [project, setProject] = useState("");
  const [owner, setOwner] = useState("");
  const [query, setQuery] = useState("");
  const [hideReplaced, setHideReplaced] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const cardRefs = useRef<Record<number, HTMLDivElement | null>>({});

  useEffect(() => {
    api.stats().then(setStats).catch(() => undefined);
  }, []);

  const fetchDecisions = () => {
    setDecisions(null);
    setError(null);
    api
      .decisions(project || undefined)
      .then(setDecisions)
      .catch((e) => {
        setError((e as Error).message);
        setDecisions([]);
      });
  };

  useEffect(() => {
    fetchDecisions();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [project]);

  const owners = useMemo(() => {
    const set = new Set<string>();
    (decisions ?? []).forEach((d) => {
      if (d.owner?.trim()) set.add(d.owner.trim());
    });
    return Array.from(set).sort();
  }, [decisions]);

  const byId = useMemo(() => {
    const map = new Map<number, TimelineDecision>();
    (decisions ?? []).forEach((d) => map.set(d.id, d));
    return map;
  }, [decisions]);

  const filtered = useMemo(() => {
    const q = query.toLowerCase();
    return (decisions ?? []).filter((d) => {
      if (hideReplaced && d.superseded_by) return false;
      if (owner && d.owner?.trim() !== owner) return false;
      return !q || [d.title, d.decision, d.rationale, d.owner].some((v) => v?.toLowerCase().includes(q));
    });
  }, [decisions, query, owner, hideReplaced]);

  const groups = useMemo(() => {
    const g = new Map<string, TimelineDecision[]>();
    filtered.forEach((d) => {
      const key = d.decision_date ? d.decision_date.slice(0, 7) : "No date";
      g.set(key, [...(g.get(key) ?? []), d]);
    });
    return Array.from(g.entries());
  }, [filtered]);

  const monthName = (key: string) =>
    key === "No date" ? key : new Date(`${key}-01T00:00:00`).toLocaleString("en", { month: "long", year: "numeric" });

  const exportMarkdown = () => {
    const lines: string[] = ["# Decision Log", ""];
    groups.forEach(([month, items]) => {
      lines.push(`## ${monthName(month)}`, "");
      items.forEach((d) => {
        lines.push(`### ${d.title} (${d.decision_date || "No date"})`);
        lines.push(`- **Decision:** ${d.decision}`);
        if (d.rationale) lines.push(`- **Why:** ${d.rationale}`);
        lines.push(`- **Owner:** ${d.owner || "Unknown owner"}`);
        lines.push(`- **Source:** ${d.doc_title} (${d.source_type})`);
        if (d.superseded_by) {
          const replacement = byId.get(d.superseded_by);
          lines.push(
            `- **Changed later:** Replaced by ${replacement ? replacement.title : `#${d.superseded_by}`}${
              d.change_reason ? ` — ${d.change_reason}` : ""
            }`,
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
    <RubberBand className="space-y-6">
      <PageHeader
        title="Decision Timeline"
        subtitle="Every decision captured from meetings, emails and chats: what was decided, by whom, when, and why."
        action={
          <div className="flex flex-wrap items-center gap-2">
            <Input
              className="w-44"
              placeholder="Filter…"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
            />
            <Select
              aria-label="Filter by project"
              className="w-36"
              value={project}
              onChange={(e) => setProject(e.target.value)}
            >
              <option value="">All projects</option>
              {stats?.projects.map((p) => (
                <option key={p} value={p}>
                  {p}
                </option>
              ))}
            </Select>
            <Select
              aria-label="Filter by owner"
              className="w-36"
              value={owner}
              onChange={(e) => setOwner(e.target.value)}
            >
              <option value="">All owners</option>
              {owners.map((o) => (
                <option key={o} value={o}>
                  {o}
                </option>
              ))}
            </Select>
            <label className="flex h-10 cursor-pointer items-center gap-2 rounded-[var(--radius-md)] border border-[var(--border)] bg-[var(--bg)] px-3 text-[13px] text-[var(--text-muted)] hover:border-[var(--border-strong)] hover:text-[var(--text)]">
              <input
                type="checkbox"
                checked={hideReplaced}
                onChange={(e) => setHideReplaced(e.target.checked)}
                className="accent-[var(--accent)]"
              />
              Hide replaced
            </label>
            <Button variant="secondary" disabled={filtered.length === 0} onClick={exportMarkdown}>
              <Download className="h-4 w-4" strokeWidth={1.5} />
              Export
            </Button>
          </div>
        }
      />
      <ErrorBox error={error} onRetry={fetchDecisions} />

      {!decisions && <CardSkeleton rows={4} />}

      {decisions && filtered.length === 0 && !error && (
        <EmptyState
          title="No decisions yet"
          hint="Decisions are captured automatically when you add meeting notes, emails and documents."
          action={
            <Button variant="secondary" onClick={() => navigate("library")}>
              Open Library
            </Button>
          }
        />
      )}

      {decisions && filtered.length > 0 && (
        <div className="relative space-y-8 border-l border-[var(--border)] pl-6">
          {groups.map(([month, items]) => (
            <section key={month}>
              <h2 className="-ml-[30px] mb-3 flex items-center gap-3 text-[13px] font-medium text-[var(--text-muted)]">
                <span className="h-2.5 w-2.5 rounded-full border border-[var(--border-strong)] bg-[var(--surface)]" />
                {monthName(month)}
              </h2>
              <div className="space-y-3">
                {items.map((d) => {
                  const replacement = d.superseded_by ? byId.get(d.superseded_by) : undefined;
                  return (
                    <div
                      key={d.id}
                      ref={(el) => {
                        cardRefs.current[d.id] = el;
                      }}
                    >
                      <Card className={`p-4 transition-opacity ${d.superseded_by ? "opacity-65" : ""}`}>
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <div className="flex flex-wrap items-center gap-2">
                            <p className="text-[15px] font-semibold text-[var(--text)]">{d.title}</p>
                            {d.superseded_by && <Tag type="danger">Changed later</Tag>}
                          </div>
                          <span className="text-[13px] leading-[1.4] text-[var(--text-muted)]">
                            {d.decision_date || "No date"}
                          </span>
                        </div>
                        <p className="mt-1.5 text-[15px] leading-[1.55] text-[var(--text)]">{d.decision}</p>
                        {d.rationale && (
                          <p className="mt-2 text-[13px] leading-[1.4] text-[var(--text-muted)]">
                            Why: {d.rationale}
                          </p>
                        )}
                        {d.superseded_by && (
                          <div className="mt-3 rounded-[var(--radius-md)] border border-[var(--border)] bg-[var(--bg)] px-3 py-2 text-[12px] text-[var(--text-muted)]">
                            <button
                              type="button"
                              onClick={() =>
                                cardRefs.current[d.superseded_by!]?.scrollIntoView({
                                  behavior: "smooth",
                                  block: "center",
                                })
                              }
                              className="font-medium text-[var(--focus)] hover:underline"
                            >
                              Replaced by: {replacement ? replacement.title : `Decision #${d.superseded_by}`}
                            </button>
                            {d.change_reason && <span> — {d.change_reason}</span>}
                          </div>
                        )}
                        <div className="mt-3 flex flex-wrap items-center gap-3 border-t border-[var(--border)] pt-3 text-[13px] leading-[1.4] text-[var(--text-muted)]">
                          <span>{d.owner || "Unknown owner"}</span>
                          {d.project && <span>{d.project}</span>}
                          <span className="flex items-center gap-1.5">
                            <Tag type={d.source_type} />
                            <span>{d.doc_title}</span>
                          </span>
                          <Button
                            variant="ghost"
                            size="sm"
                            className="ml-auto"
                            onClick={() =>
                              navigate(
                                "ask",
                                `What is the full context behind this decision: "${d.decision}"? Was it changed later?`,
                              )
                            }
                          >
                            Context <ArrowRight className="h-3.5 w-3.5" strokeWidth={1.5} />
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
    </RubberBand>
  );
}
