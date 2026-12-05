import { AlertTriangle, ArrowRight, Download, HelpCircle, Lightbulb, RefreshCw, Users } from "lucide-react";
import { useEffect, useState, type ReactNode } from "react";
import { api, type Digest, type Stats } from "../api";
import type { Navigate } from "../App";
import { Button, Card, ErrorBox, PageHeader, Spinner, inputClass } from "../components/ui";

const DIGEST_STORAGE_KEY = "orgmemory_last_digest";

export default function InsightsPage({ navigate }: { navigate: Navigate }) {
  const [stats, setStats] = useState<Stats | null>(null);
  const [project, setProject] = useState("");
  const [digest, setDigest] = useState<Digest | null>(() => {
    try {
      const saved = localStorage.getItem(DIGEST_STORAGE_KEY);
      return saved ? (JSON.parse(saved) as Digest) : null;
    } catch {
      return null;
    }
  });
  const [experts, setExperts] = useState<{ person: string; topics: string[]; count: number }[] | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    api.stats().then(setStats).catch(() => undefined);
    api.expertise().then(setExperts).catch((e) => { setError(e.message); setExperts([]); });
  }, []);

  const generate = async () => {
    setLoading(true);
    setError(null);
    try {
      const next = await api.digest(project || undefined);
      setDigest(next);
      try {
        localStorage.setItem(DIGEST_STORAGE_KEY, JSON.stringify(next));
      } catch {
        /* ignore storage quota errors */
      }
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setLoading(false);
    }
  };

  const downloadBriefing = () => {
    if (!digest) return;
    const lines: string[] = [
      `# OrgMemory Briefing${project ? ` — ${project}` : ""}`,
      "",
      `> ${digest.headline}`,
      "",
    ];
    if (digest.themes?.length) {
      lines.push("## Themes", "");
      digest.themes.forEach((t) => lines.push(`- **${t.title}:** ${t.detail}`));
      lines.push("");
    }
    if (digest.changed_decisions?.length) {
      lines.push("## Decisions that changed", "");
      digest.changed_decisions.forEach((c) => {
        lines.push(`- **${c.topic}:** ~~${c.before}~~ → ${c.after} (Why: ${c.why})`);
      });
      lines.push("");
    }
    if (digest.risks?.length) {
      lines.push("## Risks", "");
      digest.risks.forEach((r) => lines.push(`- **${r.title}:** ${r.detail}`));
      lines.push("");
    }
    if (digest.open_questions?.length) {
      lines.push("## Open questions", "");
      digest.open_questions.forEach((q) => lines.push(`- ${q}`));
      lines.push("");
    }
    if (digest.recommendations?.length) {
      lines.push("## Recommendations", "");
      digest.recommendations.forEach((r) => lines.push(`- ${r}`));
      lines.push("");
    }
    const blob = new Blob([lines.join("\n")], { type: "text/markdown;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = "orgmemory-briefing.md";
    a.click();
    URL.revokeObjectURL(url);
  };

  return (
    <div className="mx-auto max-w-6xl">
      <PageHeader
        title="Insights"
        subtitle="AI-generated briefing across everything in memory: themes, changed decisions, risks and who knows what."
        action={
          <div className="flex flex-wrap gap-2">
            <select className={`${inputClass} w-40`} value={project} onChange={(e) => setProject(e.target.value)}>
              <option value="">Whole organisation</option>
              {stats?.projects.map((p) => <option key={p} value={p}>{p}</option>)}
            </select>
            {digest && (
              <Button variant="secondary" onClick={downloadBriefing}>
                <Download className="h-4 w-4" /> Download briefing
              </Button>
            )}
            <Button onClick={generate} loading={loading}><RefreshCw className="h-4 w-4" /> Generate briefing</Button>
          </div>
        }
      />
      <ErrorBox error={error} />

      <div className="grid gap-6 lg:grid-cols-[1fr_320px]">
        <div className="space-y-6">
          {!digest && !loading && (
            <Card><p className="text-sm text-slate-400">Click "Generate briefing" to summarise the organisation's memory.</p></Card>
          )}
          {loading && <Spinner label="Reading the whole memory…" />}
          {digest && (
            <>
              <Card className="border-indigo-500/40 bg-indigo-500/10">
                <p className="text-lg text-white">{digest.headline}</p>
              </Card>
              <Section icon={<Lightbulb className="h-4 w-4 text-amber-300" />} title="Themes">
                {digest.themes?.map((t) => <Item key={t.title} title={t.title} detail={t.detail} />)}
              </Section>
              <Section icon={<ArrowRight className="h-4 w-4 text-sky-300" />} title="Decisions that changed">
                {digest.changed_decisions?.map((c) => (
                  <div key={c.topic} className="text-sm">
                    <p className="font-medium text-white">{c.topic}</p>
                    <p className="text-slate-400"><span className="text-rose-300 line-through">{c.before}</span> → <span className="text-emerald-300">{c.after}</span></p>
                    <p className="text-xs text-slate-500">Why: {c.why}</p>
                  </div>
                ))}
              </Section>
              <Section icon={<AlertTriangle className="h-4 w-4 text-rose-300" />} title="Risks">
                {digest.risks?.map((r) => <Item key={r.title} title={r.title} detail={r.detail} />)}
              </Section>
              <Section icon={<HelpCircle className="h-4 w-4 text-violet-300" />} title="Open questions">
                {digest.open_questions?.map((q) => (
                  <button key={q} className="block text-left text-sm text-slate-300 hover:text-indigo-300" onClick={() => navigate("ask", q)}>• {q}</button>
                ))}
              </Section>
              <Section icon={<Lightbulb className="h-4 w-4 text-emerald-300" />} title="Recommendations">
                {digest.recommendations?.map((r) => <p key={r} className="text-sm text-slate-300">• {r}</p>)}
              </Section>
            </>
          )}
        </div>

        <Card>
          <h2 className="mb-3 flex items-center gap-2 font-medium text-white"><Users className="h-4 w-4" /> Who knows what</h2>
          {!experts && <Spinner />}
          {experts?.length === 0 && <p className="text-sm text-slate-400">No people found in the graph yet.</p>}
          <ul className="space-y-4">
            {experts?.map((e) => (
              <li key={e.person}>
                <button className="font-medium text-indigo-300 hover:underline" onClick={() => navigate("graph", e.person)}>{e.person}</button>
                <p className="text-xs text-slate-500">{e.count} connected topics</p>
                <div className="mt-1 flex flex-wrap gap-1">
                  {e.topics.slice(0, 6).map((t) => (
                    <span key={t} className="rounded bg-slate-800 px-1.5 py-0.5 text-xs text-slate-300">{t}</span>
                  ))}
                </div>
              </li>
            ))}
          </ul>
        </Card>
      </div>
    </div>
  );
}

function Section({ icon, title, children }: { icon: ReactNode; title: string; children: ReactNode }) {
  return (
    <Card>
      <h2 className="mb-3 flex items-center gap-2 font-medium text-white">{icon} {title}</h2>
      <div className="space-y-3">{children}</div>
    </Card>
  );
}

function Item({ title, detail }: { title: string; detail: string }) {
  return (
    <div className="text-sm">
      <p className="font-medium text-slate-100">{title}</p>
      <p className="text-slate-400">{detail}</p>
    </div>
  );
}
