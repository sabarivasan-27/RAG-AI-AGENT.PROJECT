import { Download } from "lucide-react";
import { useEffect, useMemo, useRef, useState } from "react";
import { api, type Decision, type Stats } from "../api";
import type { Navigate } from "../App";
import { Button, Card, EmptyState, ErrorBox, PageHeader, SourceBadge, Spinner, inputClass } from "../components/ui";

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

  useEffect(() => {
    setDecisions(null);
    api.decisions(project || undefined).then((d) => { setDecisions(d); setError(null); }).catch((e) => { setError(e.message); setDecisions([]); });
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

  // Only trust a "replaced by" link that points to a decision dated the same day or later.
  const replacementOf = (d: TimelineDecision) => {
    const r = d.superseded_by ? byId.get(d.superseded_by) : undefined;
    return r && (r.decision_date ?? "") >= (d.decision_date ?? "") ? r : undefined;
  };

  const jumpTo = (id: number) => {
    setOwner(""); setQuery(""); setHideReplaced(false);
    requestAnimationFrame(() => {
      const el = cardRefs.current[id];
      el?.scrollIntoView({ behavior: "smooth", block: "center" });
      el?.animate([{ boxShadow: "0 0 0 2px #818cf8" }, { boxShadow: "0 0 0 0 transparent" }], { duration: 1600 });
    });
  };

  const filtered = useMemo(() => {
    const q = query.toLowerCase();
    return (decisions ?? []).filter((d) => {
      if (hideReplaced && replacementOf(d)) return false;
      if (owner && d.owner?.trim() !== owner) return false;
      return !q || [d.title, d.decision, d.rationale, d.owner].some((v) => v?.toLowerCase().includes(q));
    });
  }, [decisions, query, owner, hideReplaced]);

  // group by month so the history reads like a story
  const groups = useMemo(() => {
    const g = new Map<string, TimelineDecision[]>();
    filtered.forEach((d) => {
      const key = d.decision_date ? d.decision_date.slice(0, 7) : "Undated";
      g.set(key, [...(g.get(key) ?? []), d]);
    });
    return Array.from(g.entries());
  }, [filtered]);

  const monthName = (key: string) =>
    key === "Undated" ? key : new Date(`${key}-01T00:00:00`).toLocaleString("en", { month: "long", year: "numeric" });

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
          lines.push(`- **Changed later:** Replaced by ${replacement.title}${d.change_reason ? ` — ${d.change_reason}` : ""}`);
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
    <div className="mx-auto max-w-4xl">
      <PageHeader
        title="Decision Timeline"
        subtitle="Every decision captured from meetings, emails and chats: what was decided, by whom, when, and why."
        action={
          <div className="flex flex-wrap items-center gap-2">
            <input className={`${inputClass} w-44`} placeholder="Filter…" value={query} onChange={(e) => setQuery(e.target.value)} />
            <select className={`${inputClass} w-36`} value={project} onChange={(e) => setProject(e.target.value)}>
              <option value="">All projects</option>
              {stats?.projects.map((p) => <option key={p} value={p}>{p}</option>)}
            </select>
            <select className={`${inputClass} w-36`} value={owner} onChange={(e) => setOwner(e.target.value)}>
              <option value="">All owners</option>
              {owners.map((o) => <option key={o} value={o}>{o}</option>)}
            </select>
            <label className="flex cursor-pointer items-center gap-1.5 rounded-lg border border-slate-700 px-3 py-2 text-xs text-slate-300">
              <input type="checkbox" checked={hideReplaced} onChange={(e) => setHideReplaced(e.target.checked)} />
              Hide replaced decisions
            </label>
            <Button variant="secondary" disabled={filtered.length === 0} onClick={exportMarkdown}>
              <Download className="h-4 w-4" /> Export
            </Button>
          </div>
        }
      />
      <ErrorBox error={error} />
      {!decisions && <Spinner label="Loading decisions…" />}
      {decisions && filtered.length === 0 && (
        <EmptyState title={decisions.length ? "No decisions match these filters" : "No decisions yet"} hint="Decisions are captured automatically when you add meeting notes, emails and documents." />
      )}
      <div className="relative space-y-8 border-l border-slate-800 pl-6">
        {groups.map(([month, items]) => (
          <section key={month}>
            <h2 className="-ml-[31px] mb-3 flex items-center gap-3 text-sm font-semibold text-slate-300">
              <span className="h-3 w-3 rounded-full border-2 border-indigo-400 bg-slate-950" /> {monthName(month)}
            </h2>
            <div className="space-y-3">
              {items.map((d) => {
                const replacement = replacementOf(d);
                return (
                  <div key={d.id} ref={(el) => { cardRefs.current[d.id] = el; }}>
                    <Card className={`p-4 transition-opacity ${replacement ? "opacity-60" : ""}`}>
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <div className="flex flex-wrap items-center gap-2">
                          <p className="font-medium text-white">{d.title}</p>
                          {replacement && (
                            <span className="rounded-full border border-rose-500/30 bg-rose-500/15 px-2 py-0.5 text-xs text-rose-300">
                              Changed later
                            </span>
                          )}
                        </div>
                        <span className="text-xs text-slate-500">{d.decision_date ?? "undated"}</span>
                      </div>
                      <p className="mt-1 text-sm text-slate-300">{d.decision}</p>
                      {d.rationale && <p className="mt-2 text-sm text-slate-400"><span className="text-slate-500">Why:</span> {d.rationale}</p>}
                      {replacement && (
                        <div className="mt-2 rounded-lg border border-rose-500/20 bg-rose-500/5 px-3 py-2 text-xs text-rose-200">
                          <button
                            type="button"
                            onClick={() => jumpTo(replacement.id)}
                            className="font-medium text-rose-300 underline hover:text-rose-200"
                          >
                            Replaced by: {replacement.title}
                          </button>
                          {d.change_reason && <span className="text-slate-300"> — {d.change_reason}</span>}
                        </div>
                      )}
                      <div className="mt-3 flex flex-wrap items-center gap-3 text-xs text-slate-400">
                        {d.owner && <span>Owner: {d.owner}</span>}
                        {d.project && <span>Project: {d.project}</span>}
                        <span className="flex items-center gap-1"><SourceBadge type={d.source_type} /> {d.doc_title}</span>
                        <Button variant="ghost" className="ml-auto px-2 py-1 text-xs"
                          onClick={() => navigate("ask", `What is the full context behind this decision: "${d.decision}"? Was it changed later?`)}>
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
    </div>
  );
}
