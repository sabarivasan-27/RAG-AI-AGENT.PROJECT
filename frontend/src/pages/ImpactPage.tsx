import { Check, Play, X } from "lucide-react";
import { useEffect, useState } from "react";
import { api, type EvalState } from "../api";
import {
  Button,
  Card,
  CardSkeleton,
  EmptyState,
  ErrorBox,
  PageHeader,
  RubberBand,
  Spinner,
  StatCard,
  StatCardSkeleton,
} from "../components/ui";

const pct = (v: number | null | undefined) => (v == null ? "–" : `${Math.round(v * 100)}%`);

export default function ImpactPage() {
  const [state, setState] = useState<EvalState | null>(null);
  const [error, setError] = useState<string | null>(null);

  const refresh = () => {
    api
      .evalState()
      .then((s) => {
        setState(s);
        setError(null);
      })
      .catch((e) => setError((e as Error).message));
  };

  useEffect(() => {
    refresh();
  }, []);

  useEffect(() => {
    if (!state?.running) return;
    const t = setInterval(refresh, 3000);
    return () => clearInterval(t);
  }, [state?.running]);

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
    <RubberBand className="space-y-6">
      <PageHeader
        title="Impact"
        subtitle={`Measured on ${s?.questions ?? 16} real questions about the demo company: Retrivix vs. searching files by keyword.`}
        action={
          <Button onClick={start} loading={state?.running}>
            <Play className="h-4 w-4" strokeWidth={1.5} />
            Run benchmark
          </Button>
        }
      />
      <ErrorBox error={error || state?.error} onRetry={refresh} />

      {state?.running && (
        <div className="space-y-4">
          <Spinner label="Asking every question and grading the answers…" />
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
            <StatCardSkeleton />
            <StatCardSkeleton />
            <StatCardSkeleton />
            <StatCardSkeleton />
          </div>
          <CardSkeleton rows={4} />
        </div>
      )}

      {!state && !error && (
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
          <StatCardSkeleton />
          <StatCardSkeleton />
          <StatCardSkeleton />
          <StatCardSkeleton />
        </div>
      )}

      {state && !r && !state.running && (
        <EmptyState
          title="No benchmark results yet"
          hint="Load the demo data in the Library, then run the benchmark to compare Retrivix against keyword search."
          action={
            <Button onClick={start}>
              <Play className="h-4 w-4" strokeWidth={1.5} />
              Run benchmark
            </Button>
          }
        />
      )}

      {s && r && (
        <>
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
            <StatCard
              label="Correct answers (Retrivix)"
              value={pct(s.memory_accuracy)}
              hint="graded by an AI judge"
            />
            <StatCard
              label="Right file in top 3 (keyword)"
              value={pct(s.keyword_top3_hit)}
              hint="and you still have to read it"
            />
            <StatCard
              label="Time per answer"
              value={`${s.avg_memory_seconds}s`}
              hint={`vs ~${s.avg_manual_minutes} min reading files`}
            />
            <StatCard
              label="Multi-document questions"
              value={pct(s.multi_hop_memory_accuracy)}
              hint={`keyword search: ${pct(s.multi_hop_keyword_top3_hit)}`}
            />
          </div>

          <Card className="p-4">
            <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
              <h2 className="font-display text-[20px] font-medium leading-[1.3] text-[var(--text)]">
                Retrivix vs Keyword Search
              </h2>
              <div className="flex items-center gap-4 text-[12px] text-[var(--text-muted)]">
                <span className="flex items-center gap-1.5">
                  <span className="h-2.5 w-2.5 rounded-[2px] bg-[var(--accent)]" />
                  Retrivix
                </span>
                <span className="flex items-center gap-1.5">
                  <span className="h-2.5 w-2.5 rounded-[2px] bg-[var(--border-strong)]" />
                  Keyword search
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
                  <div className="flex items-center justify-between text-[13px]">
                    <span className="font-medium text-[var(--text)]">{m.label}</span>
                    <span className="text-[var(--text-muted)]">{m.summary}</span>
                  </div>
                  <div className="space-y-1.5">
                    <div className="flex items-center gap-3">
                      <div className="h-2.5 flex-1 overflow-hidden rounded-[var(--radius-sm)] bg-[var(--bg)]">
                        <div
                          className="h-full rounded-[var(--radius-sm)] bg-[var(--accent)] transition-all"
                          style={{ width: `${m.memPct}%` }}
                        />
                      </div>
                      <span className="w-24 text-right text-[12px] text-[var(--text)]">
                        {m.memLabel}
                      </span>
                    </div>
                    <div className="flex items-center gap-3">
                      <div className="h-2.5 flex-1 overflow-hidden rounded-[var(--radius-sm)] bg-[var(--bg)]">
                        <div
                          className="h-full rounded-[var(--radius-sm)] bg-[var(--border-strong)] transition-all"
                          style={{ width: `${m.kwPct}%` }}
                        />
                      </div>
                      <span className="w-24 text-right text-[12px] text-[var(--text-muted)]">
                        {m.kwLabel}
                      </span>
                    </div>
                  </div>
                </div>
              ))}
            </div>

            <p className="mt-4 border-t border-[var(--border)] pt-3 text-[12px] text-[var(--text-muted)]">
              How we measured: {s.questions} questions graded by an AI judge; manual keyword-search time assumes 3 minutes per file opened until the answer is found.
            </p>
          </Card>

          <Card className="overflow-x-auto p-0">
            <table className="w-full text-left text-[13px]">
              <thead className="border-b border-[var(--border)] text-[12px] text-[var(--text-muted)]">
                <tr>
                  <th className="px-4 py-3 font-medium">Question</th>
                  <th className="px-3 py-3 font-medium">Retrivix</th>
                  <th className="px-3 py-3 font-medium">Keyword top 3</th>
                  <th className="px-4 py-3 font-medium">Time</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[var(--border)]">
                {r.rows.map((row) => (
                  <tr key={row.question} className="align-top transition-colors hover:bg-[var(--surface-hover)]">
                    <td className="px-4 py-3">
                      <p className="text-[var(--text)]">{row.question}</p>
                      <p className="mt-1 text-[12px] text-[var(--text-muted)]">
                        Expected: {row.expected}
                      </p>
                      {row.error && (
                        <p className="mt-1 text-[12px] text-[var(--danger)]">{row.error}</p>
                      )}
                    </td>
                    <td className="px-3 py-3">
                      {row.memory_correct ? (
                        <Check className="h-4 w-4 text-[var(--success)]" strokeWidth={1.5} />
                      ) : (
                        <X className="h-4 w-4 text-[var(--danger)]" strokeWidth={1.5} />
                      )}
                    </td>
                    <td className="px-3 py-3">
                      {row.keyword_top3_hit ? (
                        <Check className="h-4 w-4 text-[var(--success)]" strokeWidth={1.5} />
                      ) : (
                        <X className="h-4 w-4 text-[var(--danger)]" strokeWidth={1.5} />
                      )}
                    </td>
                    <td className="px-4 py-3 text-[var(--text-muted)]">{row.memory_seconds}s</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </Card>

          <p className="text-[12px] text-[var(--text-muted)]">
            Last run {r.ran_at}. Manual time assumes 3 minutes per file opened until the right one is found.
          </p>
        </>
      )}
    </RubberBand>
  );
}
