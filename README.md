# Organizational Memory System

An AI-powered knowledge assistant built with Python, Streamlit, and Retrieval-Augmented Generation (RAG). It is designed to ingest organizational documents (PDFs, Word documents, and text files), store their vector embeddings locally, and answer questions grounded in your organization's knowledge base.

> **Current Status:** Phase 2 (Project Foundation) is complete. Document ingestion, embeddings, vector search, and full RAG orchestration will be added in upcoming phases.

---

## Features & Planned Architecture

- **Provider-Agnostic LLM Layer**: Uses `core/config.py` and `core/llm.py` to decouple AI provider configuration from application logic, with Groq configured initially.
- **Secret-Safe Configuration**: Loads credentials via `.env` (`python-dotenv`) and excludes sensitive files via `.gitignore`.
- **Modular RAG Pipeline** *(in progress)*: Clean separation between document ingestion, vector retrieval, and orchestration services.

### Architecture Layers

The system follows a modular, layered architecture so each responsibility stays isolated and easy to extend:

1. **Presentation Layer (`app.py`)**
   - Streamlit web interface for uploading documents, inspecting system status, and asking questions.
2. **Core Layer (`core/`)**
   - `config.py`: Loads environment variables (`AI_PROVIDER`, `AI_API_KEY`, `AI_MODEL`, `AI_BASE_URL`) safely via `python-dotenv`.
   - `llm.py`: Provider-agnostic LLM interface (`BaseLLMProvider`) with `GroqProvider` as the initial implementation, making it easy to swap or add providers later.
3. **Ingestion Layer (`ingestion/`)** *(planned)*
   - `document_loader.py`: Extracts text and metadata from PDF (`pymupdf`), DOCX (`python-docx`), and text files.
   - `chunker.py`: Splits extracted text into overlapping chunks for indexing.
4. **Retrieval Layer (`retrieval/`)** *(planned)*
   - `embeddings.py`: Generates vector embeddings using `sentence-transformers`.
   - `vector_store.py`: Persists and queries document chunks in local `chromadb`.
5. **Service Layer (`services/`)** *(planned)*
   - `rag_service.py`: Coordinates retrieval and LLM generation to produce grounded answers.

---

## Technology Stack

- **Frontend / UI**: Streamlit
- **LLM Provider**: Groq (`groq` SDK / OpenAI-compatible endpoint)
- **Configuration**: `python-dotenv`
- **Document Parsing**: PyMuPDF (`pymupdf`), `python-docx`
- **Embeddings & Vector Store**: `sentence-transformers`, ChromaDB (`chromadb`)
- **Language**: Python 3.11+

---

## Folder Structure

```text
RAG-AI-AGENT.PROJECT/
├── app.py                  # Streamlit application entry point
├── requirements.txt        # Python dependencies
├── .env.example            # Template for environment variables
├── .gitignore              # Git exclusions for secrets, caches, and local data
├── README.md               # Project documentation
├── core/
│   ├── __init__.py
│   ├── config.py           # Environment & AI provider configuration
│   └── llm.py              # LLM provider abstraction & Groq implementation
├── ingestion/
│   ├── __init__.py
│   ├── document_loader.py  # Document parsing (upcoming)
│   └── chunker.py          # Text chunking (upcoming)
├── retrieval/
│   ├── __init__.py
│   ├── embeddings.py       # Embedding generation (upcoming)
│   └── vector_store.py     # ChromaDB vector store (upcoming)
├── services/
│   ├── __init__.py
│   └── rag_service.py      # RAG pipeline orchestration (upcoming)
├── data/
│   └── .gitkeep            # Local document & vector store directory
└── tests/
    └── .gitkeep            # Automated tests directory
```

---

## Setup on Windows

### 1. Create a Python Virtual Environment

Open PowerShell in the project folder (`D:\downloads\RAG-AI-AGENT.PROJECT`) and run:

```powershell
python -m venv .venv
```

Activate the virtual environment:

```powershell
.\.venv\Scripts\Activate.ps1
```

> If PowerShell blocks script execution, run `Set-ExecutionPolicy -Scope CurrentUser -ExecutionPolicy RemoteSigned` once and try activating again.

### 2. Install Dependencies

With the virtual environment activated, install the required packages:

```powershell
pip install -r requirements.txt
```

### 3. Configure Environment Variables

Copy `.env.example` to `.env`:

```powershell
Copy-Item .env.example .env
```

Open `.env` in your editor and replace `your_api_key_here` with your actual Groq API key:

```env
AI_PROVIDER=groq
AI_API_KEY=your_actual_groq_api_key
AI_MODEL=llama-3.3-70b-versatile
AI_BASE_URL=https://api.groq.com/openai/v1
```

Never commit `.env` to Git (it is already excluded by `.gitignore`).

### 4. Launch the Streamlit Application

Run:

```powershell
streamlit run app.py
```

Streamlit will print a local URL (typically `http://localhost:8501`) that you can open in your browser.

---

## Development Roadmap

- **Phase 1**: Repository initialization and project planning.
- **Phase 2** *(complete)*: Project foundation, directory structure, secret-safe configuration, LLM provider abstraction, and initial Streamlit UI.
- **Phase 3** *(planned)*: Document ingestion pipeline (`document_loader.py` and `chunker.py`).
- **Phase 4** *(planned)*: Local embeddings and ChromaDB vector store (`embeddings.py` and `vector_store.py`).
- **Phase 5** *(planned)*: End-to-end RAG orchestration (`rag_service.py`) and interactive Q&A in Streamlit.
- **Phase 6** *(planned)*: Automated tests and evaluation.
