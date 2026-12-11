import { Maximize2 } from "lucide-react";
import { useEffect, useMemo, useRef, useState } from "react";
import ForceGraph2D, { type ForceGraphMethods } from "react-force-graph-2d";
import { api, type GraphEdge, type GraphNode } from "../api";
import type { Navigate } from "../App";
import {
  Button,
  Card,
  CardSkeleton,
  EmptyState,
  ErrorBox,
  Input,
  PageHeader,
  Tag,
} from "../components/ui";

// Muted, desaturated palette legible on ivory bone-white (#F6F4EF)
const TYPE_COLORS: Record<string, string> = {
  person: "#2563EB",
  organization: "#A16207",
  project: "#1D7A4F",
  event: "#B93838",
  concept: "#0E7490",
  technology: "#4B5563",
  location: "#9A5B25",
  artifact: "#5C5B57",
};
const color = (type: string) => TYPE_COLORS[type] ?? "#5C5B57";

function hexWithAlpha(hex: string, alpha: number): string {
  const clean = hex.replace("#", "");
  if (clean.length !== 6) return hex;
  const r = parseInt(clean.slice(0, 2), 16);
  const g = parseInt(clean.slice(2, 4), 16);
  const b = parseInt(clean.slice(4, 6), 16);
  return `rgba(${r},${g},${b},${alpha})`;
}

export default function GraphPage({ initialLabel, navigate }: { initialLabel?: string; navigate: Navigate }) {
  const [data, setData] = useState<{ nodes: GraphNode[]; edges: GraphEdge[] } | null>(null);
  const [labels, setLabels] = useState<string[]>([]);
  const [label, setLabel] = useState(initialLabel ?? "*");
  const [search, setSearch] = useState(initialLabel ?? "");
  const [selected, setSelected] = useState<GraphNode | null>(null);
  const [hiddenTypes, setHiddenTypes] = useState<Set<string>>(new Set());
  const [error, setError] = useState<string | null>(null);
  const box = useRef<HTMLDivElement>(null);
  const fgRef = useRef<ForceGraphMethods | undefined>(undefined);
  const zoomed = useRef(false);
  const lastClick = useRef<{ id: string; ts: number } | null>(null);
  const [size, setSize] = useState({ w: 800, h: 600 });

  useEffect(() => {
    api.graphLabels().then(setLabels).catch(() => undefined);
  }, []);

  const fetchGraph = () => {
    setData(null);
    setError(null);
    zoomed.current = false;
    api
      .graph(label, 300)
      .then(setData)
      .catch((e) => setError((e as Error).message));
  };

  useEffect(() => {
    fetchGraph();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [label]);

  useEffect(() => {
    const measure = () => box.current && setSize({ w: box.current.clientWidth, h: box.current.clientHeight });
    measure();
    window.addEventListener("resize", measure);
    return () => window.removeEventListener("resize", measure);
  }, [data]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") setSelected(null);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);

  const graphData = useMemo(() => {
    const visibleNodes = (data?.nodes ?? []).filter((n) => !hiddenTypes.has(n.type));
    const visibleIds = new Set(visibleNodes.map((n) => n.id));
    return {
      nodes: visibleNodes.map((n) => ({ ...n })),
      links: (data?.edges ?? [])
        .filter((e) => visibleIds.has(e.source) && visibleIds.has(e.target))
        .map((e) => ({ ...e })),
    };
  }, [data, hiddenTypes]);

  const degree = useMemo(() => {
    const d: Record<string, number> = {};
    data?.edges.forEach((e) => {
      d[e.source] = (d[e.source] ?? 0) + 1;
      d[e.target] = (d[e.target] ?? 0) + 1;
    });
    return d;
  }, [data]);

  const neighborIds = useMemo(() => {
    if (!selected || !data) return null;
    const ids = new Set<string>([selected.id]);
    data.edges.forEach((e) => {
      if (e.source === selected.id) ids.add(e.target);
      if (e.target === selected.id) ids.add(e.source);
    });
    return ids;
  }, [selected, data]);

  const related = selected && data ? data.edges.filter((e) => e.source === selected.id || e.target === selected.id) : [];
  const relatedByType = useMemo(() => {
    if (!selected || !data) return [];
    const nodeMap = new Map(data.nodes.map((n) => [n.id, n]));
    const counts: Record<string, number> = {};
    related.forEach((e) => {
      const otherId = e.source === selected.id ? e.target : e.source;
      const t = nodeMap.get(otherId)?.type || "entity";
      counts[t] = (counts[t] ?? 0) + 1;
    });
    return Object.entries(counts).sort((a, b) => b[1] - a[1]);
  }, [selected, data, related]);

  const types = Array.from(new Set(data?.nodes.map((n) => n.type) ?? [])).filter(Boolean);

  const toggleType = (t: string) => {
    setHiddenTypes((prev) => {
      const next = new Set(prev);
      if (next.has(t)) next.delete(t);
      else next.add(t);
      return next;
    });
  };

  return (
    <div className="space-y-6">
      <PageHeader
        title="Knowledge Graph"
        subtitle="People, projects, tools and decisions, and how they connect across every document."
        action={
          <form
            className="flex items-center gap-2"
            onSubmit={(e) => {
              e.preventDefault();
              setLabel(search.trim() || "*");
            }}
          >
            <Input
              list="labels"
              className="w-56 !rounded-full border-[var(--glass-border)] bg-[var(--glass-bg)] px-4 backdrop-blur-md sm:w-64"
              placeholder="Focus on a person or topic…"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
            />
            <datalist id="labels">
              {labels.map((l) => (
                <option key={l} value={l} />
              ))}
            </datalist>
            <Button type="submit" variant="primary" className="rounded-full px-4">
              Focus
            </Button>
            <Button
              type="button"
              variant="secondary"
              className="rounded-full px-4"
              onClick={() => {
                setSearch("");
                setLabel("*");
              }}
            >
              All
            </Button>
          </form>
        }
      />
      <ErrorBox error={error} onRetry={fetchGraph} />

      <div className="grid gap-6 lg:grid-cols-[1fr_340px]">
        <div
          ref={box}
          className="relative h-[72vh] overflow-hidden rounded-[var(--radius-lg)] border border-[var(--border)] bg-[var(--bg)]"
        >
          {!data && !error && (
            <div className="p-6">
              <CardSkeleton rows={5} />
            </div>
          )}
          {data && data.nodes.length === 0 && (
            <div className="p-6">
              <EmptyState
                title="The graph is empty"
                hint="Add documents in the Library first."
                action={
                  <Button variant="secondary" onClick={() => navigate("library")}>
                    Go to Library
                  </Button>
                }
              />
            </div>
          )}
          {data && data.nodes.length > 0 && (
            <ForceGraph2D
              ref={fgRef}
              graphData={graphData}
              width={size.w}
              height={size.h}
              backgroundColor="#F6F4EF"
              nodeId="id"
              linkSource="source"
              linkTarget="target"
              nodeVal={(n) => 2 + (degree[(n as GraphNode).id] ?? 0)}
              nodeColor={(n) => {
                const node = n as GraphNode;
                const base = color(node.type);
                if (neighborIds && !neighborIds.has(node.id)) return hexWithAlpha(base, 0.15);
                return base;
              }}
              linkColor={(l) => {
                if (!selected) return "rgba(24,24,27,0.18)";
                const src = typeof l.source === "object" ? (l.source as GraphNode).id : String(l.source);
                const tgt = typeof l.target === "object" ? (l.target as GraphNode).id : String(l.target);
                if (src === selected.id || tgt === selected.id) return "rgba(24,24,27,0.55)";
                return "rgba(24,24,27,0.05)";
              }}
              linkLabel={(l) => (l as unknown as GraphEdge).description}
              onBackgroundClick={() => setSelected(null)}
              onEngineStop={() => {
                if (!zoomed.current) {
                  zoomed.current = true;
                  fgRef.current?.zoomToFit(400);
                }
              }}
              onNodeClick={(n) => {
                const node = n as GraphNode;
                const now = Date.now();
                if (lastClick.current && lastClick.current.id === node.id && now - lastClick.current.ts < 350) {
                  setSearch(node.id);
                  setLabel(node.id);
                  lastClick.current = null;
                  return;
                }
                lastClick.current = { id: node.id, ts: now };
                setSelected(node);
              }}
              nodeCanvasObjectMode={() => "after"}
              nodeCanvasObject={(n, ctx, scale) => {
                const node = n as GraphNode & { x: number; y: number };
                if (scale < 1.2 && (degree[node.id] ?? 0) < 3) return;
                const faded = Boolean(neighborIds && !neighborIds.has(node.id));
                ctx.font = `${11 / scale}px Inter, sans-serif`;
                ctx.fillStyle = faded ? "rgba(24,24,27,0.18)" : "#18181B";
                ctx.textAlign = "center";
                ctx.fillText(node.id, node.x, node.y + 10 / scale);
              }}
            />
          )}
          <div className="absolute bottom-3 left-3 flex flex-wrap gap-1.5 text-[12px]">
            {types.map((t) => {
              const hidden = hiddenTypes.has(t);
              return (
                <button
                  key={t}
                  type="button"
                  onClick={() => toggleType(t)}
                  className={`flex items-center gap-1.5 rounded-full border border-[var(--border)] bg-[var(--surface)] px-3 py-1 text-[var(--text-muted)] transition-colors hover:border-[var(--border-strong)] hover:text-[var(--text)] ${
                    hidden ? "opacity-40 line-through" : ""
                  }`}
                >
                  <span className="h-2 w-2 rounded-full" style={{ background: color(t) }} /> {t}
                </button>
              );
            })}
          </div>
          {data && data.nodes.length > 0 && (
            <button
              type="button"
              onClick={() => fgRef.current?.zoomToFit(400)}
              title="Reset zoom"
              aria-label="Reset graph zoom"
              className="absolute bottom-3 right-3 inline-flex h-8 w-8 items-center justify-center rounded-[var(--radius-sm)] border border-[var(--border)] bg-[var(--surface)] text-[var(--text-muted)] transition-colors hover:border-[var(--border-strong)] hover:text-[var(--text)]"
            >
              <Maximize2 className="h-3.5 w-3.5" strokeWidth={1.5} />
            </button>
          )}
        </div>

        <Card className="h-[72vh] overflow-y-auto p-4">
          {!selected ? (
            <p className="text-[13px] text-[var(--text-muted)]">
              Click a node to inspect its description, sources, and connections.
            </p>
          ) : (
            <div className="space-y-4">
              <div>
                <p className="text-[12px] capitalize" style={{ color: color(selected.type) }}>
                  {selected.type || "entity"}
                </p>
                <h2 className="mt-0.5 text-[16px] font-medium text-[var(--text)]">{selected.id}</h2>
              </div>
              <p className="whitespace-pre-line text-[13px] leading-relaxed text-[var(--text-muted)]">
                {selected.description.replaceAll("<SEP>", "\n")}
              </p>
              <div className="flex gap-2">
                <Button
                  size="sm"
                  onClick={() => navigate("ask", `Tell me everything about ${selected.id}`)}
                >
                  Ask about this
                </Button>
                <Button
                  variant="secondary"
                  size="sm"
                  onClick={() => {
                    setSearch(selected.id);
                    setLabel(selected.id);
                  }}
                >
                  Focus
                </Button>
              </div>
              {selected.sources.length > 0 && (
                <div className="border-t border-[var(--border)] pt-3">
                  <h3 className="mb-1.5 text-[13px] font-medium text-[var(--text)]">Found in</h3>
                  <ul className="space-y-1 text-[12px]">
                    {selected.sources.map((s) => (
                      <li key={s}>
                        <button
                          type="button"
                          onClick={() => navigate("library")}
                          className="text-left text-[var(--focus)] hover:underline"
                        >
                          {s}
                        </button>
                      </li>
                    ))}
                  </ul>
                </div>
              )}
              <div className="border-t border-[var(--border)] pt-3">
                <h3 className="mb-2 text-[13px] font-medium text-[var(--text)]">
                  Connections ({related.length})
                </h3>
                {relatedByType.length > 0 && (
                  <div className="mb-2 flex flex-wrap gap-1.5">
                    {relatedByType.map(([t, count]) => (
                      <Tag key={t} type="neutral">
                        {t}: {count}
                      </Tag>
                    ))}
                  </div>
                )}
                <ul className="divide-y divide-[var(--border)]">
                  {related.map((e) => {
                    const other = e.source === selected.id ? e.target : e.source;
                    return (
                      <li key={e.id} className="py-2 text-[12px]">
                        <button
                          type="button"
                          className="font-medium text-[var(--focus)] hover:underline"
                          onClick={() => setSelected(data!.nodes.find((n) => n.id === other) ?? null)}
                        >
                          {other}
                        </button>
                        <p className="mt-0.5 text-[var(--text-muted)]">{e.description}</p>
                      </li>
                    );
                  })}
                </ul>
              </div>
            </div>
          )}
        </Card>
      </div>
    </div>
  );
}
