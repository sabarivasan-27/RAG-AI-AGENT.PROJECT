import { Check, Play, X } from "lucide-react";
import { useCallback, useEffect, useState } from "react";
import { api, type EvalState } from "../api";
import {
  Badge,
  Button,
  Card,
  EmptyState,
  ErrorBanner,
  PageHeader,
  Skeleton,
  StatCard,
} from "../components/ui";
import { SAMPLE_EVAL } from "../sampleFallback";

const pct = (v: number | null | undefined) => (v == null ? "–" : `${Math.round(v * 100)}%`);

export default function ImpactPage() {
  const [state, setState] = useState<EvalState | null>(null);
  const [error, setError] = useState<string | null>(null);

  const refresh = useCallback(async () => {
    try {
      const res = await api.evalState();
      setState(res);
      setError(null);
    } catch (e) {
      setError((e as Error).message);
      setState((prev) => prev ?? SAMPLE_EVAL);
    }
  }, []);

  useEffect(() => {
    refresh();
  }, [refresh]);

  useEffect(() => {
    if (!state?.running) return;
    const t = setInterval(refresh, 3000);
    return () => clearInterval(t);
  }, [state?.running, refresh]);

  const start = async () => {
    setError(null);
    try {
      await api.runEval();
      refresh();
    } catch (e) {
      setError((e as Error).message);
    }
  };

  const r = state?.results;
  const s = r?.summary;

  return (
    <div>
      <PageHeader
        title="Impact"
        subtitle={`Measured on ${s?.questions ?? 16} real questions about your team's documents: OrgMemory vs. searching files by keyword.`}
        action={
          <Button onClick={start} loading={state?.running}>
            <Play className="h-4 w-4" strokeWidth={1.5} /> Run benchmark
          </Button>
        }
      />

      <ErrorBanner
        error={error || state?.error}
        onRetry={refresh}
        fallbackNote="Showing sample benchmark results below."
      />

      {!state && (
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
          <Skeleton className="h-28 w-full" />
          <Skeleton className="h-28 w-full" />
          <Skeleton className="h-28 w-full" />
          <Skeleton className="h-28 w-full" />
        </div>
      )}

      {state?.running && (
        <Card className="mb-6 space-y-2.5">
          <p className="text-sm font-medium text-[var(--color-text)]">
            Asking every question and grading the answers…
          </p>
          <Skeleton className="h-4 w-2/3" />
          <Skeleton className="h-4 w-1/2" />
        </Card>
      )}

      {state && !r && !state.running && (
        <EmptyState
          title="No benchmark results yet"
          hint="Load your documents in the Library, then click Run benchmark to compare OrgMemory against keyword search."
          action={
            <Button onClick={start}>
              <Play className="h-4 w-4" strokeWidth={1.5} /> Run benchmark
            </Button>
          }
        />
      )}

      {s && r && (
        <>
          <div className="mb-6 grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
            <StatCard
              label="Correct answers (OrgMemory)"
              value={pct(s.memory_accuracy)}
              hint="Graded by an AI judge"
            />
            <StatCard
              label="Right file in top 3 (keyword)"
              value={pct(s.keyword_top3_hit)}
              hint="And you still have to read it"
            />
            <StatCard
              label="Time per answer"
              value={`${s.avg_memory_seconds}s`}
              hint={`vs ~${s.avg_manual_minutes} min reading files`}
            />
            <StatCard
              label="Multi-document questions"
              value={pct(s.multi_hop_memory_accuracy)}
              hint={`Keyword search: ${pct(s.multi_hop_keyword_top3_hit)}`}
            />
          </div>

          <Card className="mb-6">
            <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
              <h2 className="font-serif-heading text-lg font-semibold text-[var(--color-text)]">
                OrgMemory vs Keyword Search
              </h2>
              <div className="flex items-center gap-4 text-xs text-[var(--color-text-muted)]">
                <span className="flex items-center gap-1.5">
                  <span className="h-2.5 w-2.5 rounded-sm bg-[var(--color-accent)]" /> OrgMemory
                </span>
                <span className="flex items-center gap-1.5">
                  <span className="h-2.5 w-2.5 rounded-sm bg-[#A39A8E]" /> Keyword search
                </span>
              </div>
            </div>
            <div className="space-y-5">
              {[
                {
                  label: "Correct answers",
                  summary: `${pct(s.memory_accuracy)} vs ${pct(s.keyword_top3_hit)}`,
                  memPct: Math.round(s.memory_accuracy * 100),
                  memLabel: pct(s.memory_accuracy),
                  kwPct: Math.round(s.keyword_top3_hit * 100),
                  kwLabel: pct(s.keyword_top3_hit),
                },
                {
                  label: "Multi-document questions",
                  summary: `${pct(s.multi_hop_memory_accuracy)} vs ${pct(s.multi_hop_keyword_top3_hit)}`,
                  memPct: Math.round((s.multi_hop_memory_accuracy ?? 0) * 100),
                  memLabel: pct(s.multi_hop_memory_accuracy),
                  kwPct: Math.round((s.multi_hop_keyword_top3_hit ?? 0) * 100),
                  kwLabel: pct(s.multi_hop_keyword_top3_hit),
                },
                (() => {
                  const manualSec = Math.round(s.avg_manual_minutes * 60);
                  const maxSec = Math.max(s.avg_memory_seconds, manualSec, 1);
                  return {
                    label: "Time to answer (lower is faster)",
                    summary: `${s.avg_memory_seconds}s vs ${s.avg_manual_minutes} min`,
                    memPct: Math.max(2, Math.round((s.avg_memory_seconds / maxSec) * 100)),
                    memLabel: `${s.avg_memory_seconds}s`,
                    kwPct: Math.max(2, Math.round((manualSec / maxSec) * 100)),
                    kwLabel: `${s.avg_manual_minutes} min (${manualSec}s)`,
                  };
                })(),
              ].map((m) => (
                <div key={m.label} className="space-y-1.5">
                  <div className="flex items-center justify-between text-xs">
                    <span className="font-medium text-[var(--color-text)]">{m.label}</span>
                    <span className="text-[var(--color-text-muted)]">{m.summary}</span>
                  </div>
                  <div className="space-y-1.5">
                    <div className="flex items-center gap-2">
                      <div className="h-3 flex-1 overflow-hidden rounded-full bg-[#ECE6DC]">
                        <div
                          className="h-full rounded-full bg-[var(--color-accent)] transition-all"
                          style={{ width: `${m.memPct}%` }}
                        />
                      </div>
                      <span className="w-24 text-right text-xs font-medium text-[var(--color-accent-text)]">
                        {m.memLabel}
                      </span>
                    </div>
                    <div className="flex items-center gap-2">
                      <div className="h-3 flex-1 overflow-hidden rounded-full bg-[#ECE6DC]">
                        <div
                          className="h-full rounded-full bg-[#A39A8E] transition-all"
                          style={{ width: `${m.kwPct}%` }}
                        />
                      </div>
                      <span className="w-24 text-right text-xs text-[var(--color-text-muted)]">
                        {m.kwLabel}
                      </span>
                    </div>
                  </div>
                </div>
              ))}
            </div>
            <p className="mt-4 text-xs text-[var(--color-text-muted)]">
              How we measured: {s.questions} questions graded by an AI judge; manual keyword-search time assumes 3 minutes per file opened until the answer is found.
            </p>
          </Card>

          <Card className="overflow-x-auto p-0">
            <table className="w-full text-left text-sm">
              <thead className="border-b border-[var(--color-border)] bg-[var(--color-bg)] text-xs font-medium text-[var(--color-text-muted)]">
                <tr>
                  <th className="p-3.5">Question</th>
                  <th className="p-3.5">OrgMemory</th>
                  <th className="p-3.5">Keyword top 3</th>
                  <th className="p-3.5">Time</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[var(--color-border)]">
                {r.rows.map((row) => (
                  <tr key={row.question} className="align-top hover:bg-[var(--color-bg)]">
                    <td className="p-3.5">
                      <div className="flex flex-wrap items-center gap-2">
                        <p className="font-medium text-[var(--color-text)]">{row.question}</p>
                        <Badge>{row.type}</Badge>
                      </div>
                      <p className="mt-1 text-xs text-[var(--color-text-muted)]">Expected: {row.expected}</p>
                      {row.error && <p className="mt-1 text-xs text-[var(--color-danger)]">{row.error}</p>}
                    </td>
                    <td className="p-3.5">
                      {row.memory_correct ? (
                        <Badge tone="success">
                          <Check className="h-3.5 w-3.5" strokeWidth={1.5} /> Correct
                        </Badge>
                      ) : (
                        <Badge tone="danger">
                          <X className="h-3.5 w-3.5" strokeWidth={1.5} /> Missed
                        </Badge>
                      )}
                    </td>
                    <td className="p-3.5">
                      {row.keyword_top3_hit ? (
                        <Badge tone="success">
                          <Check className="h-3.5 w-3.5" strokeWidth={1.5} /> Hit
                        </Badge>
                      ) : (
                        <Badge tone="danger">
                          <X className="h-3.5 w-3.5" strokeWidth={1.5} /> Miss
                        </Badge>
                      )}
                    </td>
                    <td className="p-3.5 text-[var(--color-text-muted)]">{row.memory_seconds}s</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </Card>
          <p className="mt-3 text-xs text-[var(--color-text-muted)]">
            Last run: {r.ran_at}. Manual time assumes 3 minutes per file opened until the right one is found.
          </p>
        </>
      )}
    </div>
  );
}
