import { ArrowRight, Box, Search, Sparkles } from "lucide-react";
import { useEffect, useState } from "react";
import { api, type Decision, type SourceType, type Stats } from "../api";
import type { Navigate } from "../App";
import {
  Button,
  Card,
  CardSkeleton,
  EmptyState,
  ErrorBox,
  PageHeader,
  StatCard,
  StatCardSkeleton,
} from "../components/ui";

const SOURCE_RING_COLORS: Record<SourceType, string> = {
  chat: "#3B82F6",      // Ocean Blue
  decision: "#F43F9B",  // Hot Pink
  document: "#FFAD8A",  // Peach
  email: "#A855F7",     // Lavender
  meeting: "#22D3EE",   // Electric Cyan
  report: "#7138D8",    // Deep Violet
};

const SOURCE_LABELS: Record<SourceType, string> = {
  chat: "Chat",
  decision: "Decision",
  document: "Document",
  email: "Email",
  meeting: "Meeting",
  report: "Report",
};

function polarToCartesian(cx: number, cy: number, r: number, angleDeg: number) {
  const rad = ((angleDeg - 90) * Math.PI) / 180;
  return { x: cx + r * Math.cos(rad), y: cy + r * Math.sin(rad) };
}

function annularSectorPath(
  cx: number,
  cy: number,
  rOuter: number,
  rInner: number,
  startDeg: number,
  endDeg: number,
): string {
  const span = Math.min(359.5, Math.max(0.5, endDeg - startDeg));
  const clampedEnd = startDeg + span;
  const largeArc = span > 180 ? 1 : 0;
  const p1 = polarToCartesian(cx, cy, rOuter, startDeg);
  const p2 = polarToCartesian(cx, cy, rOuter, clampedEnd);
  const p3 = polarToCartesian(cx, cy, rInner, clampedEnd);
  const p4 = polarToCartesian(cx, cy, rInner, startDeg);
  return [
    `M ${p1.x.toFixed(2)} ${p1.y.toFixed(2)}`,
    `A ${rOuter} ${rOuter} 0 ${largeArc} 1 ${p2.x.toFixed(2)} ${p2.y.toFixed(2)}`,
    `L ${p3.x.toFixed(2)} ${p3.y.toFixed(2)}`,
    `A ${rInner} ${rInner} 0 ${largeArc} 0 ${p4.x.toFixed(2)} ${p4.y.toFixed(2)}`,
    "Z",
  ].join(" ");
}

const STATS_CACHE_KEY = "retrivix:stats:v1";
const DECISIONS_CACHE_KEY = "retrivix:decisions:v1";

function readCached<T>(key: string): T | null {
  try {
    const raw = sessionStorage.getItem(key);
    return raw ? (JSON.parse(raw) as T) : null;
  } catch {
    return null;
  }
}

function writeCached(key: string, value: unknown) {
  try {
    sessionStorage.setItem(key, JSON.stringify(value));
  } catch {
    /* ignore storage quota errors */
  }
}

export default function HomePage({ navigate }: { navigate: Navigate }) {
  const [stats, setStats] = useState<Stats | null>(() => readCached<Stats>(STATS_CACHE_KEY));
  const [decisions, setDecisions] = useState<Decision[]>(() => readCached<Decision[]>(DECISIONS_CACHE_KEY) ?? []);
  const [question, setQuestion] = useState("");
  const [loading, setLoading] = useState(false);
  const [initialLoading, setInitialLoading] = useState(() => readCached<Stats>(STATS_CACHE_KEY) === null);
  const [error, setError] = useState<string | null>(null);
  const [hoveredType, setHoveredType] = useState<SourceType | null>(null);

  const refresh = () => {
    setError(null);
    api
      .stats()
      .then((s) => {
        setStats(s);
        writeCached(STATS_CACHE_KEY, s);
        setInitialLoading(false);
      })
      .catch((e) => {
        setError((e as Error).message);
        setInitialLoading(false);
      });
    api
      .decisions(undefined, { limit: 5, latest: true })
      .then((d) => {
        setDecisions(d);
        writeCached(DECISIONS_CACHE_KEY, d);
      })
      .catch(() => undefined);
  };

  useEffect(() => {
    refresh();
  }, []);

  useEffect(() => {
    if (!stats || stats.processing <= 0) return;
    const t = window.setInterval(() => {
      if (!document.hidden) refresh();
    }, 5000);
    return () => window.clearInterval(t);
  }, [stats?.processing]);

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
    <div className="space-y-6">
      <PageHeader
        title="Ask what your team already knows"
        subtitle="Meetings, emails, chats and documents in one searchable memory that tracks decisions and why they changed."
      />
      <ErrorBox error={error} onRetry={refresh} />

      {/* Search bar */}
      <form
        onSubmit={(e) => {
          e.preventDefault();
          if (question.trim()) navigate("ask", question.trim());
        }}
      >
        <div className="relative flex items-center rounded-full border border-[var(--glass-border)] bg-[var(--glass-bg)] backdrop-blur-md transition-colors focus-within:border-[var(--border-strong)]">
          <Search
            className="pointer-events-none absolute left-4 h-4 w-4 text-[var(--text-muted)]"
            strokeWidth={1.5}
          />
          <input
            aria-label="Ask anything your organisation knows"
            className="h-12 w-full rounded-full bg-transparent pl-11 pr-36 text-[14px] text-[var(--text)] placeholder:text-[var(--text-muted)] focus:outline-none"
            placeholder="Ask anything your organisation knows…"
            value={question}
            onChange={(e) => setQuestion(e.target.value)}
          />
          <div className="absolute right-1.5 flex items-center gap-2">
            <kbd className="hidden rounded-[var(--radius-sm)] border border-[var(--border)] bg-[var(--surface)] px-1.5 py-0.5 text-[11px] text-[var(--text-muted)] sm:inline-block">
              ⌘K
            </kbd>
            <Button type="submit" variant="primary" className="rounded-full px-4">
              Ask
            </Button>
          </div>
        </div>
      </form>

      {initialLoading && !stats ? (
        <>
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
            <StatCardSkeleton />
            <StatCardSkeleton />
            <StatCardSkeleton />
            <StatCardSkeleton />
          </div>
          <div className="grid gap-6 md:grid-cols-2">
            <CardSkeleton rows={4} />
            <CardSkeleton rows={4} />
          </div>
        </>
      ) : empty ? (
        <div className="space-y-6">
          <EmptyState
            title="Memory is empty"
            hint="Load the demo company (19 meetings, emails, chats and reports) or upload your own files in the Library."
            action={
              <Button onClick={loadDemo} loading={loading}>
                <Sparkles className="h-4 w-4" strokeWidth={1.5} />
                Load demo data
              </Button>
            }
          />
          <Card className="p-4">
            <h2 className="font-display mb-3 text-[20px] font-medium leading-[1.3] text-[var(--text)]">Getting started</h2>
            <div className="grid gap-4 md:grid-cols-3">
              <div className="rounded-[var(--radius-md)] border border-[var(--border)] bg-[var(--bg)] p-4">
                <p className="text-[13px] leading-[1.4] text-[var(--text-muted)]">Step 1</p>
                <p className="mt-1 text-[15px] font-semibold text-[var(--text)]">Load data</p>
                <p className="mt-1 text-[13px] leading-[1.4] text-[var(--text-muted)]">
                  Click Load demo data above or upload your own documents in the Library.
                </p>
              </div>
              <div className="rounded-[var(--radius-md)] border border-[var(--border)] bg-[var(--bg)] p-4">
                <p className="text-[13px] leading-[1.4] text-[var(--text-muted)]">Step 2</p>
                <p className="mt-1 text-[15px] font-semibold text-[var(--text)]">Ask a question</p>
                <p className="mt-1 text-[13px] leading-[1.4] text-[var(--text-muted)]">
                  Use Ask Memory or click a suggested question above to get cited answers.
                </p>
              </div>
              <div className="rounded-[var(--radius-md)] border border-[var(--border)] bg-[var(--bg)] p-4">
                <p className="text-[13px] leading-[1.4] text-[var(--text-muted)]">Step 3</p>
                <p className="mt-1 text-[15px] font-semibold text-[var(--text)]">Explore graph & timeline</p>
                <p className="mt-1 text-[13px] leading-[1.4] text-[var(--text-muted)]">
                  See how people, projects and decisions connect and evolve over time.
                </p>
              </div>
            </div>
          </Card>
        </div>
      ) : (
        <>
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
            <StatCard
              label="Documents in memory"
              value={stats?.documents ?? "–"}
              hint={stats?.processing ? `${stats.processing} still processing…` : undefined}
            />
            <StatCard label="Decisions captured" value={stats?.decisions ?? "–"} />
            <StatCard label="Questions answered" value={stats?.queries ?? "–"} />
            <StatCard
              label="Avg answer time"
              value={stats ? `${(stats.avg_latency_ms / 1000).toFixed(1)}s` : "–"}
            />
          </div>

          <div className="grid gap-6 md:grid-cols-2">
            <Card className="flex flex-col p-4">
              <div className="mb-3 flex items-center justify-between">
                <h2 className="font-display text-[20px] font-medium leading-[1.3] text-[var(--text)]">Latest decisions</h2>
                <Button variant="ghost" size="sm" onClick={() => navigate("timeline")}>
                  Open timeline <ArrowRight className="h-3.5 w-3.5" strokeWidth={1.5} />
                </Button>
              </div>
              {decisions.length === 0 ? (
                <p className="text-[13px] leading-[1.4] text-[var(--text-muted)]">No decisions captured yet.</p>
              ) : (
                <ul className="divide-y divide-[var(--border)]">
                  {decisions.map((d) => (
                    <li key={d.id}>
                      <button
                        type="button"
                        onClick={() =>
                          navigate(
                            "ask",
                            `What is the full context behind this decision: "${d.decision}"?`,
                          )
                        }
                        className="group flex w-full items-center justify-between gap-3 rounded-[var(--radius-sm)] px-1.5 py-2.5 text-left transition-colors hover:bg-[var(--surface-hover)]"
                      >
                        <div className="min-w-0">
                          <p className="truncate text-[15px] font-semibold leading-[1.4] text-[var(--text)]">{d.title}</p>
                          <p className="mt-0.5 flex flex-wrap items-center gap-3 text-[13px] leading-[1.4] text-[var(--text-muted)]">
                            <span>{d.decision_date || "No date"}</span>
                            <span>{d.owner || "Unknown owner"}</span>
                          </p>
                        </div>
                        <ArrowRight
                          className="h-3.5 w-3.5 shrink-0 text-[var(--text-muted)] opacity-0 transition-opacity group-hover:opacity-100"
                          strokeWidth={1.5}
                        />
                      </button>
                    </li>
                  ))}
                </ul>
              )}
            </Card>

            <Card className="flex flex-col p-5">
              <div className="mb-4 flex items-center justify-between">
                <div className="flex items-center gap-2.5">
                  <span className="inline-flex h-7 w-7 items-center justify-center rounded-[var(--radius-md)] border border-[var(--border)] bg-[var(--bg)] text-[var(--text)]">
                    <Box className="h-4 w-4" strokeWidth={1.5} />
                  </span>
                  <h2 className="font-display text-[20px] font-medium leading-[1.3] text-[var(--text)]">What's in memory</h2>
                </div>
                <Button variant="ghost" size="sm" onClick={() => navigate("graph")}>
                  Explore graph <ArrowRight className="h-3.5 w-3.5" strokeWidth={1.5} />
                </Button>
              </div>
              {stats?.by_source.length ? (() => {
                const total = stats.by_source.reduce((sum, s) => sum + s.n, 0);
                const size = 176;
                const cx = size / 2;
                const cy = size / 2;
                const rOuter = 78;
                const rInner = 46;
                let currentDeg = 0;
                const activeItem = hoveredType
                  ? stats.by_source.find((s) => s.source_type === hoveredType) ?? null
                  : null;

                const segments = stats.by_source.map((s) => {
                  const rawSpan = total > 0 ? (s.n / total) * 360 : 0;
                  const startDeg = currentDeg;
                  const endDeg = currentDeg + rawSpan;
                  currentDeg += rawSpan;
                  return {
                    ...s,
                    d: annularSectorPath(cx, cy, rOuter, rInner, startDeg, endDeg),
                    color: SOURCE_RING_COLORS[s.source_type] ?? "#5C5B57",
                  };
                });

                return (
                  <div className="grid grid-cols-1 items-center gap-6 sm:grid-cols-[180px_1fr]">
                    <div className="relative mx-auto flex h-[176px] w-[176px] items-center justify-center">
                      {/* Smooth animated floating label on ring hover */}
                      <div
                        className={`pointer-events-none absolute -top-2 z-10 flex items-center gap-1.5 rounded-full border border-[var(--border-strong)] bg-[var(--surface)] px-2.5 py-1 text-[12px] font-medium text-[var(--text)] transition-all duration-200 ease-out ${
                          activeItem
                            ? "translate-y-0 opacity-100 scale-100"
                            : "translate-y-1.5 opacity-0 scale-95"
                        }`}
                      >
                        {activeItem && (
                          <>
                            <span
                              className="h-2 w-2 rounded-full"
                              style={{
                                backgroundColor:
                                  SOURCE_RING_COLORS[activeItem.source_type] ?? "#5C5B57",
                              }}
                            />
                            <span>
                              {SOURCE_LABELS[activeItem.source_type] ?? activeItem.source_type} ·{" "}
                              {activeItem.n}
                            </span>
                          </>
                        )}
                      </div>

                      <svg
                        width={size}
                        height={size}
                        viewBox={`0 0 ${size} ${size}`}
                        className="overflow-visible"
                        role="img"
                        aria-label={`Memory breakdown: ${total} total items`}
                      >
                        {segments.map((seg) => {
                          const isHovered = hoveredType === seg.source_type;
                          const dimmed = hoveredType !== null && !isHovered;
                          return (
                            <path
                              key={seg.source_type}
                              d={seg.d}
                              fill={seg.color}
                              stroke="rgba(24, 24, 27, 0.22)"
                              strokeWidth={1}
                              strokeLinejoin="round"
                              onMouseEnter={() => setHoveredType(seg.source_type)}
                              onMouseLeave={() => setHoveredType(null)}
                              onClick={() => navigate("library")}
                              style={{
                                transform: isHovered ? "scale(1.06)" : "scale(1)",
                                transformOrigin: `${cx}px ${cy}px`,
                                opacity: dimmed ? 0.42 : 1,
                                transition:
                                  "transform 220ms cubic-bezier(0.16, 1, 0.3, 1), opacity 180ms ease",
                              }}
                              className="cursor-pointer"
                            />
                          );
                        })}
                      </svg>

                      <div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center text-center transition-all duration-200">
                        <span className="text-[28px] font-medium leading-none tracking-[-0.02em] text-[var(--text)]">
                          {activeItem ? activeItem.n : total}
                        </span>
                        <span
                          className="mt-1 text-[12px] font-medium transition-colors duration-200"
                          style={{
                            color: activeItem
                              ? SOURCE_RING_COLORS[activeItem.source_type]
                              : "var(--text-muted)",
                          }}
                        >
                          {activeItem
                            ? SOURCE_LABELS[activeItem.source_type] ?? activeItem.source_type
                            : "Total items"}
                        </span>
                      </div>
                    </div>

                    <ul className="divide-y divide-[var(--border)]">
                      {stats.by_source.map((s) => {
                        const isHovered = hoveredType === s.source_type;
                        return (
                          <li key={s.source_type}>
                            <button
                              type="button"
                              onMouseEnter={() => setHoveredType(s.source_type)}
                              onMouseLeave={() => setHoveredType(null)}
                              onClick={() => navigate("library")}
                              className={`flex w-full items-center justify-between rounded-[var(--radius-sm)] px-2 py-2 transition-colors ${
                                isHovered ? "bg-[var(--surface-hover)]" : "hover:bg-[var(--surface-hover)]"
                              }`}
                            >
                              <span className="flex items-center gap-2.5 text-[13px] text-[var(--text)]">
                                <span
                                  className="h-2.5 w-2.5 shrink-0 rounded-full"
                                  style={{ backgroundColor: SOURCE_RING_COLORS[s.source_type] ?? "#5C5B57" }}
                                />
                                <span className={isHovered ? "font-medium" : ""}>
                                  {SOURCE_LABELS[s.source_type] ?? s.source_type}
                                </span>
                              </span>
                              <span className="text-[13px] font-medium text-[var(--text)]">{s.n}</span>
                            </button>
                          </li>
                        );
                      })}
                    </ul>
                  </div>
                );
              })() : (
                <p className="text-[13px] text-[var(--text-muted)]">No sources indexed yet.</p>
              )}
              <p className="mt-4 border-t border-[var(--border)] pt-3 text-[13px] text-[var(--text-muted)]">
                Projects: {stats?.projects.length ? stats.projects.join(", ") : "None yet"}
              </p>
            </Card>
          </div>
        </>
      )}
    </div>
  );
}
