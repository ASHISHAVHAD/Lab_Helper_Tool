from pydantic_settings import BaseSettings
from functools import lru_cache


class Settings(BaseSettings):
    # ── App ───────────────────────────────────
    APP_NAME: str = "Lab RAG Assistant"
    DEBUG: bool = False

    # ── Database ──────────────────────────────
    DATABASE_URL: str = "sqlite:///./lab_rag.db"

    # ── Security ──────────────────────────────
    SECRET_KEY: str = "change-this-in-production"
    ALGORITHM: str = "HS256"
    ACCESS_TOKEN_EXPIRE_MINUTES: int = 1440  # 24 hours

    # ── Qdrant ────────────────────────────────
    QDRANT_HOST: str = "localhost"
    QDRANT_PORT: int = 6333
    QDRANT_COLLECTION: str = "lab_rag_docs"

    # ── Embeddings ────────────────────────────
    EMBEDDING_MODEL: str = "BAAI/bge-large-en-v1.5"

    # ── SGLang ────────────────────────────────
    SGLANG_BASE_URL: str = "http://localhost:30000/v1"
    SGLANG_MODEL: str = "meta-llama/Llama-3.1-8B-Instruct"
    SGLANG_API_KEY: str = "dummy"
    SGLANG_MAX_TOKENS: int = 1024
    SGLANG_TEMPERATURE: float = 0.7

    # ── RAG ───────────────────────────────────
    CHUNK_SIZE: int = 512
    CHUNK_OVERLAP: int = 64
    TOP_K: int = 5
    HISTORY_WINDOW: int = 6  # recent messages to include in context

    # ── Upload ────────────────────────────────
    UPLOAD_DIR: str = "./uploads"
    MAX_FILE_SIZE_MB: int = 100

    class Config:
        env_file = ".env"


@lru_cache()
def get_settings() -> Settings:
    return Settings()


settings = get_settings()
