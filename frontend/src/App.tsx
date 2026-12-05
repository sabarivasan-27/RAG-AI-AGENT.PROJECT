import { BarChart3, Brain, Clock, FolderOpen, Home, Lightbulb, MessageSquare, Network } from "lucide-react";
import { Component, useEffect, useState, type ComponentType, type ReactNode } from "react";
import { api } from "./api";
import AskPage from "./pages/AskPage";
import GraphPage from "./pages/GraphPage";
import HomePage from "./pages/HomePage";
import ImpactPage from "./pages/ImpactPage";
import InsightsPage from "./pages/InsightsPage";
import LibraryPage from "./pages/LibraryPage";
import TimelinePage from "./pages/TimelinePage";
import { ErrorBox } from "./components/ui";

// Keeps one broken page from turning the whole app into a white screen during the demo.
class PageBoundary extends Component<{ children: ReactNode }, { err: string | null }> {
  state = { err: null as string | null };
  static getDerivedStateFromError(e: Error) { return { err: e.message }; }
  render() {
    return this.state.err ? <ErrorBox error={`This page hit an error: ${this.state.err}. Reload the page.`} /> : this.props.children;
  }
}

export type PageId = "home" | "ask" | "library" | "graph" | "timeline" | "insights" | "impact";
export type Navigate = (page: PageId, arg?: string) => void;

const NAV: { id: PageId; label: string; icon: ComponentType<{ className?: string }> }[] = [
  { id: "home", label: "Overview", icon: Home },
  { id: "ask", label: "Ask Memory", icon: MessageSquare },
  { id: "library", label: "Library", icon: FolderOpen },
  { id: "graph", label: "Knowledge Graph", icon: Network },
  { id: "timeline", label: "Decision Timeline", icon: Clock },
  { id: "insights", label: "Insights", icon: Lightbulb },
  { id: "impact", label: "Impact", icon: BarChart3 },
];

// Simple hash router: #ask, #graph?label=Kavya%20Iyer ...
function readHash(): { page: PageId; arg?: string } {
  const [page, query] = window.location.hash.replace("#", "").split("?");
  const arg = new URLSearchParams(query).get("q") ?? undefined;
  return { page: (NAV.some((n) => n.id === page) ? page : "home") as PageId, arg };
}

export default function App() {
  const [route, setRoute] = useState(readHash);
  const [llmOk, setLlmOk] = useState<boolean | null>(null);
  const [ai, setAi] = useState<{ provider?: string; model: string } | null>(null);

  useEffect(() => {
    const onHash = () => setRoute(readHash());
    window.addEventListener("hashchange", onHash);
    api.health().then((h) => { setLlmOk(h.llm_configured); setAi(h); }).catch(() => setLlmOk(false));
    return () => window.removeEventListener("hashchange", onHash);
  }, []);

  const navigate: Navigate = (page, arg) => {
    window.location.hash = arg ? `${page}?q=${encodeURIComponent(arg)}` : page;
  };

  return (
    <div className="flex min-h-screen text-slate-200">
      <aside className="sticky top-0 flex h-screen w-60 shrink-0 flex-col border-r border-slate-800 bg-slate-950 p-4">
        <div className="mb-8 flex items-center gap-2 px-2">
          <Brain className="h-7 w-7 text-indigo-400" />
          <div>
            <p className="font-semibold text-white">OrgMemory</p>
            <p className="text-xs text-slate-500">Living organisational memory</p>
          </div>
        </div>
        <nav className="flex flex-col gap-1">
          {NAV.map(({ id, label, icon: Icon }) => (
            <button
              key={id}
              onClick={() => navigate(id)}
              className={`flex items-center gap-3 rounded-lg px-3 py-2 text-left text-sm transition ${
                route.page === id ? "bg-indigo-500/15 text-indigo-200" : "text-slate-400 hover:bg-slate-900 hover:text-slate-200"
              }`}
            >
              <Icon className="h-4 w-4" /> {label}
            </button>
          ))}
        </nav>
        <div className="mt-auto rounded-lg border border-slate-800 p-3 text-xs text-slate-400">
          {llmOk === null ? "Checking backend…" : llmOk ? (
            <>
              <p className="text-emerald-400">● AI connected</p>
              {ai && <p className="mt-1 text-slate-500">Powered by {ai.provider ?? "AI"} · {ai.model}</p>}
            </>
          ) : "● AI key missing or backend down"}
        </div>
      </aside>

      <main className="min-w-0 flex-1 bg-gradient-to-b from-slate-900 to-slate-950 p-8">
        <PageBoundary key={route.page}>
        {route.page === "home" && <HomePage navigate={navigate} />}
        {route.page === "ask" && <AskPage initialQuestion={route.arg} />}
        {route.page === "library" && <LibraryPage />}
        {route.page === "graph" && <GraphPage initialLabel={route.arg} navigate={navigate} />}
        {route.page === "timeline" && <TimelinePage navigate={navigate} />}
        {route.page === "insights" && <InsightsPage navigate={navigate} />}
        {route.page === "impact" && <ImpactPage />}
        </PageBoundary>
      </main>
    </div>
  );
}
