"""
retrieval/vector_store.py
Manages the Qdrant vector store as a module-level singleton so the
embedding model is loaded only once on first use.
"""
import logging
from typing import Optional

from langchain_huggingface import HuggingFaceEmbeddings
from langchain_qdrant import QdrantVectorStore
from qdrant_client import QdrantClient
from qdrant_client.models import (
    Distance,
    FieldCondition,
    Filter,
    FilterSelector,
    MatchValue,
    VectorParams,
)

from config import settings

logger = logging.getLogger(__name__)

# ── Module-level singletons ────────────────────────────────────────────────────
_qdrant_client: Optional[QdrantClient] = None
_embeddings: Optional[HuggingFaceEmbeddings] = None
_vector_store: Optional[QdrantVectorStore] = None


def get_qdrant_client() -> QdrantClient:
    global _qdrant_client
    if _qdrant_client is None:
        _qdrant_client = QdrantClient(
            host=settings.QDRANT_HOST,
            port=settings.QDRANT_PORT,
        )
    return _qdrant_client


def get_embeddings() -> HuggingFaceEmbeddings:
    global _embeddings
    if _embeddings is None:
        logger.info("Loading embedding model: %s", settings.EMBEDDING_MODEL)
        _embeddings = HuggingFaceEmbeddings(
            model_name=settings.EMBEDDING_MODEL,
            model_kwargs={"device": "cpu"},
            encode_kwargs={"normalize_embeddings": True},
        )
    return _embeddings


def init_vector_store() -> None:
    """
    Called at application startup.
    Creates the Qdrant collection if it does not yet exist.
    """
    client = get_qdrant_client()
    embeddings = get_embeddings()

    existing = [c.name for c in client.get_collections().collections]
    if settings.QDRANT_COLLECTION not in existing:
        # Determine vector dimension from a test embedding
        dim = len(embeddings.embed_query("hello"))
        client.create_collection(
            collection_name=settings.QDRANT_COLLECTION,
            vectors_config=VectorParams(size=dim, distance=Distance.COSINE),
        )
        logger.info(
            "Created Qdrant collection '%s' (dim=%d)",
            settings.QDRANT_COLLECTION,
            dim,
        )
    else:
        logger.info("Qdrant collection '%s' already exists", settings.QDRANT_COLLECTION)


def get_vector_store() -> QdrantVectorStore:
    global _vector_store
    if _vector_store is None:
        _vector_store = QdrantVectorStore(
            client=get_qdrant_client(),
            collection_name=settings.QDRANT_COLLECTION,
            embedding=get_embeddings(),
        )
    return _vector_store


# ── Deletion helpers ──────────────────────────────────────────────────────────

def _make_filter(key: str, value: int) -> Filter:
    return Filter(
        must=[FieldCondition(key=f"metadata.{key}", match=MatchValue(value=value))]
    )


def delete_course_vectors(course_id: int) -> None:
    """Remove all indexed chunks belonging to a course."""
    try:
        get_qdrant_client().delete(
            collection_name=settings.QDRANT_COLLECTION,
            points_selector=FilterSelector(filter=_make_filter("course_id", course_id)),
        )
        logger.info("Deleted vectors for course_id=%d", course_id)
    except Exception as e:
        logger.warning("Could not delete vectors for course %d: %s", course_id, e)


def delete_material_vectors(material_id: int) -> None:
    """Remove all indexed chunks belonging to a single material."""
    try:
        get_qdrant_client().delete(
            collection_name=settings.QDRANT_COLLECTION,
            points_selector=FilterSelector(filter=_make_filter("material_id", material_id)),
        )
        logger.info("Deleted vectors for material_id=%d", material_id)
    except Exception as e:
        logger.warning("Could not delete vectors for material %d: %s", material_id, e)
