import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import ForceGraph2D, { type ForceGraphMethods } from "react-force-graph-2d";
import { api, type GraphEdge, type GraphNode } from "../api";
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
import { SAMPLE_GRAPH } from "../sampleFallback";

const TYPE_COLORS: Record<string, string> = {
  person: "#C4623A",
  organization: "#B07D2B",
  project: "#2F6B4F",
  event: "#9C5273",
  concept: "#3A6EA5",
  technology: "#6E5B8F",
  location: "#7A6A58",
};
const color = (type: string) => TYPE_COLORS[type] ?? "#5C564E";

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
  const [size, setSize] = useState({ w: 800, h: 560 });

  const loadGraph = useCallback(async () => {
    setData(null);
    zoomed.current = false;
    try {
      const res = await api.graph(label, 300);
      setData(res);
      setError(null);
    } catch (e) {
      setError((e as Error).message);
      setData(SAMPLE_GRAPH);
    }
  }, [label]);

  useEffect(() => {
    api.graphLabels().then(setLabels).catch(() => undefined);
  }, []);

  useEffect(() => {
    loadGraph();
  }, [loadGraph]);

  useEffect(() => {
    const measure = () => box.current && setSize({ w: box.current.clientWidth, h: box.current.clientHeight });
    measure();
    window.addEventListener("resize", measure);
    return () => window.removeEventListener("resize", measure);
  }, [data]);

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
    <div>
      <PageHeader
        title="Knowledge Graph"
        subtitle="People, projects, tools, and decisions, and how they connect across your documents."
        action={
          <form
            className="flex flex-wrap gap-2"
            onSubmit={(e) => {
              e.preventDefault();
              setLabel(search.trim() || "*");
            }}
          >
            <input
              list="labels"
              aria-label="Focus on a person or topic"
              className={`${inputClass} w-56 sm:w-64`}
              placeholder="Focus on a person or topic…"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
            />
            <datalist id="labels">
              {labels.map((l) => (
                <option key={l} value={l} />
              ))}
            </datalist>
            <Button type="submit">Focus</Button>
            <Button
              type="button"
              variant="secondary"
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

      <ErrorBanner
        error={error}
        onRetry={loadGraph}
        fallbackNote="Showing sample knowledge graph."
      />

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-[1fr_320px]">
        <div
          ref={box}
          className="relative h-[66vh] min-h-[420px] overflow-hidden rounded-[10px] border border-[var(--color-border)] bg-[var(--color-surface)]"
        >
          {!data && (
            <div className="space-y-3 p-6">
              <Skeleton className="h-6 w-40" />
              <Skeleton className="h-[52vh] w-full" />
            </div>
          )}
          {data && data.nodes.length === 0 && (
            <div className="p-6">
              <EmptyState
                title={label === "*" ? "Add your first project" : `Nothing found for "${label}"`}
                hint={
                  label === "*"
                    ? "Upload a meeting transcript and the people, projects, and relationships show up here."
                    : "Click All to reset."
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
              backgroundColor="#FFFFFF"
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
                if (!selected) return "rgba(92,86,78,0.22)";
                const src = typeof l.source === "object" ? (l.source as GraphNode).id : String(l.source);
                const tgt = typeof l.target === "object" ? (l.target as GraphNode).id : String(l.target);
                if (src === selected.id || tgt === selected.id) return "rgba(196,98,58,0.65)";
                return "rgba(92,86,78,0.06)";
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
                ctx.fillStyle = faded ? "rgba(28,26,23,0.18)" : "#1C1A17";
                ctx.textAlign = "center";
                ctx.fillText(node.id, node.x, node.y + 10 / scale);
              }}
            />
          )}
          <div className="absolute bottom-3 left-3 flex flex-wrap gap-2 text-xs">
            {types.map((t) => {
              const hidden = hiddenTypes.has(t);
              return (
                <button
                  key={t}
                  type="button"
                  onClick={() => toggleType(t)}
                  className={`flex items-center gap-1.5 rounded-full border border-[var(--color-border)] bg-[var(--color-surface)] px-2.5 py-1 text-[var(--color-text)] transition-opacity ${
                    hidden ? "opacity-40 line-through" : ""
                  }`}
                >
                  <span className="h-2 w-2 rounded-full" style={{ background: color(t) }} /> {t}
                </button>
              );
            })}
          </div>
        </div>

        <Card className="h-[66vh] min-h-[420px] overflow-y-auto">
          {!selected ? (
            <p className="text-sm text-[var(--color-text-muted)]">
              Click a node in the graph to inspect what your team knows about it.
            </p>
          ) : (
            <div className="space-y-4">
              <div>
                <Badge>{selected.type || "entity"}</Badge>
                <h2 className="mt-2 font-serif-heading text-xl font-semibold text-[var(--color-text)]">
                  {selected.id}
                </h2>
              </div>
              <p className="whitespace-pre-line text-sm leading-relaxed text-[var(--color-text-muted)]">
                {selected.description.replaceAll("<SEP>", "\n")}
              </p>
              <div className="flex flex-wrap gap-2">
                <Button onClick={() => navigate("ask", `Tell me everything about ${selected.id}`)}>
                  Ask about this
                </Button>
                <Button
                  variant="secondary"
                  onClick={() => {
                    setSearch(selected.id);
                    setLabel(selected.id);
                  }}
                >
                  Focus
                </Button>
              </div>
              {selected.sources.length > 0 && (
                <div>
                  <h3 className="mb-1.5 font-serif-heading text-sm font-medium text-[var(--color-text)]">
                    Found in
                  </h3>
                  <ul className="space-y-1 text-xs text-[var(--color-text-muted)]">
                    {selected.sources.map((s) => (
                      <li key={s}>
                        <button
                          type="button"
                          onClick={() => navigate("library")}
                          className="text-left text-[var(--color-accent-text)] hover:underline"
                        >
                          {s}
                        </button>
                      </li>
                    ))}
                  </ul>
                </div>
              )}
              <div>
                <h3 className="mb-2 font-serif-heading text-sm font-medium text-[var(--color-text)]">
                  Connections ({related.length})
                </h3>
                {relatedByType.length > 0 && (
                  <div className="mb-2.5 flex flex-wrap gap-1.5">
                    {relatedByType.map(([t, count]) => (
                      <Badge key={t}>
                        {t}: {count}
                      </Badge>
                    ))}
                  </div>
                )}
                <ul className="space-y-2.5">
                  {related.map((e) => {
                    const other = e.source === selected.id ? e.target : e.source;
                    return (
                      <li key={e.id} className="text-xs">
                        <button
                          type="button"
                          className="font-medium text-[var(--color-accent-text)] hover:underline"
                          onClick={() => setSelected(data?.nodes.find((n) => n.id === other) ?? null)}
                        >
                          {other}
                        </button>
                        <p className="mt-0.5 text-[var(--color-text-muted)]">{e.description}</p>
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
