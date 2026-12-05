import { Check, Play, X } from "lucide-react";
import { useEffect, useState } from "react";
import { api, type EvalState } from "../api";
import { Button, Card, ErrorBox, PageHeader, Spinner, Stat } from "../components/ui";

const pct = (v: number | null | undefined) => (v == null ? "–" : `${Math.round(v * 100)}%`);

export default function ImpactPage() {
  const [state, setState] = useState<EvalState | null>(null);
  const [error, setError] = useState<string | null>(null);

  const refresh = () => api.evalState().then(setState).catch((e) => setError(e.message));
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
    <div className="mx-auto max-w-6xl">
      <PageHeader
        title="Impact"
        subtitle={`Measured on ${s?.questions ?? 16} real questions about the demo company: OrgMemory vs. searching files by keyword.`}
        action={<Button onClick={start} loading={state?.running}><Play className="h-4 w-4" /> Run benchmark</Button>}
      />
      <ErrorBox error={error || state?.error} />
      {state?.running && <Spinner label="Asking every question and grading the answers…" />}
      {!r && !state?.running && (
        <Card><p className="text-sm text-slate-400">Load the demo data, then click "Run benchmark".</p></Card>
      )}

      {s && (
        <>
          <div className="mb-6 mt-4 grid grid-cols-2 gap-4 md:grid-cols-4">
            <Stat label="Correct answers (OrgMemory)" value={pct(s.memory_accuracy)} hint="graded by an AI judge" />
            <Stat label="Right file in top 3 (keyword search)" value={pct(s.keyword_top3_hit)} hint="and you still have to read it" />
            <Stat label="Time per answer" value={`${s.avg_memory_seconds}s`} hint={`vs ~${s.avg_manual_minutes} min reading files`} />
            <Stat label="Multi-document questions" value={pct(s.multi_hop_memory_accuracy)}
              hint={`keyword search: ${pct(s.multi_hop_keyword_top3_hit)}`} />
          </div>

          <Card className="mb-6">
            <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
              <h2 className="font-medium text-white">OrgMemory vs Keyword Search</h2>
              <div className="flex items-center gap-4 text-xs text-slate-300">
                <span className="flex items-center gap-1.5">
                  <span className="h-2.5 w-2.5 rounded-sm bg-indigo-500" /> OrgMemory
                </span>
                <span className="flex items-center gap-1.5">
                  <span className="h-2.5 w-2.5 rounded-sm bg-slate-500" /> Keyword search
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
                    <span className="font-medium text-slate-200">{m.label}</span>
                    <span className="text-slate-400">{m.summary}</span>
                  </div>
                  <div className="space-y-1">
                    <div className="flex items-center gap-2">
                      <div className="h-3 flex-1 overflow-hidden rounded-full bg-slate-800">
                        <div className="h-full rounded-full bg-indigo-500 transition-all" style={{ width: `${m.memPct}%` }} />
                      </div>
                      <span className="w-24 text-right text-xs text-indigo-300">{m.memLabel}</span>
                    </div>
                    <div className="flex items-center gap-2">
                      <div className="h-3 flex-1 overflow-hidden rounded-full bg-slate-800">
                        <div className="h-full rounded-full bg-slate-500 transition-all" style={{ width: `${m.kwPct}%` }} />
                      </div>
                      <span className="w-24 text-right text-xs text-slate-400">{m.kwLabel}</span>
                    </div>
                  </div>
                </div>
              ))}
            </div>
            <p className="mt-4 text-xs text-slate-500">
              How we measured: {s.questions} questions graded by an AI judge; manual keyword-search time assumes 3 minutes per file opened until the answer is found.
            </p>
          </Card>

          <Card className="p-0">
            <table className="w-full text-left text-sm">
              <thead className="border-b border-slate-800 text-xs uppercase text-slate-500">
                <tr><th className="p-3">Question</th><th>OrgMemory</th><th>Keyword top 3</th><th>Time</th></tr>
              </thead>
              <tbody>
                {r.rows.map((row) => (
                  <tr key={row.question} className="border-b border-slate-800/60 align-top">
                    <td className="p-3">
                      <p className="text-slate-100">{row.question}</p>
                      <p className="mt-1 text-xs text-slate-500">Expected: {row.expected}</p>
                      {row.error && <p className="mt-1 text-xs text-rose-300">{row.error}</p>}
                    </td>
                    <td className="py-3">{row.memory_correct ? <Check className="h-4 w-4 text-emerald-400" /> : <X className="h-4 w-4 text-rose-400" />}</td>
                    <td className="py-3">{row.keyword_top3_hit ? <Check className="h-4 w-4 text-emerald-400" /> : <X className="h-4 w-4 text-rose-400" />}</td>
                    <td className="py-3 pr-3 text-slate-400">{row.memory_seconds}s</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </Card>
          <p className="mt-3 text-xs text-slate-500">Last run {r.ran_at}. Manual time assumes 3 minutes per file opened until the right one is found.</p>
        </>
      )}
    </div>
  );
}
