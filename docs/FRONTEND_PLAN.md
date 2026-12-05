# Frontend plan

Stack: React 19, Vite 6, TypeScript, Tailwind CSS 4, `react-force-graph-2d` (graph), `react-markdown` (answers),
`lucide-react` (icons). Dark theme. No login, no router library.

## How the frontend is built

```
frontend/src/
  main.tsx             starts React
  App.tsx              sidebar + simple hash router (#ask, #graph?q=Kavya)   owner: Sabari
  api.ts               every backend call + TypeScript types                owner: Sabari
  index.css            Tailwind import + markdown answer styles             owner: Sabari
  components/ui.tsx    shared Button, Card, Stat, SourceBadge, Spinner,     shared: add only, at the bottom
                       ErrorBox, EmptyState, PageHeader, inputClass
  pages/
    HomePage.tsx       Overview                                             owner: Person 1
    AskPage.tsx        Ask Memory (chat + sources)                          owner: Person 1
    LibraryPage.tsx    Upload / paste / document list                       owner: Person 1
    GraphPage.tsx      Knowledge Graph                                      owner: Person 2
    TimelinePage.tsx   Decision Timeline                                    owner: Person 2
    InsightsPage.tsx   AI briefing + who knows what                         owner: Person 3
    ImpactPage.tsx     Benchmark vs keyword search                          owner: Person 3
```

Rules:
- A page talks to the backend **only** through `api.ts`. Never call `fetch` inside a page.
- Use the components in `ui.tsx` before writing new styles. Every page has the same look.
- Move between pages with `navigate("ask", "question text")`. It opens Ask and asks the question right away.
  `navigate("graph", "Kavya Iyer")` opens the graph focused on that node.
- Every page must handle four states: **loading** (`Spinner`), **empty** (`EmptyState` with a hint),
  **error** (`ErrorBox` with the backend's message), and **data**.

## Design rules

| Thing | Use |
|---|---|
| Background | `bg-slate-950` / cards `bg-slate-900/60` + `border-slate-800` |
| Main action | `<Button>` (indigo). Second action: `variant="secondary"`. Delete: `variant="danger"` |
| Text | headings `text-white`, body `text-slate-300`, hints `text-slate-400/500` |
| Source types | `<SourceBadge type=…>`: meeting sky, email amber, chat emerald, report violet, decision rose |
| Spacing | page `max-w-6xl mx-auto`, cards `p-5`, gaps `gap-4`/`gap-6` |
| Icons | `lucide-react`, size `h-4 w-4` |

Don't add new UI libraries (MUI, Chakra, chart libraries). Build with Tailwind and the existing components, which
keeps the bundle small and avoids install problems tonight.

## Pages: current state and what to build

✅ = already works on `main`. Tasks are in priority order: **Must** by 11:30 pm, **Should** if time allows, **Stretch** only if everything else is done.

### Overview (Person 1)
✅ live stats, quick ask, example questions, latest decisions, "Load demo data".
- Should: a "Getting started" card (3 steps: load data → ask → explore graph) shown only while memory is empty.

### Ask Memory (Person 1): the most important page in the demo
✅ chat, markdown answers, search mode selector, sources panel, related entities.
- Must: clickable `[1]` citations that scroll to and highlight the source card.
- Must: Copy button and up to 3 follow-up question chips under each answer.
- Should: "New chat" button. Press Enter to send, Shift+Enter for a new line (switch the input to a textarea).
- Stretch: voice input (Web Speech API).
- Done when: a judge can ask a question, see the answer in under ~10 s, and click through to the exact source text.

### Library (Person 1)
✅ upload files, paste text, type/project/date fields, document table with live status, document drawer with
summary, people, decisions and full text, delete.
- Must: drag-and-drop upload, search box, source-type filter chips.
- Should: Retry button for failed documents (needs `api.retryDocument` from Sabari).
- Done when: a new file goes from processing to ready while you watch, and failed files show the reason on hover.

### Knowledge Graph (Person 2)
✅ force graph coloured by type, focus search with autocomplete, node panel with description, sources and
connections, "Ask about this".
- Must: legend toggles to hide/show types, highlight the selected node's neighbours and fade the rest, zoom-to-fit on load.
- Should: node size by number of connections (already partly done), double-click a node to focus it.
- Done when: clicking "Kavya Iyer" clearly shows the outage, the PostgreSQL migration and the security fixes around her.

### Decision Timeline (Person 2)
✅ decisions grouped by month, filter text, project filter, owner/project/source on each card, "Context →" asks
the full story.
- Must: "Changed later" badge and "Replaced by …" link (needs `superseded_by` / `change_reason` from Sabari).
  Toggle "Hide replaced decisions".
- Should: owner filter, export as `decision-log.md`.
- Done when: the MongoDB → PostgreSQL and 15 April → 6 May changes are visible at a glance.

### Insights (Person 3)
✅ generate briefing (headline, themes, changed decisions, risks, open questions, recommendations), project filter,
"who knows what" list linking to the graph.
- Must: keep the last briefing in `localStorage` so the page isn't empty during the demo.
- Should: "Download briefing" as Markdown.

### Impact (Person 3): proves the "measurable improvement"
✅ run benchmark, 4 headline stats, per-question table (correct, keyword hit, time).
- Must: a bar chart made with divs: OrgMemory vs keyword search for accuracy, multi-document accuracy, and time.
- Should: a short "How we measured" note under the chart (12 questions, AI judge, 3 minutes per file opened).
- Done when: the comparison reads clearly from the back of the room.

### Shell (Sabari)
✅ sidebar, active page, backend/AI status indicator.
- Should: show the document count next to "Library" in the sidebar, and show a mobile warning below 900 px (the demo is on a laptop).

## Before you open your PR

1. `cd frontend && npm run build` finishes with **no errors**.
2. Your page works with the demo data, with an empty memory (delete `backend/data/`), and with the backend stopped
   (shows an error, not a white screen).
3. You changed only the files you own (`git status`).
4. Add a screenshot to the PR.

## Antigravity prompt template

Start every task with this, then add the task text from [PLAN.md](PLAN.md):

> You are working on the React frontend in `frontend/` of this repo. Read `README.md`, `docs/FRONTEND_PLAN.md`,
> `frontend/src/api.ts` and `frontend/src/components/ui.tsx` first. Use only React, TypeScript, Tailwind classes, the
> components in ui.tsx, and lucide-react icons. Do not install new packages. Call the backend only through `api.ts`.
> Only edit these files: <YOUR FILES>. Keep the existing behaviour working. When you're done, run
> `npm run build` in `frontend/` and fix every error.
>
> Task: <PASTE TASK>
