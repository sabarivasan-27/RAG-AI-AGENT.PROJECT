import { RotateCw, Search, Trash2, Upload, X } from "lucide-react";
import { useEffect, useState } from "react";
import { api, type Doc, type SourceType } from "../api";
import {
  Button,
  Card,
  CardSkeleton,
  DateInput,
  EmptyState,
  ErrorBox,
  Input,
  PageHeader,
  RubberBand,
  Select,
  Spinner,
  Tag,
  Textarea,
} from "../components/ui";

const TYPES: SourceType[] = ["meeting", "email", "chat", "document", "report", "decision"];

export default function LibraryPage() {
  const [docs, setDocs] = useState<Doc[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [files, setFiles] = useState<File[]>([]);
  const [meta, setMeta] = useState({ source_type: "document" as SourceType, project: "", doc_date: "" });
  const [note, setNote] = useState({ title: "", text: "" });
  const [busy, setBusy] = useState(false);
  const [open, setOpen] = useState<Doc | null>(null);
  const [confirmDeleteDoc, setConfirmDeleteDoc] = useState<Doc | null>(null);
  const [retryingId, setRetryingId] = useState<string | null>(null);
  const [dragging, setDragging] = useState(false);
  const [search, setSearch] = useState("");
  const [typeFilter, setTypeFilter] = useState<SourceType | "all">("all");

  const refresh = () => {
    api
      .documents()
      .then((d) => {
        setDocs(d);
        setError(null);
      })
      .catch((e) => {
        setError((e as Error).message);
        setDocs((cur) => cur ?? []);
      });
  };

  useEffect(() => {
    refresh();
    const t = setInterval(refresh, 4000);
    return () => clearInterval(t);
  }, []);

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") setOpen(null);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open]);

  const run = async (fn: () => Promise<unknown>) => {
    setBusy(true);
    setError(null);
    try {
      await fn();
      refresh();
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(false);
    }
  };

  const docList = docs ?? [];
  const filteredDocs = docList.filter((d) => {
    if (typeFilter !== "all" && d.source_type !== typeFilter) return false;
    const q = search.trim().toLowerCase();
    if (!q) return true;
    return d.title.toLowerCase().includes(q) || (d.summary ?? "").toLowerCase().includes(q);
  });

  const metaFields = (
    <div className="grid grid-cols-1 gap-3 sm:grid-cols-[0.9fr_1fr_1.25fr]">
      <Select
        aria-label="Source type"
        value={meta.source_type}
        onChange={(e) => setMeta({ ...meta, source_type: e.target.value as SourceType })}
      >
        {TYPES.map((t) => (
          <option key={t} value={t}>
            {t}
          </option>
        ))}
      </Select>
      <Input
        placeholder="Project (optional)"
        value={meta.project}
        onChange={(e) => setMeta({ ...meta, project: e.target.value })}
      />
      <DateInput
        aria-label="Document date"
        value={meta.doc_date}
        onChange={(e) => setMeta({ ...meta, doc_date: e.target.value })}
      />
    </div>
  );

  return (
    <RubberBand className="space-y-6">
      <PageHeader
        title="Library"
        subtitle="Add meetings, emails, chats, reports and documents. Each one is indexed into the graph and its decisions are captured."
      />
      <ErrorBox error={error} onRetry={refresh} />

      <div className="grid gap-6 md:grid-cols-2">
        <Card className="space-y-3 p-4">
          <h2 className="font-display text-[20px] font-medium leading-[1.3] text-[var(--text)]">Upload files</h2>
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
            className={`flex cursor-pointer flex-col items-center gap-2 rounded-[var(--radius-md)] border border-dashed p-6 text-center text-[13px] transition-colors ${
              dragging
                ? "border-[var(--focus)] bg-[var(--surface-hover)] text-[var(--text)]"
                : "border-[var(--border-strong)] bg-[var(--bg)] text-[var(--text-muted)] hover:border-[var(--text-muted)]"
            }`}
          >
            <Upload className="h-5 w-5" strokeWidth={1.5} />
            <span>
              {files.length
                ? files.map((f) => f.name).join(", ")
                : "Drop files or click to browse (PDF, DOCX, XLSX, CSV, TXT, MD, EML, JSON)"}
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

        <Card className="space-y-3 p-4">
          <h2 className="font-display text-[20px] font-medium leading-[1.3] text-[var(--text)]">Paste meeting notes or a message</h2>
          <Input
            placeholder="Title, e.g. Weekly sync 12 May"
            value={note.title}
            onChange={(e) => setNote({ ...note, title: e.target.value })}
          />
          <Textarea
            className="h-24"
            placeholder="Paste text here…"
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

      {docs === null ? (
        <CardSkeleton rows={5} />
      ) : docList.length === 0 ? (
        <EmptyState
          title="No documents yet"
          hint="Upload files or paste meeting notes above to get started."
        />
      ) : (
        <div className="space-y-4">
          {docList.some((d) => d.status === "processing" || d.status === "failed") && (
            <div className="flex flex-wrap items-center gap-4 rounded-[var(--radius-md)] border border-[var(--border)] bg-[var(--surface)] px-4 py-2 text-[12px] text-[var(--text-muted)]">
              <span>{docList.filter((d) => d.status === "ready").length} ready</span>
              {docList.some((d) => d.status === "processing") && (
                <span className="text-[var(--text)]">
                  {docList.filter((d) => d.status === "processing").length} processing…
                </span>
              )}
              {docList.some((d) => d.status === "failed") && (
                <>
                  <span className="text-[var(--danger)]">
                    {docList.filter((d) => d.status === "failed").length} failed
                  </span>
                  <Button
                    variant="secondary"
                    size="sm"
                    disabled={busy}
                    onClick={() =>
                      run(async () => {
                        const failed = docList.filter((d) => d.status === "failed");
                        for (const d of failed) {
                          await api.retryDocument(d.id);
                        }
                      })
                    }
                  >
                    <RotateCw className="h-3.5 w-3.5" strokeWidth={1.5} />
                    Retry all failed
                  </Button>
                </>
              )}
            </div>
          )}
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="relative min-w-[240px] flex-1">
              <Search
                className="pointer-events-none absolute left-3 top-3 h-4 w-4 text-[var(--text-muted)]"
                strokeWidth={1.5}
              />
              <Input
                className="pl-9"
                placeholder="Search documents by title or summary…"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
              />
            </div>
            <div className="flex flex-wrap gap-1.5">
              <button
                type="button"
                onClick={() => setTypeFilter("all")}
                className={`rounded-[var(--radius-sm)] border px-2.5 py-1 text-[12px] transition-colors ${
                  typeFilter === "all"
                    ? "border-[var(--text)] bg-[var(--surface-hover)] text-[var(--text)]"
                    : "border-[var(--border)] text-[var(--text-muted)] hover:bg-[var(--surface-hover)] hover:text-[var(--text)]"
                }`}
              >
                All ({docList.length})
              </button>
              {TYPES.map((t) => (
                <button
                  key={t}
                  type="button"
                  onClick={() => setTypeFilter(typeFilter === t ? "all" : t)}
                  className={`rounded-[var(--radius-sm)] border px-2.5 py-1 text-[12px] capitalize transition-colors ${
                    typeFilter === t
                      ? "border-[var(--text)] bg-[var(--surface-hover)] text-[var(--text)]"
                      : "border-[var(--border)] text-[var(--text-muted)] hover:bg-[var(--surface-hover)] hover:text-[var(--text)]"
                  }`}
                >
                  {t}
                </button>
              ))}
            </div>
          </div>

          <Card className="overflow-x-auto p-0">
            <table className="w-full text-left text-[13px]">
              <thead className="border-b border-[var(--border)] text-[12px] text-[var(--text-muted)]">
                <tr>
                  <th className="px-4 py-3 font-medium">Document</th>
                  <th className="px-3 py-3 font-medium">Type</th>
                  <th className="px-3 py-3 font-medium">Project</th>
                  <th className="px-3 py-3 font-medium">Date</th>
                  <th className="px-3 py-3 font-medium">Status</th>
                  <th className="px-4 py-3 font-medium" />
                </tr>
              </thead>
              <tbody className="divide-y divide-[var(--border)]">
                {filteredDocs.length === 0 ? (
                  <tr>
                    <td colSpan={6} className="p-6 text-center text-[13px] text-[var(--text-muted)]">
                      No documents match the current search or filter.
                    </td>
                  </tr>
                ) : (
                  filteredDocs.map((d) => (
                    <tr key={d.id} className="transition-colors hover:bg-[var(--surface-hover)]">
                      <td
                        className="cursor-pointer px-4 py-3 text-[var(--text)]"
                        onClick={() => api.document(d.id).then(setOpen)}
                      >
                        <p className="font-medium">{d.title}</p>
                        {d.status === "failed" && d.error ? (
                          <p className="mt-0.5 line-clamp-1 text-[12px] text-[var(--danger)]">
                            {d.error}
                          </p>
                        ) : (
                          d.summary && (
                            <p className="mt-0.5 line-clamp-1 text-[12px] text-[var(--text-muted)]">
                              {d.summary}
                            </p>
                          )
                        )}
                      </td>
                      <td className="px-3 py-3">
                        <Tag type={d.source_type} />
                      </td>
                      <td className="px-3 py-3 text-[var(--text-muted)]">{d.project || "–"}</td>
                      <td className="px-3 py-3 text-[var(--text-muted)]">{d.doc_date || "No date"}</td>
                      <td className="px-3 py-3">
                        {d.status === "processing" && <Spinner label="processing" />}
                        {d.status === "ready" && (
                          <span className="text-[12px] text-[var(--success)]">ready</span>
                        )}
                        {d.status === "failed" && (
                          <span className="text-[12px] text-[var(--danger)]" title={d.error ?? ""}>
                            failed
                          </span>
                        )}
                      </td>
                      <td className="px-4 py-3 text-right">
                        <div className="inline-flex items-center gap-1">
                          {d.status === "failed" && (
                            <Button
                              variant="ghost"
                              size="sm"
                              title="Retry"
                              aria-label={`Retry ${d.title}`}
                              disabled={retryingId === d.id}
                              onClick={async () => {
                                setRetryingId(d.id);
                                try {
                                  await run(() => api.retryDocument(d.id));
                                } finally {
                                  setRetryingId(null);
                                }
                              }}
                            >
                              <RotateCw
                                className={`h-4 w-4 text-[var(--warning)] ${
                                  retryingId === d.id ? "animate-spin" : ""
                                }`}
                                strokeWidth={1.5}
                              />
                            </Button>
                          )}
                          <Button
                            variant="ghost"
                            size="sm"
                            title="Delete"
                            aria-label={`Delete ${d.title}`}
                            className="hover:border-[var(--tag-decision-border)] hover:bg-[var(--tag-decision-bg)] hover:text-[var(--danger)]"
                            onClick={() => setConfirmDeleteDoc(d)}
                          >
                            <Trash2 className="h-4 w-4" strokeWidth={1.6} />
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

      {confirmDeleteDoc && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/25 p-4 backdrop-blur-[2px]"
          onClick={() => setConfirmDeleteDoc(null)}
        >
          <div
            role="dialog"
            aria-modal="true"
            aria-labelledby="delete-dialog-title"
            className="w-full max-w-md rounded-[12px] border border-[var(--border)] bg-[var(--surface)] p-5 shadow-[0_16px_40px_rgba(24,24,27,0.14)]"
            onClick={(e) => e.stopPropagation()}
          >
            <h2
              id="delete-dialog-title"
              className="font-display text-[20px] font-medium leading-[1.3] text-[var(--text)]"
            >
              Delete file?
            </h2>
            <p className="mt-2 text-[14px] leading-[1.5] text-[var(--text-muted)]">
              Are you sure you want to remove{" "}
              <span className="font-semibold text-[var(--text)]">"{confirmDeleteDoc.title}"</span> from memory?
            </p>
            <div className="mt-5 flex items-center justify-end gap-2">
              <Button variant="secondary" size="sm" onClick={() => setConfirmDeleteDoc(null)}>
                Cancel
              </Button>
              <Button
                size="sm"
                className="border-transparent bg-[var(--danger)] text-white hover:opacity-90"
                loading={busy}
                onClick={() => {
                  const targetId = confirmDeleteDoc.id;
                  setConfirmDeleteDoc(null);
                  run(() => api.deleteDocument(targetId));
                }}
              >
                Delete
              </Button>
            </div>
          </div>
        </div>
      )}

      {open && (
        <div
          className="fixed inset-0 z-50 flex justify-end bg-black/30"
          onClick={() => setOpen(null)}
        >
          <div
            role="dialog"
            aria-label={open.title}
            className="h-full w-full max-w-2xl overflow-y-auto border-l border-[var(--border)] bg-[var(--surface)] p-6"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="mb-4 flex items-start justify-between gap-4 border-b border-[var(--border)] pb-4">
              <div>
                <h2 className="text-[16px] font-medium text-[var(--text)]">{open.title}</h2>
                <p className="mt-1 text-[13px] text-[var(--text-muted)]">
                  {open.doc_date || "No date"} · {open.project || "No project"}
                </p>
              </div>
              <Button variant="ghost" size="sm" aria-label="Close drawer" onClick={() => setOpen(null)}>
                <X className="h-4 w-4" strokeWidth={1.5} />
              </Button>
            </div>
            {open.error && <div className="mb-4"><ErrorBox error={open.error} /></div>}
            {open.summary && <p className="mb-4 text-[14px] leading-relaxed text-[var(--text)]">{open.summary}</p>}
            {open.people.length > 0 && (
              <p className="mb-4 text-[13px] text-[var(--text-muted)]">
                People: {open.people.join(", ")}
              </p>
            )}
            {open.decisions && open.decisions.length > 0 && (
              <div className="mb-4 space-y-2">
                <h3 className="text-[14px] font-medium text-[var(--text)]">Decisions</h3>
                {open.decisions.map((d) => (
                  <Card key={d.id} className="bg-[var(--bg)] p-3">
                    <p className="text-[13px] text-[var(--text)]">{d.decision}</p>
                    {d.rationale && (
                      <p className="mt-1 text-[12px] text-[var(--text-muted)]">Why: {d.rationale}</p>
                    )}
                  </Card>
                ))}
              </div>
            )}
            <pre className="whitespace-pre-wrap rounded-[var(--radius-md)] border border-[var(--border)] bg-[var(--bg)] p-4 text-[12px] text-[var(--text-muted)]">
              {open.text}
            </pre>
          </div>
        </div>
      )}
    </RubberBand>
  );
}
