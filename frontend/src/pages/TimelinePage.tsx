import { useEffect, useMemo, useState } from "react";
import { api, type Decision, type Stats } from "../api";
import type { Navigate } from "../App";
import { Button, Card, EmptyState, ErrorBox, PageHeader, SourceBadge, Spinner, inputClass } from "../components/ui";

export default function TimelinePage({ navigate }: { navigate: Navigate }) {
  const [decisions, setDecisions] = useState<Decision[] | null>(null);
  const [stats, setStats] = useState<Stats | null>(null);
  const [project, setProject] = useState("");
  const [query, setQuery] = useState("");
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    api.stats().then(setStats).catch(() => undefined);
  }, []);

  useEffect(() => {
    setDecisions(null);
    api.decisions(project || undefined).then(setDecisions).catch((e) => setError(e.message));
  }, [project]);

  const filtered = useMemo(() => {
    const q = query.toLowerCase();
    return (decisions ?? []).filter((d) =>
      !q || [d.title, d.decision, d.rationale, d.owner].some((v) => v?.toLowerCase().includes(q)));
  }, [decisions, query]);

  // group by month so the history reads like a story
  const groups = useMemo(() => {
    const g = new Map<string, Decision[]>();
    filtered.forEach((d) => {
      const key = d.decision_date ? d.decision_date.slice(0, 7) : "Undated";
      g.set(key, [...(g.get(key) ?? []), d]);
    });
    return Array.from(g.entries());
  }, [filtered]);

  const monthName = (key: string) =>
    key === "Undated" ? key : new Date(`${key}-01T00:00:00`).toLocaleString("en", { month: "long", year: "numeric" });

  return (
    <div className="mx-auto max-w-4xl">
      <PageHeader
        title="Decision Timeline"
        subtitle="Every decision captured from meetings, emails and chats: what was decided, by whom, when, and why."
        action={
          <div className="flex gap-2">
            <input className={`${inputClass} w-48`} placeholder="Filter…" value={query} onChange={(e) => setQuery(e.target.value)} />
            <select className={`${inputClass} w-40`} value={project} onChange={(e) => setProject(e.target.value)}>
              <option value="">All projects</option>
              {stats?.projects.map((p) => <option key={p} value={p}>{p}</option>)}
            </select>
          </div>
        }
      />
      <ErrorBox error={error} />
      {!decisions && <Spinner label="Loading decisions…" />}
      {decisions && filtered.length === 0 && (
        <EmptyState title="No decisions yet" hint="Decisions are captured automatically when you add meeting notes, emails and documents." />
      )}
      <div className="relative space-y-8 border-l border-slate-800 pl-6">
        {groups.map(([month, items]) => (
          <section key={month}>
            <h2 className="-ml-[31px] mb-3 flex items-center gap-3 text-sm font-semibold text-slate-300">
              <span className="h-3 w-3 rounded-full border-2 border-indigo-400 bg-slate-950" /> {monthName(month)}
            </h2>
            <div className="space-y-3">
              {items.map((d) => (
                <Card key={d.id} className="p-4">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <p className="font-medium text-white">{d.title}</p>
                    <span className="text-xs text-slate-500">{d.decision_date ?? "undated"}</span>
                  </div>
                  <p className="mt-1 text-sm text-slate-300">{d.decision}</p>
                  {d.rationale && <p className="mt-2 text-sm text-slate-400"><span className="text-slate-500">Why:</span> {d.rationale}</p>}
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
              ))}
            </div>
          </section>
        ))}
      </div>
    </div>
  );
}
