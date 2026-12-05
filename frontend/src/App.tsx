import {
  BarChart3,
  Clock,
  FolderOpen,
  Home,
  Lightbulb,
  Menu,
  MessageSquare,
  Network,
  X,
} from "lucide-react";
import { Component, useEffect, useRef, useState, type ComponentType, type KeyboardEvent, type ReactNode } from "react";
import { api } from "./api";
import { ErrorBanner } from "./components/ui";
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
      <ErrorBanner
        error={`This page hit an error: ${this.state.err}`}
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

// Simple hash router: #ask, #graph?q=Kavya%20Iyer
function readHash(): { page: PageId; arg?: string } {
  const [page, query] = window.location.hash.replace("#", "").split("?");
  const arg = new URLSearchParams(query).get("q") ?? undefined;
  return { page: (NAV.some((n) => n.id === page) ? page : "home") as PageId, arg };
}

export default function App() {
  const [route, setRoute] = useState(readHash);
  const [llmOk, setLlmOk] = useState<boolean | null>(null);
  const [ai, setAi] = useState<{ provider?: string; model: string } | null>(null);
  const [drawerOpen, setDrawerOpen] = useState(false);
  const navRefs = useRef<(HTMLButtonElement | null)[]>([]);

  const checkHealth = () => {
    setLlmOk(null);
    api
      .health()
      .then((h) => {
        setLlmOk(h.llm_configured);
        setAi(h);
      })
      .catch(() => setLlmOk(false));
  };

  useEffect(() => {
    const onHash = () => setRoute(readHash());
    window.addEventListener("hashchange", onHash);
    checkHealth();
    return () => window.removeEventListener("hashchange", onHash);
  }, []);

  useEffect(() => {
    if (!drawerOpen) return;
    const onKey = (e: globalThis.KeyboardEvent) => {
      if (e.key === "Escape") setDrawerOpen(false);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [drawerOpen]);

  const navigate: Navigate = (page, arg) => {
    window.location.hash = arg ? `${page}?q=${encodeURIComponent(arg)}` : page;
    setDrawerOpen(false);
  };

  const onNavKeyDown = (e: KeyboardEvent<HTMLButtonElement>, idx: number) => {
    if (e.key === "ArrowDown") {
      e.preventDefault();
      navRefs.current[(idx + 1) % NAV.length]?.focus();
    } else if (e.key === "ArrowUp") {
      e.preventDefault();
      navRefs.current[(idx - 1 + NAV.length) % NAV.length]?.focus();
    } else if (e.key === "Home") {
      e.preventDefault();
      navRefs.current[0]?.focus();
    } else if (e.key === "End") {
      e.preventDefault();
      navRefs.current[NAV.length - 1]?.focus();
    }
  };

  const statusIndicator = (compact: boolean) => (
    <div
      className={`mt-auto rounded-[8px] border border-[var(--color-border)] bg-[var(--color-bg)] px-3 py-2.5 text-xs ${
        compact ? "flex justify-center px-1.5" : ""
      }`}
      title={
        llmOk === null
          ? "Checking memory..."
          : llmOk
          ? `Memory connected${ai ? ` (${ai.provider ?? "AI"} · ${ai.model})` : ""}`
          : "Sample mode — can't reach memory right now"
      }
    >
      {llmOk === null ? (
        <span className="text-[var(--color-text-muted)]">{compact ? "…" : "Checking memory…"}</span>
      ) : llmOk ? (
        <div>
          <span className="flex items-center gap-2 font-medium text-[var(--color-success)]">
            <span className="h-2 w-2 rounded-full bg-[var(--color-success)]" aria-hidden="true" />
            {!compact && "Memory connected"}
          </span>
          {!compact && ai && (
            <p className="mt-1 text-[11px] text-[var(--color-text-muted)]">
              Powered by {ai.provider ?? "AI"} · {ai.model}
            </p>
          )}
        </div>
      ) : (
        <div className="flex items-center justify-between gap-2 text-[var(--color-text-muted)]">
          <span className="flex items-center gap-2">
            <span className="h-2 w-2 rounded-full bg-[var(--color-accent)]" aria-hidden="true" />
            {!compact && "Sample mode"}
          </span>
          {!compact && (
            <button
              type="button"
              onClick={checkHealth}
              className="font-medium text-[var(--color-accent-text)] underline hover:text-[var(--color-accent)]"
            >
              Retry
            </button>
          )}
        </div>
      )}
    </div>
  );

  return (
    <div className="flex min-h-screen flex-col bg-[var(--color-bg)] text-[var(--color-text)] md:flex-row">
      {/* Mobile top bar */}
      <header className="sticky top-0 z-30 flex items-center justify-between border-b border-[var(--color-border)] bg-[var(--color-surface)] px-4 py-3 md:hidden">
        <button
          type="button"
          onClick={() => navigate("home")}
          className="font-serif-heading text-xl font-semibold text-[var(--color-text)]"
        >
          OrgMemory
        </button>
        <button
          type="button"
          aria-label="Open navigation menu"
          aria-expanded={drawerOpen}
          onClick={() => setDrawerOpen(true)}
          className="rounded-[8px] border border-[var(--color-border)] p-2 text-[var(--color-text)] hover:bg-[var(--color-surface-subtle)]"
        >
          <Menu className="h-5 w-5" strokeWidth={1.5} />
        </button>
      </header>

      {/* Mobile drawer */}
      {drawerOpen && (
        <div className="fixed inset-0 z-40 flex md:hidden" role="dialog" aria-modal="true" aria-label="Navigation">
          <div className="fixed inset-0 bg-black/25" onClick={() => setDrawerOpen(false)} />
          <aside className="relative z-10 flex h-full w-64 flex-col border-r border-[var(--color-border)] bg-[var(--color-surface)] p-4">
            <div className="mb-6 flex items-center justify-between px-2">
              <span className="font-serif-heading text-xl font-semibold text-[var(--color-text)]">OrgMemory</span>
              <button
                type="button"
                aria-label="Close navigation menu"
                onClick={() => setDrawerOpen(false)}
                className="rounded-[8px] p-1.5 text-[var(--color-text-muted)] hover:bg-[var(--color-surface-subtle)]"
              >
                <X className="h-5 w-5" strokeWidth={1.5} />
              </button>
            </div>
            <nav className="flex flex-col gap-1" aria-label="Primary">
              {NAV.map(({ id, label, icon: Icon }) => {
                const active = route.page === id;
                return (
                  <button
                    key={id}
                    type="button"
                    onClick={() => navigate(id)}
                    aria-current={active ? "page" : undefined}
                    className={`flex items-center gap-3 rounded-[8px] px-3 py-2 text-left text-sm transition-colors ${
                      active
                        ? "bg-[var(--color-accent-soft)] font-medium text-[var(--color-accent-text)]"
                        : "text-[var(--color-text-muted)] hover:bg-[var(--color-surface-subtle)] hover:text-[var(--color-text)]"
                    }`}
                  >
                    <Icon
                      className={`h-4 w-4 shrink-0 ${active ? "text-[var(--color-accent)]" : ""}`}
                      strokeWidth={1.5}
                    />
                    {label}
                  </button>
                );
              })}
            </nav>
            {statusIndicator(false)}
          </aside>
        </div>
      )}

      {/* Tablet (icon rail) & Desktop (full sidebar) */}
      <aside className="sticky top-0 hidden h-screen shrink-0 flex-col border-r border-[var(--color-border)] bg-[var(--color-surface)] p-3 md:flex md:w-16 lg:w-60 lg:p-4">
        <div className="mb-8 px-2 pt-1">
          <button
            type="button"
            onClick={() => navigate("home")}
            className="text-left"
            aria-label="OrgMemory home"
          >
            <span className="hidden font-serif-heading text-xl font-semibold text-[var(--color-text)] lg:inline">
              OrgMemory
            </span>
            <span className="font-serif-heading text-lg font-semibold text-[var(--color-text)] lg:hidden">
              OM
            </span>
          </button>
          <p className="mt-0.5 hidden text-xs text-[var(--color-text-muted)] lg:block">
            Team memory &amp; decisions
          </p>
        </div>

        <nav className="flex flex-col gap-1" aria-label="Primary">
          {NAV.map(({ id, label, icon: Icon }, idx) => {
            const active = route.page === id;
            return (
              <button
                key={id}
                ref={(el) => {
                  navRefs.current[idx] = el;
                }}
                type="button"
                title={label}
                aria-label={label}
                aria-current={active ? "page" : undefined}
                onClick={() => navigate(id)}
                onKeyDown={(e) => onNavKeyDown(e, idx)}
                className={`flex items-center justify-center gap-3 rounded-[8px] px-2.5 py-2 text-left text-sm transition-colors lg:justify-start lg:px-3 ${
                  active
                    ? "bg-[var(--color-accent-soft)] font-medium text-[var(--color-accent-text)]"
                    : "text-[var(--color-text-muted)] hover:bg-[var(--color-surface-subtle)] hover:text-[var(--color-text)]"
                }`}
              >
                <Icon
                  className={`h-4 w-4 shrink-0 ${active ? "text-[var(--color-accent)]" : ""}`}
                  strokeWidth={1.5}
                />
                <span className="hidden lg:inline">{label}</span>
              </button>
            );
          })}
        </nav>

        <div className="mt-auto hidden lg:block">{statusIndicator(false)}</div>
        <div className="mt-auto lg:hidden">{statusIndicator(true)}</div>
      </aside>

      <main className="min-w-0 flex-1 bg-[var(--color-bg)] px-4 py-6 sm:px-6 lg:px-8 lg:py-8">
        <div className="mx-auto max-w-[1200px]">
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
