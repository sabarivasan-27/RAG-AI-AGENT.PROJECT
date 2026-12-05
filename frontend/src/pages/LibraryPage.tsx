import { RotateCw, Search, Sparkles, Trash2, Upload, X } from "lucide-react";
import { useEffect, useState } from "react";
import { api, type Doc, type SourceType } from "../api";
import { Button, Card, EmptyState, ErrorBox, PageHeader, SourceBadge, Spinner, inputClass } from "../components/ui";

const TYPES: SourceType[] = ["meeting", "email", "chat", "document", "report", "decision"];

export default function LibraryPage() {
  const [docs, setDocs] = useState<Doc[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [files, setFiles] = useState<File[]>([]);
  const [meta, setMeta] = useState({ source_type: "document" as SourceType, project: "", doc_date: "" });
  const [note, setNote] = useState({ title: "", text: "" });
  const [busy, setBusy] = useState(false);
  const [open, setOpen] = useState<Doc | null>(null);
  const [dragging, setDragging] = useState(false);
  const [search, setSearch] = useState("");
  const [typeFilter, setTypeFilter] = useState<SourceType | "all">("all");

  const retryDoc = (api as unknown as { retryDocument?: (id: string) => Promise<unknown> }).retryDocument;

  const filteredDocs = docs.filter((d) => {
    if (typeFilter !== "all" && d.source_type !== typeFilter) return false;
    const q = search.trim().toLowerCase();
    if (!q) return true;
    return (
      d.title.toLowerCase().includes(q) ||
      (d.summary ?? "").toLowerCase().includes(q)
    );
  });

  const refresh = () => api.documents().then(setDocs).catch((e) => setError(e.message));
  useEffect(() => {
    refresh();
    const t = setInterval(refresh, 4000);
    return () => clearInterval(t);
  }, []);

  const run = async (fn: () => Promise<unknown>) => {
    setBusy(true);
    setError(null);
    try {
      await fn();
      await refresh();
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(false);
    }
  };

  const metaFields = (
    <div className="grid grid-cols-3 gap-3">
      <select className={inputClass} value={meta.source_type}
        onChange={(e) => setMeta({ ...meta, source_type: e.target.value as SourceType })}>
        {TYPES.map((t) => <option key={t} value={t}>{t}</option>)}
      </select>
      <input className={inputClass} placeholder="Project (optional)" value={meta.project}
        onChange={(e) => setMeta({ ...meta, project: e.target.value })} />
      <input className={inputClass} type="date" value={meta.doc_date}
        onChange={(e) => setMeta({ ...meta, doc_date: e.target.value })} />
    </div>
  );

  return (
    <div className="mx-auto max-w-6xl">
      <PageHeader
        title="Library"
        subtitle="Add meetings, emails, chats, reports and documents. Each one is read, linked into the graph, and its decisions are captured."
        action={<Button variant="secondary" loading={busy} onClick={() => run(api.loadDemo)}><Sparkles className="h-4 w-4" /> Load demo data</Button>}
      />
      <ErrorBox error={error} />

      <div className="mb-8 mt-4 grid gap-6 md:grid-cols-2">
        <Card className="space-y-3">
          <h2 className="font-medium text-white">Upload files</h2>
          <label
            onDragOver={(e) => {
              e.preventDefault();
              setDragging(true);
            }}
            onDragLeave={() => setDragging(false)}
            onDrop={(e) => {
              e.preventDefault();
              setDragging(false);
              const dropped = Array.from(e.dataTransfer.files ?? []);
              if (dropped.length) setFiles(dropped);
            }}
            className={`flex cursor-pointer flex-col items-center gap-2 rounded-lg border border-dashed p-6 text-sm transition-colors ${
              dragging
                ? "border-indigo-400 bg-indigo-500/10 text-indigo-200"
                : "border-slate-700 text-slate-400 hover:border-indigo-400"
            }`}
          >
            <Upload className="h-6 w-6" />
            {files.length ? files.map((f) => f.name).join(", ") : "PDF, DOCX, XLSX, CSV, TXT, MD, EML, JSON chat export"}
            <input type="file" multiple className="hidden" accept=".pdf,.docx,.xlsx,.csv,.txt,.md,.eml,.json"
              onChange={(e) => setFiles(Array.from(e.target.files ?? []))} />
          </label>
          {metaFields}
          <Button disabled={!files.length} loading={busy}
            onClick={() => run(async () => { await api.upload(files, meta); setFiles([]); })}>
            Add to memory
          </Button>
        </Card>

        <Card className="space-y-3">
          <h2 className="font-medium text-white">Paste meeting notes or a message</h2>
          <input className={inputClass} placeholder="Title, e.g. Weekly sync 12 May" value={note.title}
            onChange={(e) => setNote({ ...note, title: e.target.value })} />
          <textarea className={`${inputClass} h-28`} placeholder="Paste text here…" value={note.text}
            onChange={(e) => setNote({ ...note, text: e.target.value })} />
          {metaFields}
          <Button disabled={!note.title || !note.text} loading={busy}
            onClick={() => run(async () => { await api.addText({ ...note, ...meta }); setNote({ title: "", text: "" }); })}>
            Add to memory
          </Button>
        </Card>
      </div>

      {docs.length === 0 ? (
        <EmptyState title="No documents yet" hint="Upload files or load the demo data to get started." />
      ) : (
        <div className="space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="relative min-w-[240px] flex-1">
              <Search className="absolute left-3 top-2.5 h-4 w-4 text-slate-500" />
              <input
                className={`${inputClass} pl-9`}
                placeholder="Search documents by title or summary…"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
              />
            </div>
            <div className="flex flex-wrap gap-1.5">
              <button
                type="button"
                onClick={() => setTypeFilter("all")}
                className={`rounded-full border px-3 py-1 text-xs capitalize transition ${
                  typeFilter === "all"
                    ? "border-indigo-400 bg-indigo-500/20 text-indigo-200"
                    : "border-slate-700 text-slate-400 hover:border-slate-500"
                }`}
              >
                All ({docs.length})
              </button>
              {TYPES.map((t) => (
                <button
                  key={t}
                  type="button"
                  onClick={() => setTypeFilter(typeFilter === t ? "all" : t)}
                  className={`rounded-full border px-3 py-1 text-xs capitalize transition ${
                    typeFilter === t
                      ? "border-indigo-400 bg-indigo-500/20 text-indigo-200"
                      : "border-slate-700 text-slate-400 hover:border-slate-500"
                  }`}
                >
                  {t}
                </button>
              ))}
            </div>
          </div>

          <Card className="p-0">
            <table className="w-full text-left text-sm">
              <thead className="border-b border-slate-800 text-xs uppercase text-slate-500">
                <tr><th className="p-3">Document</th><th>Type</th><th>Project</th><th>Date</th><th>Status</th><th /></tr>
              </thead>
              <tbody>
                {filteredDocs.length === 0 ? (
                  <tr>
                    <td colSpan={6} className="p-6 text-center text-sm text-slate-400">
                      No documents match the current search or filter.
                    </td>
                  </tr>
                ) : filteredDocs.map((d) => (
                  <tr key={d.id} className="border-b border-slate-800/60 hover:bg-slate-900">
                    <td className="cursor-pointer p-3 text-slate-100" onClick={() => api.document(d.id).then(setOpen)}>
                      {d.title}
                      {d.summary && <p className="mt-1 line-clamp-1 text-xs text-slate-500">{d.summary}</p>}
                    </td>
                    <td><SourceBadge type={d.source_type} /></td>
                    <td className="text-slate-400">{d.project ?? "–"}</td>
                    <td className="text-slate-400">{d.doc_date ?? "–"}</td>
                    <td>
                      {d.status === "processing" && <Spinner label="processing" />}
                      {d.status === "ready" && <span className="text-emerald-400">ready</span>}
                      {d.status === "failed" && <span className="text-rose-400" title={d.error ?? ""}>failed</span>}
                    </td>
                    <td className="pr-3 text-right">
                      <div className="inline-flex items-center gap-1">
                        {d.status === "failed" && retryDoc && (
                          <Button variant="ghost" title="Retry" onClick={() => run(() => retryDoc(d.id))}>
                            <RotateCw className="h-4 w-4 text-amber-300" />
                          </Button>
                        )}
                        <Button variant="ghost" title="Delete" onClick={() => {
                          if (confirm(`Remove "${d.title}" from memory?`)) run(() => api.deleteDocument(d.id));
                        }}>
                          <Trash2 className="h-4 w-4" />
                        </Button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </Card>
        </div>
      )}

      {open && (
        <div className="fixed inset-0 z-50 flex justify-end bg-black/50" onClick={() => setOpen(null)}>
          <div className="h-full w-full max-w-2xl overflow-y-auto bg-slate-900 p-6" onClick={(e) => e.stopPropagation()}>
            <div className="mb-4 flex items-start justify-between gap-4">
              <div>
                <h2 className="text-lg font-semibold text-white">{open.title}</h2>
                <p className="text-sm text-slate-400">{open.doc_date ?? "undated"} · {open.project ?? "no project"}</p>
              </div>
              <Button variant="ghost" onClick={() => setOpen(null)}><X className="h-4 w-4" /></Button>
            </div>
            {open.error && <ErrorBox error={open.error} />}
            {open.summary && <p className="mb-4 text-sm text-slate-200">{open.summary}</p>}
            {open.people.length > 0 && <p className="mb-4 text-sm text-slate-400">People: {open.people.join(", ")}</p>}
            {open.decisions && open.decisions.length > 0 && (
              <div className="mb-4 space-y-2">
                <h3 className="font-medium text-white">Decisions</h3>
                {open.decisions.map((d) => (
                  <Card key={d.id} className="p-3 text-sm">
                    <p className="text-slate-100">{d.decision}</p>
                    {d.rationale && <p className="mt-1 text-xs text-slate-400">Why: {d.rationale}</p>}
                  </Card>
                ))}
              </div>
            )}
            <pre className="whitespace-pre-wrap rounded-lg bg-slate-950 p-4 text-xs text-slate-300">{open.text}</pre>
          </div>
        </div>
      )}
    </div>
  );
}
