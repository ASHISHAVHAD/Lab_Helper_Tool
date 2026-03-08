"""
retrieval/retriever.py
Wraps vector-store similarity search with course-level metadata filtering.
"""
import logging
from typing import List

from langchain_core.documents import Document
from qdrant_client.models import FieldCondition, Filter, MatchValue

from config import settings
from retrieval.vector_store import get_vector_store

logger = logging.getLogger(__name__)


def retrieve_documents(
    query: str,
    course_id: int,
    k: int | None = None,
) -> List[Document]:
    """
    Return the top-k most relevant document chunks for *query*,
    restricted to chunks that belong to *course_id*.
    """
    if k is None:
        k = settings.TOP_K

    vector_store = get_vector_store()

    course_filter = Filter(
        must=[
            FieldCondition(
                key="metadata.course_id",
                match=MatchValue(value=course_id),
            )
        ]
    )

    try:
        docs = vector_store.similarity_search(
            query=query,
            k=k,
            filter=course_filter,
        )
        return docs
    except Exception as e:
        logger.error("Retrieval error for course %d: %s", course_id, e)
        return []


def format_context(docs: List[Document]) -> str:
    """
    Concatenate retrieved chunks into a single context block
    that the LLM can reason over.
    """
    if not docs:
        return "No relevant course material was found for this query."

    parts = []
    for i, doc in enumerate(docs, 1):
        source = doc.metadata.get("source", "Unknown")
        page = doc.metadata.get("page", "")
        loc = f", page {page}" if page else ""
        parts.append(f"[Excerpt {i} — {source}{loc}]\n{doc.page_content.strip()}")

    return "\n\n---\n\n".join(parts)


def get_sources(docs: List[Document]) -> List[dict]:
    """
    Extract deduplicated source information for display in the UI.
    """
    seen: set = set()
    sources: List[dict] = []

    for doc in docs:
        source = doc.metadata.get("source", "Unknown")
        page = doc.metadata.get("page", "")
        key = f"{source}::{page}"
        if key not in seen:
            seen.add(key)
            sources.append(
                {
                    "source": source,
                    "page": page,
                    "material_id": doc.metadata.get("material_id"),
                }
            )

    return sources
