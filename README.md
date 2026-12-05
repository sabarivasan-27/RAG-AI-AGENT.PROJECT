# OrgMemory: AI-powered Organisational Memory

OrgMemory turns scattered meetings, emails, chats, reports and documents into one living, searchable memory.
Ask a question and get an answer with sources. See how people, projects and decisions connect. Follow every
decision over time, including why it was made and when it changed. It also measures how much faster and more
accurate this is than searching files by keyword.

| Page | What it does |
|---|---|
| Overview | Live counts, quick ask, latest decisions, one-click demo data |
| Ask Memory | Chat over the whole memory with cited sources (graph + vector RAG) |
| Library | Upload PDF/DOCX/XLSX/CSV/TXT/MD/EML/chat-JSON or paste meeting notes |
| Knowledge Graph | Interactive graph of people, projects, tools and their relationships |
| Decision Timeline | Every decision captured automatically: what, who, when, why |
| Insights | AI briefing (themes, changed decisions, risks, open questions) and "who knows what" |
| Impact | Benchmark: OrgMemory vs keyword search on 12 questions (accuracy, time) |

## How it works

```
Upload / paste ──► parsers.py ──► extract.py (LLM: summary, people, decisions) ──► SQLite (store.py)
                                   └──────────► LightRAG (memory.py): chunks + embeddings + knowledge graph
Question ──► LightRAG "mix" retrieval (graph + vectors) ──► LLM answer with [n] citations
```

- **Backend:** Python 3.11+, FastAPI, [LightRAG](https://github.com/HKUDS/LightRAG) (graph RAG), SQLite. All data lives in
  `backend/data/` as files, so there is no database to install.
- **Frontend:** React 19, Vite, TypeScript, Tailwind CSS 4, react-force-graph.
- **AI:** [Adaption AI](https://docs.adaptionlabs.ai) (`deepseek-v4-flash`) for answers, extraction and insights, through its
  OpenAI-compatible API. Embeddings run locally (`BAAI/bge-small-en-v1.5` via fastembed), because Adaption has no
  embeddings API. Gemini, OpenAI or Ollama also work; see `backend/.env.example`.

## Measured result (demo company, 19 documents, 16 questions)

| | OrgMemory | Keyword search |
|---|---|---|
| Correct answers (AI-judged) | **16 / 16 (100%)** | finds the right files in the top 3 only 62.5% of the time |
| Questions that need 2+ documents | **100%** | 50% |
| Time per answer | **7.5 s** | about 12.6 min to open and read files |
| Answer cites a correct source | 94% | – |

## Run it locally (about 10 minutes)

You need **Python 3.11+**, **Node 20+**, **git**, and an Adaption API key (`pt_live_…`) from
<https://adaptionlabs.ai/app/settings?tab=api_keys>.

```bash
git clone https://github.com/sabarivasan-27/RAG-AI-AGENT.PROJECT.git
cd RAG-AI-AGENT.PROJECT
```

**Terminal 1: backend**

```bash
cd backend
python -m venv .venv
# Windows: .venv\Scripts\activate      macOS/Linux: source .venv/bin/activate
pip install -r requirements.txt
cp .env.example .env          # Windows: copy .env.example .env
# open backend/.env and paste your Adaption key after LLM_API_KEY=
uvicorn app.main:app --reload --port 8000
```

**Terminal 2: frontend**

```bash
cd frontend
npm install
npm run dev
```

The first start downloads a small embedding model (~130 MB) once.

Open <http://localhost:5173>, click **Load demo data**, wait about 4–5 minutes until all 19 documents show
**ready** in the Library. If any show **failed**, click its Retry button, then try Ask, Graph, Timeline, Insights and Impact.

API docs: <http://localhost:8000/docs>

### Troubleshooting

| Problem | Fix |
|---|---|
| Sidebar says "AI key missing or backend down" | Backend not running, or `LLM_API_KEY` empty in `backend/.env`. Restart uvicorn after editing `.env`. |
| Documents show **failed** with `429` | Adaption rate limit. Set `LLM_MAX_ASYNC=2` in `.env`, restart, then click **Retry** on the failed documents. |
| Changed `EMBED_PROVIDER`, `EMBED_MODEL` or `EMBED_DIM` | Stop the backend, delete `backend/data/`, start again and reload documents. |
| `npm run dev` shows errors about `/api` | Start the backend first, on port 8000. |

## Project layout

```
backend/
  app/main.py        HTTP routes
  app/memory.py      LightRAG engine (insert, ask, graph)
  app/extract.py     LLM extraction of summary, people, decisions
  app/insights.py    briefing + who-knows-what
  app/evaluate.py    benchmark vs keyword search
  app/store.py       SQLite: documents, decisions, query log
  app/parsers.py     file -> text
  sample_data/       demo company: 11 meetings, emails, chats, reports, ADR
  eval/questions.json  12 benchmark questions with expected answers
frontend/src/
  api.ts             every backend call + types
  components/ui.tsx  shared buttons, cards, badges
  pages/*.tsx        one file per page
docs/PLAN.md         team plan, branches, tasks and prompts
docs/DEMO_SCRIPT.md  3-minute demo script
```

## Team workflow

See [docs/PLAN.md](docs/PLAN.md). In short: one branch per person, PRs into `main`, only the lead merges, and
never commit `.env`.
