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
        subtitle="Measured on 12 real questions about the demo company: OrgMemory vs. searching files by keyword."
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
