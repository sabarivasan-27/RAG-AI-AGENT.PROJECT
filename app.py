"""Streamlit entry point for the Organizational Memory System."""

import streamlit as st

from core.config import load_config


def main() -> None:
    """Render the initial Phase 2 foundation interface."""
    st.set_page_config(
        page_title="Organizational Memory System",
        page_icon="🧠",
        layout="centered",
    )

    st.title("Organizational Memory System")
    st.markdown(
        "An AI-powered knowledge assistant designed to ingest organizational "
        "documents, index them into a local vector store, and answer questions "
        "using Retrieval-Augmented Generation (RAG)."
    )

    st.success("Application foundation is ready (Phase 2).")

    config = load_config()
    summary = config.safe_summary()

    with st.container(border=True):
        st.subheader("System Status")
        col1, col2 = st.columns(2)
        with col1:
            st.metric("AI Provider", str(summary["provider"]).upper())
            st.write(f"**Model:** `{summary['model']}`")
        with col2:
            key_status = "Configured" if summary["api_key_configured"] else "Not configured"
            st.metric("API Key", key_status)
            st.write(f"**Endpoint:** `{summary['base_url']}`")

        if not config.is_configured:
            st.info(
                "Create a `.env` file from `.env.example` and set `AI_API_KEY` "
                "before running AI queries in upcoming phases."
            )

    with st.sidebar:
        st.header("Project Modules")
        st.markdown(
            "- `core/` — Configuration & LLM abstraction\n"
            "- `ingestion/` — Document loading & chunking (upcoming)\n"
            "- `retrieval/` — Embeddings & vector store (upcoming)\n"
            "- `services/` — RAG orchestration (upcoming)"
        )


if __name__ == "__main__":
    main()
