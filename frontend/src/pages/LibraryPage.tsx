import { RotateCw, Search, Sparkles, Trash2, Upload, X } from "lucide-react";
import { useCallback, useEffect, useState } from "react";
import { api, type Doc, type SourceType } from "../api";
import {
  Badge,
  Button,
  Card,
  EmptyState,
  ErrorBanner,
  PageHeader,
  Skeleton,
  SourceBadge,
  Spinner,
  inputClass,
} from "../components/ui";
import { SAMPLE_DOCS } from "../sampleFallback";

const TYPES: SourceType[] = ["meeting", "email", "chat", "document", "report", "decision"];

export default function LibraryPage() {
  const [docs, setDocs] = useState<Doc[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [files, setFiles] = useState<File[]>([]);
  const [meta, setMeta] = useState({ source_type: "document" as SourceType, project: "", doc_date: "" });
  const [note, setNote] = useState({ title: "", text: "" });
  const [busy, setBusy] = useState(false);
  const [open, setOpen] = useState<Doc | null>(null);
  const [dragging, setDragging] = useState(false);
  const [search, setSearch] = useState("");
  const [typeFilter, setTypeFilter] = useState<SourceType | "all">("all");

  const retryDoc = api.retryDocument;

  const refresh = useCallback(async () => {
    try {
      const list = await api.documents();
      setDocs(list);
      setError(null);
    } catch (e) {
      setError((e as Error).message);
      setDocs((prev) => prev ?? SAMPLE_DOCS);
    }
  }, []);

  useEffect(() => {
    refresh();
    const t = setInterval(refresh, 4000);
    return () => clearInterval(t);
  }, [refresh]);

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

  const filteredDocs = (docs ?? []).filter((d) => {
    if (typeFilter !== "all" && d.source_type !== typeFilter) return false;
    const q = search.trim().toLowerCase();
    if (!q) return true;
    return d.title.toLowerCase().includes(q) || (d.summary ?? "").toLowerCase().includes(q);
  });

  const metaFields = (
    <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
      <select
        aria-label="Source type"
        className={inputClass}
        value={meta.source_type}
        onChange={(e) => setMeta({ ...meta, source_type: e.target.value as SourceType })}
      >
        {TYPES.map((t) => (
          <option key={t} value={t}>
            {t}
          </option>
        ))}
      </select>
      <input
        aria-label="Project name"
        className={inputClass}
        placeholder="Project (optional)"
        value={meta.project}
        onChange={(e) => setMeta({ ...meta, project: e.target.value })}
      />
      <input
        aria-label="Document date"
        className={inputClass}
        type="date"
        value={meta.doc_date}
        onChange={(e) => setMeta({ ...meta, doc_date: e.target.value })}
      />
    </div>
  );

  return (
    <div>
      <PageHeader
        title="Library"
        subtitle="Add meetings, emails, chats, reports, and documents. Each one is read, linked into the graph, and its decisions are captured."
        action={
          <Button variant="secondary" loading={busy} onClick={() => run(api.loadDemo)}>
            <Sparkles className="h-4 w-4" strokeWidth={1.5} /> Load demo data
          </Button>
        }
      />

      <ErrorBanner
        error={error}
        onRetry={refresh}
        fallbackNote="Showing sample documents below."
      />

      <div className="mb-8 grid grid-cols-1 gap-6 lg:grid-cols-2">
        <Card className="space-y-4">
          <h2 className="font-serif-heading text-lg font-medium text-[var(--color-text)]">Upload files</h2>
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
            className={`flex cursor-pointer flex-col items-center gap-2 rounded-[8px] border border-dashed p-6 text-center text-sm transition-colors ${
              dragging
                ? "border-[var(--color-accent)] bg-[var(--color-accent-soft)] text-[var(--color-accent-text)]"
                : "border-[var(--color-border-strong)] bg-[var(--color-bg)] text-[var(--color-text-muted)] hover:border-[var(--color-accent)]"
            }`}
          >
            <Upload className="h-6 w-6" strokeWidth={1.5} />
            <span>
              {files.length
                ? files.map((f) => f.name).join(", ")
                : "Drop files here or click to browse (PDF, DOCX, XLSX, CSV, TXT, MD, EML, JSON)"}
            </span>
            <input
              type="file"
              multiple
              className="hidden"
              accept=".pdf,.docx,.xlsx,.csv,.txt,.md,.eml,.json"
              onChange={(e) => setFiles(Array.from(e.target.files ?? []))}
            />
          </label>
          {metaFields}
          <Button
            disabled={!files.length}
            loading={busy}
            onClick={() =>
              run(async () => {
                await api.upload(files, meta);
                setFiles([]);
              })
            }
          >
            Add to memory
          </Button>
        </Card>

        <Card className="space-y-4">
          <h2 className="font-serif-heading text-lg font-medium text-[var(--color-text)]">
            Paste meeting notes or a message
          </h2>
          <input
            aria-label="Note title"
            className={inputClass}
            placeholder="Title, e.g. Weekly sync 12 May"
            value={note.title}
            onChange={(e) => setNote({ ...note, title: e.target.value })}
          />
          <textarea
            aria-label="Note content"
            className={`${inputClass} h-28`}
            placeholder="Paste transcript or notes here…"
            value={note.text}
            onChange={(e) => setNote({ ...note, text: e.target.value })}
          />
          {metaFields}
          <Button
            disabled={!note.title || !note.text}
            loading={busy}
            onClick={() =>
              run(async () => {
                await api.addText({ ...note, ...meta });
                setNote({ title: "", text: "" });
              })
            }
          >
            Add to memory
          </Button>
        </Card>
      </div>

      {!docs ? (
        <Card className="space-y-3">
          <Skeleton className="h-10 w-full" />
          <Skeleton className="h-10 w-full" />
          <Skeleton className="h-10 w-full" />
        </Card>
      ) : docs.length === 0 ? (
        <EmptyState
          title="Add your first project"
          hint="Upload a meeting transcript and the decisions show up here."
        />
      ) : (
        <div className="space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="relative min-w-[240px] flex-1">
              <Search
                className="pointer-events-none absolute left-3 top-2.5 h-4 w-4 text-[var(--color-text-muted)]"
                strokeWidth={1.5}
              />
              <input
                aria-label="Search documents"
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
                className={`rounded-full border px-3 py-1 text-xs font-medium transition-colors ${
                  typeFilter === "all"
                    ? "border-[var(--color-accent)] bg-[var(--color-accent-soft)] text-[var(--color-accent-text)]"
                    : "border-[var(--color-border)] bg-[var(--color-surface)] text-[var(--color-text-muted)] hover:text-[var(--color-text)]"
                }`}
              >
                All ({docs.length})
              </button>
              {TYPES.map((t) => (
                <button
                  key={t}
                  type="button"
                  onClick={() => setTypeFilter(typeFilter === t ? "all" : t)}
                  className={`rounded-full border px-3 py-1 text-xs font-medium capitalize transition-colors ${
                    typeFilter === t
                      ? "border-[var(--color-accent)] bg-[var(--color-accent-soft)] text-[var(--color-accent-text)]"
                      : "border-[var(--color-border)] bg-[var(--color-surface)] text-[var(--color-text-muted)] hover:text-[var(--color-text)]"
                  }`}
                >
                  {t}
                </button>
              ))}
            </div>
          </div>

          <Card className="overflow-x-auto p-0">
            <table className="w-full text-left text-sm">
              <thead className="border-b border-[var(--color-border)] bg-[var(--color-bg)] text-xs font-medium text-[var(--color-text-muted)]">
                <tr>
                  <th className="p-3.5">Document</th>
                  <th className="p-3.5">Type</th>
                  <th className="p-3.5">Project</th>
                  <th className="p-3.5">Date</th>
                  <th className="p-3.5">Status</th>
                  <th className="p-3.5" />
                </tr>
              </thead>
              <tbody className="divide-y divide-[var(--color-border)]">
                {filteredDocs.length === 0 ? (
                  <tr>
                    <td colSpan={6} className="p-6 text-center text-sm text-[var(--color-text-muted)]">
                      No documents match the current search or filter.
                    </td>
                  </tr>
                ) : (
                  filteredDocs.map((d) => (
                    <tr key={d.id} className="hover:bg-[var(--color-bg)]">
                      <td
                        className="cursor-pointer p-3.5 text-[var(--color-text)]"
                        onClick={() => api.document(d.id).then(setOpen).catch(() => setOpen(d))}
                      >
                        <span className="font-medium">{d.title}</span>
                        {d.summary && (
                          <p className="mt-1 line-clamp-1 text-xs text-[var(--color-text-muted)]">{d.summary}</p>
                        )}
                      </td>
                      <td className="p-3.5">
                        <SourceBadge type={d.source_type} />
                      </td>
                      <td className="p-3.5 text-[var(--color-text-muted)]">{d.project ?? "–"}</td>
                      <td className="p-3.5 text-[var(--color-text-muted)]">{d.doc_date ?? "–"}</td>
                      <td className="p-3.5">
                        {d.status === "processing" && <Spinner label="reading" />}
                        {d.status === "ready" && <Badge tone="success">Ready</Badge>}
                        {d.status === "failed" && (
                          <span title={d.error ?? ""}>
                            <Badge tone="danger">Failed</Badge>
                          </span>
                        )}
                      </td>
                      <td className="p-3.5 text-right">
                        <div className="inline-flex items-center gap-1">
                          {d.status === "failed" && (
                            <Button
                              variant="ghost"
                              aria-label={`Retry ${d.title}`}
                              title="Retry"
                              onClick={() => run(() => retryDoc(d.id))}
                            >
                              <RotateCw className="h-4 w-4 text-[var(--color-accent)]" strokeWidth={1.5} />
                            </Button>
                          )}
                          <Button
                            variant="ghost"
                            aria-label={`Remove ${d.title}`}
                            title="Delete"
                            onClick={() => {
                              if (confirm(`Remove "${d.title}" from memory?`)) run(() => api.deleteDocument(d.id));
                            }}
                          >
                            <Trash2 className="h-4 w-4" strokeWidth={1.5} />
                          </Button>
                        </div>
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </Card>
        </div>
      )}

      {open && (
        <div
          className="fixed inset-0 z-50 flex justify-end bg-black/25"
          onClick={() => setOpen(null)}
          role="dialog"
          aria-modal="true"
          aria-label={open.title}
        >
          <div
            className="h-full w-full max-w-2xl overflow-y-auto border-l border-[var(--color-border)] bg-[var(--color-surface)] p-6"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="mb-4 flex items-start justify-between gap-4">
              <div>
                <h2 className="font-serif-heading text-xl font-semibold text-[var(--color-text)]">{open.title}</h2>
                <p className="mt-0.5 text-sm text-[var(--color-text-muted)]">
                  {open.doc_date ?? "Undated"} · {open.project ?? "No project"}
                </p>
              </div>
              <Button variant="ghost" aria-label="Close document" onClick={() => setOpen(null)}>
                <X className="h-4 w-4" strokeWidth={1.5} />
              </Button>
            </div>
            {open.error && <ErrorBanner error={open.error} />}
            {open.summary && <p className="mb-4 text-sm leading-relaxed text-[var(--color-text)]">{open.summary}</p>}
            {open.people.length > 0 && (
              <p className="mb-4 text-sm text-[var(--color-text-muted)]">People: {open.people.join(", ")}</p>
            )}
            {open.decisions && open.decisions.length > 0 && (
              <div className="mb-4 space-y-2">
                <h3 className="font-serif-heading text-base font-medium text-[var(--color-text)]">Decisions</h3>
                {open.decisions.map((d) => (
                  <Card key={d.id} className="p-3 text-sm">
                    <p className="text-[var(--color-text)]">{d.decision}</p>
                    {d.rationale && (
                      <p className="mt-1 text-xs text-[var(--color-text-muted)]">Why: {d.rationale}</p>
                    )}
                  </Card>
                ))}
              </div>
            )}
            <pre className="whitespace-pre-wrap rounded-[8px] border border-[var(--color-border)] bg-[var(--color-bg)] p-4 text-xs leading-relaxed text-[var(--color-text)]">
              {open.text || "Full text is available when connected to the backend."}
            </pre>
          </div>
        </div>
      )}
    </div>
  );
}
