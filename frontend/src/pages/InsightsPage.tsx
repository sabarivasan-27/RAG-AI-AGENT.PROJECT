import { AlertTriangle, ArrowRight, Download, HelpCircle, Lightbulb, RefreshCw, Users } from "lucide-react";
import { useEffect, useState, type ReactNode } from "react";
import { api, type Digest, type Stats } from "../api";
import type { Navigate } from "../App";
import {
  Button,
  Card,
  CardSkeleton,
  EmptyState,
  ErrorBox,
  PageHeader,
  Select,
  Spinner,
} from "../components/ui";

const DIGEST_STORAGE_KEY = "retrivix_last_digest";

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

  const loadMeta = () => {
    api.stats().then(setStats).catch(() => undefined);
    api
      .expertise()
      .then(setExperts)
      .catch((e) => {
        setError((e as Error).message);
        setExperts([]);
      });
  };

  useEffect(() => {
    loadMeta();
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
      `# Retrivix Briefing${project ? ` — ${project}` : ""}`,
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
    a.download = "retrivix-briefing.md";
    a.click();
    URL.revokeObjectURL(url);
  };

  return (
    <div className="space-y-6">
      <PageHeader
        title="Insights"
        subtitle="AI-generated briefing across memory: themes, changed decisions, risks and who knows what."
        action={
          <div className="flex flex-wrap items-center gap-2">
            <Select
              aria-label="Filter briefing by project"
              className="w-44"
              value={project}
              onChange={(e) => setProject(e.target.value)}
            >
              <option value="">Whole organisation</option>
              {stats?.projects.map((p) => (
                <option key={p} value={p}>
                  {p}
                </option>
              ))}
            </Select>
            {digest && (
              <Button variant="secondary" onClick={downloadBriefing}>
                <Download className="h-4 w-4" strokeWidth={1.5} />
                Download briefing
              </Button>
            )}
            <Button onClick={generate} loading={loading}>
              <RefreshCw className="h-4 w-4" strokeWidth={1.5} />
              Generate briefing
            </Button>
          </div>
        }
      />
      <ErrorBox error={error} onRetry={generate} />

      <div className="grid gap-6 lg:grid-cols-[1fr_320px]">
        <div className="space-y-4">
          {!digest && !loading && (
            <EmptyState
              title="No briefing generated yet"
              hint="Generate a briefing to summarise key themes, changed decisions, and open risks."
              action={
                <Button onClick={generate} loading={loading}>
                  <RefreshCw className="h-4 w-4" strokeWidth={1.5} />
                  Generate briefing
                </Button>
              }
            />
          )}
          {loading && (
            <div className="space-y-4">
              <Spinner label="Reading memory and preparing briefing…" />
              <CardSkeleton rows={3} />
              <CardSkeleton rows={3} />
            </div>
          )}
          {digest && !loading && (
            <>
              <Card className="border-[var(--border-strong)] p-4">
                <p className="text-[16px] font-medium leading-snug text-[var(--text)]">
                  {digest.headline}
                </p>
              </Card>
              <Section icon={<Lightbulb className="h-4 w-4 text-[var(--warning)]" strokeWidth={1.5} />} title="Themes">
                {digest.themes?.map((t) => (
                  <Item key={t.title} title={t.title} detail={t.detail} />
                ))}
              </Section>
              <Section
                icon={<ArrowRight className="h-4 w-4 text-[var(--focus)]" strokeWidth={1.5} />}
                title="Decisions that changed"
              >
                {digest.changed_decisions?.map((c) => (
                  <div key={c.topic} className="py-2 first:pt-0 last:pb-0 text-[13px]">
                    <p className="font-medium text-[var(--text)]">{c.topic}</p>
                    <p className="mt-0.5 text-[var(--text-muted)]">
                      <span className="text-[var(--danger)] line-through">{c.before}</span> →{" "}
                      <span className="text-[var(--success)]">{c.after}</span>
                    </p>
                    <p className="mt-0.5 text-[12px] text-[var(--text-muted)]">Why: {c.why}</p>
                  </div>
                ))}
              </Section>
              <Section icon={<AlertTriangle className="h-4 w-4 text-[var(--danger)]" strokeWidth={1.5} />} title="Risks">
                {digest.risks?.map((r) => (
                  <Item key={r.title} title={r.title} detail={r.detail} />
                ))}
              </Section>
              <Section
                icon={<HelpCircle className="h-4 w-4 text-[var(--text-muted)]" strokeWidth={1.5} />}
                title="Open questions"
              >
                {digest.open_questions?.map((q) => (
                  <button
                    key={q}
                    type="button"
                    className="block py-1 text-left text-[13px] text-[var(--focus)] hover:underline"
                    onClick={() => navigate("ask", q)}
                  >
                    • {q}
                  </button>
                ))}
              </Section>
              <Section
                icon={<Lightbulb className="h-4 w-4 text-[var(--success)]" strokeWidth={1.5} />}
                title="Recommendations"
              >
                {digest.recommendations?.map((r) => (
                  <p key={r} className="py-1 text-[13px] text-[var(--text-muted)]">
                    • {r}
                  </p>
                ))}
              </Section>
            </>
          )}
        </div>

        <Card className="h-fit p-4">
          <h2 className="font-display mb-3 flex items-center gap-2 text-[20px] font-medium leading-[1.3] text-[var(--text)]">
            <Users className="h-4 w-4 text-[var(--text-muted)]" strokeWidth={1.5} />
            Who knows what
          </h2>
          {!experts && <Spinner label="Loading people…" />}
          {experts?.length === 0 && (
            <p className="text-[13px] text-[var(--text-muted)]">No people found in the graph yet.</p>
          )}
          <ul className="divide-y divide-[var(--border)]">
            {experts?.map((e) => (
              <li key={e.person} className="py-3 first:pt-0 last:pb-0">
                <div className="flex items-center justify-between gap-2">
                  <button
                    type="button"
                    className="text-[13px] font-medium text-[var(--focus)] hover:underline"
                    onClick={() => navigate("graph", e.person)}
                  >
                    {e.person}
                  </button>
                  <span className="text-[12px] text-[var(--text-muted)]">{e.count} topics</span>
                </div>
                <div className="mt-1.5 flex flex-wrap gap-1">
                  {e.topics.slice(0, 6).map((t) => (
                    <span
                      key={t}
                      className="rounded-[var(--radius-sm)] border border-[var(--border)] bg-[var(--bg)] px-1.5 py-0.5 text-[12px] text-[var(--text-muted)]"
                    >
                      {t}
                    </span>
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
    <Card className="p-4">
      <h2 className="font-display mb-3 flex items-center gap-2 text-[20px] font-medium leading-[1.3] text-[var(--text)]">
        {icon}
        {title}
      </h2>
      <div className="divide-y divide-[var(--border)]">{children}</div>
    </Card>
  );
}

function Item({ title, detail }: { title: string; detail: string }) {
  return (
    <div className="py-2.5 first:pt-0 last:pb-0 text-[13px] leading-[1.4]">
      <p className="font-semibold text-[var(--text)]">{title}</p>
      <p className="mt-0.5 text-[var(--text-muted)]">{detail}</p>
    </div>
  );
}
