import {
  BarChart3,
  Brain,
  ChevronDown,
  ChevronRight,
  Clock,
  FolderOpen,
  Home,
  Lightbulb,
  Menu,
  MessageSquare,
  Network,
  PanelLeftClose,
  PanelLeftOpen,
  X,
} from "lucide-react";
import { Component, useEffect, useState, type ComponentType, type ReactNode } from "react";
import { api } from "./api";
import { ErrorBox } from "./components/ui";
import ParallaxFloatingSymbols from "./components/ui/m-parallax-floating-3";
import AskPage from "./pages/AskPage";
import GraphPage from "./pages/GraphPage";
import HomePage from "./pages/HomePage";
import ImpactPage from "./pages/ImpactPage";
import InsightsPage from "./pages/InsightsPage";
import LibraryPage from "./pages/LibraryPage";
import TimelinePage from "./pages/TimelinePage";

// Keeps one broken page from turning the whole app into a white screen during the demo.
class PageBoundary extends Component<{ children: ReactNode }, { err: string | null }> {
  state = { err: null as string | null };
  static getDerivedStateFromError(e: Error) {
    return { err: e.message };
  }
  render() {
    return this.state.err ? (
      <ErrorBox
        error={`This page hit an error: ${this.state.err}. Reload the page.`}
        onRetry={() => window.location.reload()}
      />
    ) : (
      this.props.children
    );
  }
}

export type PageId = "home" | "ask" | "library" | "graph" | "timeline" | "insights" | "impact";
export type Navigate = (page: PageId, arg?: string) => void;

const NAV: { id: PageId; label: string; icon: ComponentType<{ className?: string; strokeWidth?: number }> }[] = [
  { id: "home", label: "Overview", icon: Home },
  { id: "ask", label: "Ask Memory", icon: MessageSquare },
  { id: "library", label: "Library", icon: FolderOpen },
  { id: "graph", label: "Knowledge Graph", icon: Network },
  { id: "timeline", label: "Decision Timeline", icon: Clock },
  { id: "insights", label: "Insights", icon: Lightbulb },
  { id: "impact", label: "Impact", icon: BarChart3 },
];

// Simple hash router: #ask, #graph?q=Kavya%20Iyer ...
function readHash(): { page: PageId; arg?: string } {
  const [page, query] = window.location.hash.replace("#", "").split("?");
  const arg = new URLSearchParams(query).get("q") ?? undefined;
  return { page: (NAV.some((n) => n.id === page) ? page : "home") as PageId, arg };
}

export default function App() {
  const [route, setRoute] = useState(readHash);
  const [llmOk, setLlmOk] = useState<boolean | null>(null);
  const [ai, setAi] = useState<{ provider?: string; model: string } | null>(null);
  const [collapsed, setCollapsed] = useState(false);
  const [mobileOpen, setMobileOpen] = useState(false);
  const [menuOpen, setMenuOpen] = useState(false);
  const [docCount, setDocCount] = useState<number | null>(null);

  const checkHealth = () => {
    api
      .health()
      .then((h) => {
        setLlmOk(h.llm_configured);
        setAi(h);
      })
      .catch(() => setLlmOk(false));
    api
      .stats()
      .then((s) => setDocCount(s.documents))
      .catch(() => undefined);
  };

  useEffect(() => {
    const onHash = () => setRoute(readHash());
    window.addEventListener("hashchange", onHash);
    checkHealth();
    return () => window.removeEventListener("hashchange", onHash);
  }, []);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "k") {
        e.preventDefault();
        window.location.hash = "ask";
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, []);

  const navigate: Navigate = (page, arg) => {
    window.location.hash = arg ? `${page}?q=${encodeURIComponent(arg)}` : page;
    setMobileOpen(false);
  };

  return (
    <div className="relative flex min-h-screen flex-col bg-[var(--bg)] text-[var(--text)] md:flex-row">
      <ParallaxFloatingSymbols backgroundOnly />

      {/* Mobile top bar */}
      <header className="relative z-20 flex items-center justify-between border-b border-[var(--border)] bg-[rgba(252,251,248,0.82)] px-4 py-3 backdrop-blur-[2px] md:hidden">
        <div className="flex items-center gap-2.5">
          <Brain className="h-5 w-5 text-[var(--text)]" strokeWidth={1.5} />
          <span className="text-[14px] font-medium text-[var(--text)]">Retrivix</span>
        </div>
        <button
          type="button"
          aria-label={mobileOpen ? "Close navigation" : "Open navigation"}
          onClick={() => setMobileOpen((v) => !v)}
          className="inline-flex h-8 w-8 items-center justify-center rounded-[var(--radius-md)] border border-[var(--border)] text-[var(--text-muted)] hover:bg-[var(--surface-hover)] hover:text-[var(--text)]"
        >
          {mobileOpen ? <X className="h-4 w-4" strokeWidth={1.5} /> : <Menu className="h-4 w-4" strokeWidth={1.5} />}
        </button>
      </header>

      {/* Mobile backdrop */}
      {mobileOpen && (
        <div
          className="fixed inset-0 z-30 bg-black/30 md:hidden"
          onClick={() => setMobileOpen(false)}
          aria-hidden="true"
        />
      )}

      {/* Sidebar */}
      <aside
        aria-label="Primary navigation"
        className={`fixed inset-y-0 left-0 z-40 flex shrink-0 flex-col border-r border-[var(--border)] bg-[rgba(252,251,248,0.78)] backdrop-blur-[2px] transition-all duration-150 md:sticky md:top-0 md:h-screen ${
          mobileOpen ? "translate-x-0" : "-translate-x-full md:translate-x-0"
        } ${collapsed ? "w-[240px] md:w-[64px]" : "w-[240px]"}`}
      >
        <div
          className={`flex items-center border-b border-[var(--border)] px-4 py-4 ${
            collapsed ? "md:justify-center md:px-2" : "justify-between"
          }`}
        >
          <div className={`flex items-center gap-2.5 ${collapsed ? "md:hidden" : ""}`}>
            <Brain className="h-5 w-5 shrink-0 text-[var(--text)]" strokeWidth={1.5} />
            <div className="min-w-0">
              <p className="truncate text-[14px] font-medium text-[var(--text)]">Retrivix</p>
              <p className="truncate text-[12px] text-[var(--text-muted)]">Organisational memory</p>
            </div>
          </div>
          <button
            type="button"
            aria-label={collapsed ? "Expand sidebar" : "Collapse sidebar"}
            title={collapsed ? "Expand sidebar" : "Collapse sidebar"}
            onClick={() => setCollapsed((c) => !c)}
            className="hidden h-7 w-7 items-center justify-center rounded-[var(--radius-sm)] text-[var(--text-muted)] hover:bg-[var(--surface-hover)] hover:text-[var(--text)] md:inline-flex"
          >
            {collapsed ? (
              <PanelLeftOpen className="h-4 w-4" strokeWidth={1.5} />
            ) : (
              <PanelLeftClose className="h-4 w-4" strokeWidth={1.5} />
            )}
          </button>
        </div>

        <div className="flex-1 p-2">
          <button
            type="button"
            aria-expanded={menuOpen}
            aria-controls="sidebar-sections"
            title={collapsed ? "Menu" : undefined}
            onClick={() => setMenuOpen((o) => !o)}
            className={`flex w-full items-center gap-3 rounded-[var(--radius-sm)] border border-[var(--border)] bg-[var(--bg)] px-3 py-2 text-left text-[13px] font-medium text-[var(--text)] transition-colors hover:bg-[var(--surface-hover)] ${
              collapsed ? "md:justify-center md:px-2" : "justify-between"
            }`}
          >
            <span className="flex items-center gap-2.5">
              <Menu className="h-4 w-4 shrink-0" strokeWidth={1.5} />
              <span className={collapsed ? "md:hidden" : ""}>Menu</span>
            </span>
            {!collapsed &&
              (menuOpen ? (
                <ChevronDown className="h-3.5 w-3.5 shrink-0 text-[var(--text-muted)]" strokeWidth={1.5} />
              ) : (
                <ChevronRight className="h-3.5 w-3.5 shrink-0 text-[var(--text-muted)]" strokeWidth={1.5} />
              ))}
          </button>

          {menuOpen && (
            <nav id="sidebar-sections" className="mt-1.5 flex flex-col gap-1">
              {NAV.map(({ id, label, icon: Icon }, idx) => {
                const active = route.page === id;
                return (
                  <button
                    key={id}
                    type="button"
                    onClick={() => navigate(id)}
                    title={collapsed ? label : undefined}
                    aria-current={active ? "page" : undefined}
                    style={{ animationDelay: `${idx * 45}ms` }}
                    className={`menu-item-enter flex items-center gap-3 rounded-[var(--radius-sm)] px-3 py-2 text-left text-[13px] font-medium transition-colors ${
                      collapsed ? "md:justify-center md:px-2" : ""
                    } ${
                      active
                        ? "border-l-2 border-[var(--text)] bg-[var(--surface-hover)] text-[var(--text)]"
                        : "border-l-2 border-transparent text-[var(--text-muted)] hover:bg-[var(--surface-hover)] hover:text-[var(--text)]"
                    }`}
                  >
                    <Icon className="h-4 w-4 shrink-0" strokeWidth={1.5} />
                    <span className={`flex-1 truncate ${collapsed ? "md:hidden" : ""}`}>{label}</span>
                    {id === "library" && docCount !== null && !collapsed && (
                      <span className="rounded-[var(--radius-sm)] border border-[var(--border)] bg-[var(--bg)] px-1.5 py-0.5 text-[11px] font-normal text-[var(--text-muted)]">
                        {docCount}
                      </span>
                    )}
                  </button>
                );
              })}
            </nav>
          )}
        </div>

        <div className={`border-t border-[var(--border)] p-3 text-[12px] text-[var(--text-muted)] ${collapsed ? "md:flex md:justify-center md:p-2" : ""}`}>
          {llmOk === null ? (
            <span className={collapsed ? "md:hidden" : ""}>Checking backend…</span>
          ) : llmOk ? (
            <div className="space-y-0.5">
              <p className="flex items-center gap-2 text-[var(--text)]">
                <span className="h-2 w-2 shrink-0 rounded-full bg-[var(--success)]" />
                <span className={collapsed ? "md:hidden" : ""}>AI connected</span>
              </p>
              {ai && (
                <p className={`truncate text-[12px] text-[var(--text-muted)] ${collapsed ? "md:hidden" : ""}`}>
                  {ai.provider ?? "AI"} · {ai.model}
                </p>
              )}
            </div>
          ) : (
            <p className="flex items-center gap-2 text-[var(--text)]">
              <span className="h-2 w-2 shrink-0 rounded-full bg-[var(--danger)]" />
              <span className={collapsed ? "md:hidden" : ""}>Backend offline</span>
            </p>
          )}
        </div>
      </aside>

      {/* Main content */}
      <main className="relative z-10 min-w-0 flex-1 p-6">
        <div key={route.page} className="page-enter mx-auto max-w-[1200px]">
          <PageBoundary key={route.page}>
            {route.page === "home" && <HomePage navigate={navigate} />}
            {route.page === "ask" && <AskPage initialQuestion={route.arg} />}
            {route.page === "library" && <LibraryPage />}
            {route.page === "graph" && <GraphPage initialLabel={route.arg} navigate={navigate} />}
            {route.page === "timeline" && <TimelinePage navigate={navigate} />}
            {route.page === "insights" && <InsightsPage navigate={navigate} />}
            {route.page === "impact" && <ImpactPage />}
          </PageBoundary>
        </div>
      </main>
    </div>
  );
}
