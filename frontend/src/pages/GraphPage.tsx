import { useEffect, useMemo, useRef, useState } from "react";
import ForceGraph2D from "react-force-graph-2d";
import { api, type GraphEdge, type GraphNode } from "../api";
import type { Navigate } from "../App";
import { Button, Card, EmptyState, ErrorBox, PageHeader, Spinner, inputClass } from "../components/ui";

const TYPE_COLORS: Record<string, string> = {
  person: "#818cf8",
  organization: "#f59e0b",
  project: "#34d399",
  event: "#f472b6",
  concept: "#38bdf8",
  technology: "#a78bfa",
  location: "#fb923c",
};
const color = (type: string) => TYPE_COLORS[type] ?? "#94a3b8";

export default function GraphPage({ initialLabel, navigate }: { initialLabel?: string; navigate: Navigate }) {
  const [data, setData] = useState<{ nodes: GraphNode[]; edges: GraphEdge[] } | null>(null);
  const [labels, setLabels] = useState<string[]>([]);
  const [label, setLabel] = useState(initialLabel ?? "*");
  const [search, setSearch] = useState(initialLabel ?? "");
  const [selected, setSelected] = useState<GraphNode | null>(null);
  const [error, setError] = useState<string | null>(null);
  const box = useRef<HTMLDivElement>(null);
  const [size, setSize] = useState({ w: 800, h: 600 });

  useEffect(() => {
    api.graphLabels().then(setLabels).catch(() => undefined);
  }, []);

  useEffect(() => {
    setData(null);
    api.graph(label, 300).then(setData).catch((e) => setError(e.message));
  }, [label]);

  useEffect(() => {
    const measure = () => box.current && setSize({ w: box.current.clientWidth, h: box.current.clientHeight });
    measure();
    window.addEventListener("resize", measure);
    return () => window.removeEventListener("resize", measure);
  }, [data]);

  // react-force-graph mutates the objects it gets, so give it fresh copies
  const graphData = useMemo(
    () => ({
      nodes: (data?.nodes ?? []).map((n) => ({ ...n })),
      links: (data?.edges ?? []).map((e) => ({ ...e })),
    }),
    [data],
  );

  const degree = useMemo(() => {
    const d: Record<string, number> = {};
    data?.edges.forEach((e) => { d[e.source] = (d[e.source] ?? 0) + 1; d[e.target] = (d[e.target] ?? 0) + 1; });
    return d;
  }, [data]);

  const related = selected && data ? data.edges.filter((e) => e.source === selected.id || e.target === selected.id) : [];
  const types = Array.from(new Set(data?.nodes.map((n) => n.type) ?? [])).filter(Boolean);

  return (
    <div className="mx-auto max-w-7xl">
      <PageHeader
        title="Knowledge Graph"
        subtitle="People, projects, tools and decisions, and how they connect across every document."
        action={
          <form className="flex gap-2" onSubmit={(e) => { e.preventDefault(); setLabel(search.trim() || "*"); }}>
            <input list="labels" className={`${inputClass} w-64`} placeholder="Focus on a person or topic…"
              value={search} onChange={(e) => setSearch(e.target.value)} />
            <datalist id="labels">{labels.map((l) => <option key={l} value={l} />)}</datalist>
            <Button type="submit">Focus</Button>
            <Button type="button" variant="secondary" onClick={() => { setSearch(""); setLabel("*"); }}>All</Button>
          </form>
        }
      />
      <ErrorBox error={error} />
      <div className="grid gap-6 lg:grid-cols-[1fr_340px]">
        <div ref={box} className="relative h-[72vh] overflow-hidden rounded-xl border border-slate-800 bg-slate-950">
          {!data && <div className="p-6"><Spinner label="Loading graph…" /></div>}
          {data && data.nodes.length === 0 && (
            <div className="p-6"><EmptyState title="The graph is empty" hint="Add documents in the Library first." /></div>
          )}
          {data && data.nodes.length > 0 && (
            <ForceGraph2D
              graphData={graphData}
              width={size.w}
              height={size.h}
              backgroundColor="#020617"
              nodeId="id"
              linkSource="source"
              linkTarget="target"
              nodeVal={(n) => 2 + (degree[(n as GraphNode).id] ?? 0)}
              nodeColor={(n) => color((n as GraphNode).type)}
              linkColor={() => "rgba(148,163,184,0.25)"}
              linkLabel={(l) => (l as unknown as GraphEdge).description}
              onNodeClick={(n) => setSelected(n as GraphNode)}
              nodeCanvasObjectMode={() => "after"}
              nodeCanvasObject={(n, ctx, scale) => {
                const node = n as GraphNode & { x: number; y: number };
                if (scale < 1.2 && (degree[node.id] ?? 0) < 3) return; // hide small labels when zoomed out
                ctx.font = `${11 / scale}px sans-serif`;
                ctx.fillStyle = "#e2e8f0";
                ctx.textAlign = "center";
                ctx.fillText(node.id, node.x, node.y + 10 / scale);
              }}
            />
          )}
          <div className="absolute bottom-3 left-3 flex flex-wrap gap-3 text-xs text-slate-400">
            {types.map((t) => (
              <span key={t} className="flex items-center gap-1">
                <span className="h-2 w-2 rounded-full" style={{ background: color(t) }} /> {t}
              </span>
            ))}
          </div>
        </div>

        <Card className="h-[72vh] overflow-y-auto">
          {!selected ? (
            <p className="text-sm text-slate-400">Click a node to see what memory knows about it.</p>
          ) : (
            <div className="space-y-4">
              <div>
                <p className="text-xs uppercase" style={{ color: color(selected.type) }}>{selected.type || "entity"}</p>
                <h2 className="text-lg font-semibold text-white">{selected.id}</h2>
              </div>
              <p className="whitespace-pre-line text-sm text-slate-300">{selected.description.replaceAll("<SEP>", "\n")}</p>
              <div className="flex gap-2">
                <Button onClick={() => navigate("ask", `Tell me everything about ${selected.id}`)}>Ask about this</Button>
                <Button variant="secondary" onClick={() => { setSearch(selected.id); setLabel(selected.id); }}>Focus</Button>
              </div>
              {selected.sources.length > 0 && (
                <div>
                  <h3 className="mb-1 text-sm font-medium text-white">Found in</h3>
                  <ul className="space-y-1 text-xs text-slate-400">{selected.sources.map((s) => <li key={s}>{s}</li>)}</ul>
                </div>
              )}
              <div>
                <h3 className="mb-2 text-sm font-medium text-white">Connections ({related.length})</h3>
                <ul className="space-y-2">
                  {related.map((e) => {
                    const other = e.source === selected.id ? e.target : e.source;
                    return (
                      <li key={e.id} className="text-xs">
                        <button className="text-indigo-300 hover:underline"
                          onClick={() => setSelected(data!.nodes.find((n) => n.id === other) ?? null)}>
                          {other}
                        </button>
                        <p className="text-slate-400">{e.description}</p>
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
