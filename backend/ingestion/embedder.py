"""
ingestion/embedder.py
Splits loaded documents into chunks and stores them in the vector store.
"""
import logging
from typing import List

from langchain.text_splitter import RecursiveCharacterTextSplitter
from langchain_core.documents import Document

from config import settings
from ingestion.processor import process_file
from retrieval.vector_store import get_vector_store

logger = logging.getLogger(__name__)


def _get_splitter() -> RecursiveCharacterTextSplitter:
    return RecursiveCharacterTextSplitter(
        chunk_size=settings.CHUNK_SIZE,
        chunk_overlap=settings.CHUNK_OVERLAP,
        separators=["\n\n", "\n", ". ", " ", ""],
        length_function=len,
    )


def ingest_file(
    file_path: str,
    course_id: int,
    material_id: int,
    original_filename: str,
) -> int:
    """
    Full ingestion pipeline for a single file:
      load → chunk → annotate metadata → embed → store in Qdrant

    Returns the number of chunks created.
    """
    # ── 1. Load ──────────────────────────────────────────────────────────────
    raw_docs: List[Document] = process_file(file_path)
    if not raw_docs:
        logger.warning("No text extracted from %s", original_filename)
        return 0

    # ── 2. Annotate with shared metadata ─────────────────────────────────────
    for doc in raw_docs:
        doc.metadata.setdefault("source", original_filename)
        doc.metadata["course_id"] = course_id
        doc.metadata["material_id"] = material_id

    # ── 3. Chunk ──────────────────────────────────────────────────────────────
    splitter = _get_splitter()
    chunks: List[Document] = splitter.split_documents(raw_docs)
    if not chunks:
        logger.warning("Chunking produced 0 chunks for %s", original_filename)
        return 0

    # Add chunk-level index for traceability
    for i, chunk in enumerate(chunks):
        chunk.metadata["chunk_index"] = i

    # ── 4. Embed + store ──────────────────────────────────────────────────────
    vector_store = get_vector_store()
    vector_store.add_documents(chunks)

    logger.info(
        "Ingested '%s' → %d chunks (course=%d, material=%d)",
        original_filename, len(chunks), course_id, material_id,
    )
    return len(chunks)
