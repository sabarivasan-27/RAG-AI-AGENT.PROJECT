import { AlertTriangle, ArrowRight, Download, HelpCircle, Lightbulb, RefreshCw, Users } from "lucide-react";
import { useCallback, useEffect, useState, type ReactNode } from "react";
import { api, type Digest, type Stats } from "../api";
import type { Navigate } from "../App";
import {
  Badge,
  Button,
  Card,
  EmptyState,
  ErrorBanner,
  PageHeader,
  Skeleton,
  inputClass,
} from "../components/ui";
import { SAMPLE_DIGEST, SAMPLE_EXPERTS, SAMPLE_STATS } from "../sampleFallback";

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

  const loadSidebar = useCallback(async () => {
    try {
      const [s, ex] = await Promise.all([api.stats(), api.expertise()]);
      setStats(s);
      setExperts(ex);
      setError(null);
    } catch (e) {
      setError((e as Error).message);
      setStats((prev) => prev ?? SAMPLE_STATS);
      setExperts((prev) => prev ?? SAMPLE_EXPERTS);
      setDigest((prev) => prev ?? SAMPLE_DIGEST);
    }
  }, []);

  useEffect(() => {
    loadSidebar();
  }, [loadSidebar]);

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
      setDigest((prev) => prev ?? SAMPLE_DIGEST);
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
    <div>
      <PageHeader
        title="Insights"
        subtitle="A plain-language briefing across your team's memory: themes, changed decisions, risks, and who knows what."
        action={
          <div className="flex flex-wrap gap-2">
            <select
              aria-label="Filter by project"
              className={`${inputClass} w-44`}
              value={project}
              onChange={(e) => setProject(e.target.value)}
            >
              <option value="">Whole organisation</option>
              {stats?.projects.map((p) => (
                <option key={p} value={p}>
                  {p}
                </option>
              ))}
            </select>
            {digest && (
              <Button variant="secondary" onClick={downloadBriefing}>
                <Download className="h-4 w-4" strokeWidth={1.5} /> Download briefing
              </Button>
            )}
            <Button onClick={generate} loading={loading}>
              <RefreshCw className="h-4 w-4" strokeWidth={1.5} /> Generate briefing
            </Button>
          </div>
        }
      />

      <ErrorBanner
        error={error}
        onRetry={loadSidebar}
        fallbackNote="Showing sample briefing and expertise below."
      />

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-[1fr_320px]">
        <div className="space-y-6">
          {!digest && !loading && (
            <EmptyState
              title="No briefing generated yet"
              hint="Click Generate briefing to summarise themes, changed decisions, and open questions."
              action={
                <Button onClick={generate}>
                  <RefreshCw className="h-4 w-4" strokeWidth={1.5} /> Generate briefing
                </Button>
              }
            />
          )}

          {loading && (
            <Card className="space-y-3">
              <Skeleton className="h-6 w-3/4" />
              <Skeleton className="h-4 w-full" />
              <Skeleton className="h-4 w-5/6" />
            </Card>
          )}

          {digest && !loading && (
            <>
              <Card className="border-[var(--color-accent)] bg-[var(--color-accent-soft)]">
                <p className="font-serif-heading text-lg font-medium leading-snug text-[var(--color-text)]">
                  {digest.headline}
                </p>
              </Card>

              <Section icon={<Lightbulb className="h-4 w-4 text-[var(--color-accent)]" strokeWidth={1.5} />} title="Themes">
                {digest.themes?.map((t) => (
                  <Item key={t.title} title={t.title} detail={t.detail} />
                ))}
              </Section>

              <Section
                icon={<ArrowRight className="h-4 w-4 text-[var(--color-accent)]" strokeWidth={1.5} />}
                title="Decisions that changed"
              >
                {digest.changed_decisions?.map((c) => (
                  <div key={c.topic} className="text-sm">
                    <p className="font-medium text-[var(--color-text)]">{c.topic}</p>
                    <p className="mt-0.5 text-[var(--color-text-muted)]">
                      <span className="text-[var(--color-danger)] line-through">{c.before}</span> →{" "}
                      <span className="font-medium text-[var(--color-success)]">{c.after}</span>
                    </p>
                    <p className="mt-0.5 text-xs text-[var(--color-text-muted)]">Why: {c.why}</p>
                  </div>
                ))}
              </Section>

              <Section icon={<AlertTriangle className="h-4 w-4 text-[var(--color-danger)]" strokeWidth={1.5} />} title="Risks">
                {digest.risks?.map((r) => (
                  <Item key={r.title} title={r.title} detail={r.detail} />
                ))}
              </Section>

              <Section
                icon={<HelpCircle className="h-4 w-4 text-[var(--color-accent)]" strokeWidth={1.5} />}
                title="Open questions"
              >
                {digest.open_questions?.map((q) => (
                  <button
                    key={q}
                    type="button"
                    className="block text-left text-sm text-[var(--color-accent-text)] hover:underline"
                    onClick={() => navigate("ask", q)}
                  >
                    • {q}
                  </button>
                ))}
              </Section>

              <Section
                icon={<Lightbulb className="h-4 w-4 text-[var(--color-success)]" strokeWidth={1.5} />}
                title="Recommendations"
              >
                {digest.recommendations?.map((r) => (
                  <p key={r} className="text-sm text-[var(--color-text)]">
                    • {r}
                  </p>
                ))}
              </Section>
            </>
          )}
        </div>

        <Card>
          <h2 className="mb-4 flex items-center gap-2 font-serif-heading text-lg font-semibold text-[var(--color-text)]">
            <Users className="h-4 w-4 text-[var(--color-accent)]" strokeWidth={1.5} /> Who knows what
          </h2>
          {!experts ? (
            <div className="space-y-3">
              <Skeleton className="h-12 w-full" />
              <Skeleton className="h-12 w-full" />
              <Skeleton className="h-12 w-3/4" />
            </div>
          ) : experts.length === 0 ? (
            <p className="text-sm text-[var(--color-text-muted)]">
              Add your first project. Upload a meeting transcript and people&apos;s topics will show up here.
            </p>
          ) : (
            <ul className="space-y-4">
              {experts.map((e) => (
                <li key={e.person} className="border-b border-[var(--color-border)] pb-3 last:border-0 last:pb-0">
                  <button
                    type="button"
                    className="font-medium text-[var(--color-accent-text)] hover:underline"
                    onClick={() => navigate("graph", e.person)}
                  >
                    {e.person}
                  </button>
                  <p className="text-xs text-[var(--color-text-muted)]">{e.count} connected topics</p>
                  <div className="mt-2 flex flex-wrap gap-1.5">
                    {e.topics.slice(0, 6).map((t) => (
                      <Badge key={t}>{t}</Badge>
                    ))}
                  </div>
                </li>
              ))}
            </ul>
          )}
        </Card>
      </div>
    </div>
  );
}

function Section({ icon, title, children }: { icon: ReactNode; title: string; children: ReactNode }) {
  return (
    <Card>
      <h2 className="mb-3 flex items-center gap-2 font-serif-heading text-base font-semibold text-[var(--color-text)]">
        {icon} {title}
      </h2>
      <div className="space-y-3">{children}</div>
    </Card>
  );
}

function Item({ title, detail }: { title: string; detail: string }) {
  return (
    <div className="text-sm">
      <p className="font-medium text-[var(--color-text)]">{title}</p>
      <p className="mt-0.5 text-[var(--color-text-muted)]">{detail}</p>
    </div>
  );
}
