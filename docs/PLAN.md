# Team plan: OrgMemory hackathon build (deadline 3:00 am)

Frontend details, design rules and the prompt template are in [FRONTEND_PLAN.md](FRONTEND_PLAN.md).

The starter app on `main` already works end to end: upload, Ask with sources, Knowledge Graph, Decision Timeline,
Insights and Impact. Tonight's job is to **make it better, reliable and demo-ready**, not to start over.

## Timeline

| Time | Everyone |
|---|---|
| 8:30–9:15 pm | Set up (below). Every person has the app running with the demo data loaded. |
| 9:15–11:30 pm | Work on your own branch. Commit every 30–45 min. Push often. |
| 11:30 pm | Stop adding features. Run `npm run build` (frontend) and check the backend starts. |
| 11:30–11:50 pm | Open your Pull Request into `main`. |
| 11:50 pm–12:15 am | Sabari merges PRs in this order: sabari → p1 → p2 → p3. Everyone pulls `main`. |
| 12:15–2:00 am | Bug fixes only, on small branches (`fix/<what>`). Run the Impact benchmark. |
| 2:00–2:45 am | Feature freeze. Rehearse [DEMO_SCRIPT.md](DEMO_SCRIPT.md) twice and record a backup video. |
| 2:45–3:00 am | Submit. |

## Who does what

| Person | Branch | Owns these files (only you edit them) |
|---|---|---|
| **Sabari** (lead) | `sabari/backend` | `backend/app/*`, `frontend/src/api.ts`, `frontend/src/App.tsx`, `README.md` |
| **Person 1** | `p1/ask-library` | `frontend/src/pages/AskPage.tsx`, `frontend/src/pages/LibraryPage.tsx`, `frontend/src/pages/HomePage.tsx` |
| **Person 2** | `p2/graph-timeline` | `frontend/src/pages/GraphPage.tsx`, `frontend/src/pages/TimelinePage.tsx` |
| **Person 3** | `p3/insights-impact` | `frontend/src/pages/InsightsPage.tsx`, `frontend/src/pages/ImpactPage.tsx`, `backend/sample_data/*`, `backend/eval/*`, `docs/DEMO_SCRIPT.md`, slides |

`frontend/src/components/ui.tsx` is shared: **add** new components at the bottom, don't change existing ones.
If you need a backend change or a new field in `api.ts`, ask Sabari and don't edit it yourself.
That way two people never edit the same file and merging takes minutes.

---

## Setup (everyone, 8:30–9:15 pm)

1. Install Python 3.11+, Node 20+, git. Get your **own** free Gemini key at <https://aistudio.google.com/apikey>.
   Separate keys mean separate rate limits.
2. Clone, then create your branch:
   ```bash
   git clone https://github.com/sabarivasan-27/RAG-AI-AGENT.PROJECT.git
   cd RAG-AI-AGENT.PROJECT
   git checkout <your-branch>     # the branch already exists, e.g. git checkout p1/ask-library
   ```
3. Follow "Run it locally" in the [README](../README.md). Click **Load demo data** and wait until the Library shows 11 **ready**.
4. Open each page once. If something fails, tell Sabari right away.

### Git cheat sheet

```bash
git pull origin main                 # start of every hour: get the latest main into your branch
git add -A && git commit -m "Ask: add copy button"   # small commits, clear messages
git push origin <your-branch>        # back up your work to GitHub
git status                           # see what changed; check .env is NOT listed
```

At 11:30 open a PR on GitHub: **Compare & pull request** → base `main` ← your branch. Write what you changed and add a screenshot.

---

## Rules that keep us safe

1. **Only edit the files you own.** No shared-file edits without asking.
2. **Never push to `main`.** Push to your branch, open a PR, and Sabari merges.
3. **Never commit `backend/.env` or any key.** Run `git status` before every commit.
4. **Small steps.** After each change, check it in the browser. If it breaks, run `git checkout -- <file>` to undo.
5. **Antigravity:** paste the prompt for your task, and always keep the line "Only edit these files". Read the diff
   before accepting. If the agent wants to touch other files, say no.
6. **Working beats fancy.** If a task isn't working by 11 pm, drop it and polish what works.
7. **Frontend check before the PR:** `cd frontend && npm run build` must finish with no errors.

---

## Sabari (lead): backend, AI quality, integration

Goal: answers are correct and the app never breaks during the demo.

**S1. Verify with a real key (must, 9:15–9:45).** Load the demo data. Ask the 4 example questions on the Overview page.
Run Impact. Write down accuracy. If documents fail with 429, set `LLM_MAX_ASYNC=1`.

**S2. "Changed later" for decisions (must, 9:45–11:00).** This is the "living memory" feature: when a new decision
replaces an old one (MongoDB → PostgreSQL, launch 15 April → 6 May), mark the old one as superseded.

> **Antigravity prompt:**
> Read README.md, docs/PLAN.md, backend/app/store.py, backend/app/extract.py and backend/app/main.py.
> Add "superseded decisions" to the backend. Only edit these files: backend/app/store.py, backend/app/main.py,
> backend/app/extract.py, frontend/src/api.ts.
> 1. In store.py add nullable columns `superseded_by INTEGER` and `change_reason TEXT` to the decisions table. Add
>    them with `ALTER TABLE` inside a try/except, so existing databases keep working.
> 2. After a document's decisions are saved in `_ingest` in main.py, call a new async function in extract.py,
>    `link_superseded(new_decisions, older_decisions)`. It sends both lists to the LLM with `memory.complete_json`
>    and asks which older decisions are replaced by a new one. It returns `[{"old_id", "new_id", "reason"}]`.
>    Only consider older decisions from the same project. Save the result with a new store method.
> 3. Return `superseded_by` and `change_reason` from `GET /api/decisions`, and add both as optional fields to the
>    `Decision` type in frontend/src/api.ts.
> Do not change any other behaviour. Then restart the backend, delete backend/data/, load the demo data and show me
> `GET /api/decisions` output where the MongoDB decision is superseded by the PostgreSQL one.

When it works, tell Person 2 the field names (`superseded_by`, `change_reason`).

**S3. Retry failed documents (should, 11:00–11:30).**

> **Antigravity prompt:**
> Only edit backend/app/main.py and frontend/src/api.ts. Add `POST /api/documents/{doc_id}/retry`. It reads
> `backend/data/uploads/{doc_id}.txt`, sets the status back to processing and runs `_ingest` again with the stored
> title, source_type, project and doc_date. Return 404 if the document doesn't exist and 409 if it is already
> processing. Add `retryDocument(id)` to `api` in api.ts. Tell me when it's done so Person 1 can add a Retry button.

**S4. Merge (11:50).** Merge PRs one by one. After each merge: pull `main`, run backend + `npm run build`, click through
all pages. Fix conflicts by keeping both changes.

**S5. Demo machine (12:15).** Pick the most reliable laptop. Load demo data on it, run Impact once, keep the data.
Don't delete `backend/data/` after that.

---

## Person 1: Ask Memory, Library, Overview

Goal: asking questions feels fast, trustworthy and easy.

**P1-1. Clickable citations (must).**

> **Antigravity prompt:**
> Read README.md and frontend/src/pages/AskPage.tsx. Only edit frontend/src/pages/AskPage.tsx.
> In assistant answers, turn citation markers like [1] or [2] into small clickable pill buttons. Clicking one
> scrolls the Sources panel to the matching source card (matched by `reference_id`) and highlights it for 2 seconds
> with an indigo border. Keep the existing react-markdown rendering. Use only Tailwind classes. Run
> `npm run build` and fix any TypeScript errors.

**P1-2. Copy button and follow-up questions (must).**

> **Antigravity prompt:**
> Only edit frontend/src/pages/AskPage.tsx. Under each assistant answer add (1) a "Copy" button that copies the answer
> text and shows "Copied" for 2 seconds, and (2) up to 3 follow-up question chips made from `result.entities`, e.g.
> "Tell me more about {name}". Clicking a chip sends that question. Keep the existing style. Run `npm run build`.

**P1-3. Library search and drag-and-drop (should).**

> **Antigravity prompt:**
> Only edit frontend/src/pages/LibraryPage.tsx. (1) Make the upload box accept drag-and-drop of files and highlight
> while dragging. (2) Above the documents table add a search box (matches title or summary) and filter chips for each
> source type (meeting, email, chat, document, report, decision). Filtering happens in the browser. Run `npm run build`.

**P1-4. Retry button (after Sabari finishes S3).** Add a "Retry" button next to failed documents that calls
`api.retryDocument(id)`.

**P1-5. Voice question (stretch, a good demo moment).** Add a microphone button to the Ask input that uses the browser
Web Speech API (`webkitSpeechRecognition`) to fill the input. Hide the button if the browser doesn't support it.

---

## Person 2: Knowledge Graph and Decision Timeline

Goal: judges *see* relationships and history.

**P2-1. Graph filters and highlight (must).**

> **Antigravity prompt:**
> Read frontend/src/pages/GraphPage.tsx. Only edit that file. (1) Turn the type legend at the bottom into
> clickable toggles that hide or show nodes of that type. (2) When a node is selected, draw it and its directly
> connected nodes at full opacity and fade every other node and link to 15% opacity. (3) Call zoomToFit(400) once the
> graph has loaded, using a ref to the ForceGraph2D component. Run `npm run build` and fix TypeScript errors.

**P2-2. Timeline: show changed decisions (must, after Sabari's S2; until then, build it against the optional fields).**

> **Antigravity prompt:**
> Only edit frontend/src/pages/TimelinePage.tsx. The `Decision` type has optional `superseded_by?: number | null` and
> `change_reason?: string | null`. If `superseded_by` is set, show the card faded with a red "Changed later" badge,
> plus a line "Replaced by: <title of that decision>" (look it up by id in the list) and the change_reason. Clicking
> it scrolls to the newer decision. Add a toggle "Hide replaced decisions". Run `npm run build`.

**P2-3. Timeline people filter and export (should).**

> **Antigravity prompt:**
> Only edit frontend/src/pages/TimelinePage.tsx. Add an owner filter dropdown built from the distinct `owner` values.
> Add an "Export" button that downloads the visible decisions as a Markdown file (`decision-log.md`) grouped by month,
> with date, title, decision, why, owner and source. Run `npm run build`.

**P2-4. Graph node details (stretch).** In the node panel, list the source documents as links that open
`#library` and show a count of connections by type.

---

## Person 3: Insights, Impact, demo data, pitch

Goal: prove the **measurable improvement** and tell the story.

**P3-1. More realistic demo data (must, first, by 10:15).** More documents make keyword search harder and the memory more
impressive. Write 8–10 more short documents for the same fictional company (Nimbus Labs, projects Pulse and Atlas,
same people). Include a weekly status email, two short Slack JSON exports, a pricing decision, a hiring decision, and
a meeting where an earlier decision is reversed. Add each to `backend/sample_data/manifest.json` and add 4 new
questions to `backend/eval/questions.json`, at least 2 needing two documents (`"type": "multi"`).

> **Antigravity prompt:**
> Read backend/sample_data/*.md, *.eml, *.json and manifest.json. Only create or edit files in backend/sample_data/
> and backend/eval/questions.json. Write 8 new short documents (150–300 words each) for the same fictional company
> Nimbus Labs, keeping the same people, projects and facts. Mix formats: 3 .md meeting notes, 2 .eml emails, 2 .json
> chat exports in the same format as 2025-02-05_pulse_eng_slack.json, and 1 .txt report. Include at least one meeting
> that reverses an earlier decision. Use dates between Jan and Aug 2025. Add each file to manifest.json. Then add 4
> questions to eval/questions.json in the same format, 2 of them needing facts from two different files
> (type "multi"). Use only fictional names and data.

Tell Sabari when it's pushed. He needs to delete `backend/data/` and reload once.

**P3-2. Impact chart (must).**

> **Antigravity prompt:**
> Read frontend/src/pages/ImpactPage.tsx. Only edit that file. Above the table add a simple horizontal bar chart, made
> with divs and Tailwind only (no chart library), comparing OrgMemory and keyword search on 3 metrics: correct answer
> %, multi-document questions %, and time to answer (seconds vs manual minutes converted to seconds, with a label
> such as "8s vs 4 min"). Use indigo for OrgMemory and slate for keyword search. Run `npm run build`.

**P3-3. Insights export (should).**

> **Antigravity prompt:**
> Only edit frontend/src/pages/InsightsPage.tsx. Add a "Download briefing" button (visible once a digest exists) that
> downloads the digest as a Markdown file. Also save the last digest in localStorage and show it on page load, so
> the page isn't empty during the demo. Run `npm run build`.

**P3-4. Pitch (must, 11:00–12:00).** 5 slides: (1) the problem: knowledge scattered, decisions forgotten; (2) the
solution plus a screenshot; (3) how it works: the diagram in the README; (4) the Impact numbers from the benchmark;
(5) what's next: Slack/Gmail connectors, permissions, meeting-audio transcription.
Update [DEMO_SCRIPT.md](DEMO_SCRIPT.md) with the real numbers after the benchmark runs.

**P3-5. Backup video (2:00 am).** Screen-record the full demo on the demo machine in case Wi-Fi or the API fails live.

---

## If something goes wrong

| Problem | What to do |
|---|---|
| Gemini 429 / quota | Use another member's key in `.env`, set `LLM_MAX_ASYNC=1`, restart the backend. |
| Merge conflict | Open the file, keep both changes, remove the `<<<<<<<`, `=======` and `>>>>>>>` lines, test, commit. |
| A page crashes after a merge | `git log` → find the commit → revert it with `git revert <sha>` and fix it on a branch. |
| Live demo API dies | Play the backup video. |
