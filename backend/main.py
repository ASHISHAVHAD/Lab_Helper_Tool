"""
main.py — FastAPI application entry point.

Start with:
    cd backend
    uvicorn main:app --host 0.0.0.0 --port 8000 --reload
"""
import logging
import os

from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware

from config import settings

# ── Logging ───────────────────────────────────────────────────────────────────
logging.basicConfig(
    level=logging.DEBUG if settings.DEBUG else logging.INFO,
    format="%(asctime)s  %(levelname)-8s  %(name)s — %(message)s",
)
logger = logging.getLogger(__name__)

# ── Database setup ────────────────────────────────────────────────────────────
from database import Base, engine
import models  # noqa: F401 — ensures all ORM models are registered

Base.metadata.create_all(bind=engine)
os.makedirs(settings.UPLOAD_DIR, exist_ok=True)

# ── FastAPI app ───────────────────────────────────────────────────────────────
app = FastAPI(
    title=settings.APP_NAME,
    description="RAG-powered Lab Assistant — backend API",
    version="1.0.0",
    docs_url="/api/docs",
    redoc_url="/api/redoc",
)

app.add_middleware(
    CORSMiddleware,
    allow_origins=["http://localhost:3000", "http://localhost:5173"],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

# ── Routers ───────────────────────────────────────────────────────────────────
from auth.router import router as auth_router
from chat.router import router as chat_router
from courses.router import router as courses_router
from ingestion.router import router as ingestion_router

app.include_router(auth_router,      prefix="/api/auth",    tags=["Auth"])
app.include_router(courses_router,   prefix="/api/courses", tags=["Courses"])
app.include_router(ingestion_router, prefix="/api",         tags=["Ingestion"])
app.include_router(chat_router,      prefix="/api/chat",    tags=["Chat"])


# ── Startup event ─────────────────────────────────────────────────────────────
@app.on_event("startup")
async def on_startup() -> None:
    try:
        from retrieval.vector_store import init_vector_store
        init_vector_store()
    except Exception as exc:
        logger.warning(
            "Vector store initialization failed (is Qdrant running?): %s", exc
        )


# ── Health check ──────────────────────────────────────────────────────────────
@app.get("/api/health", tags=["Health"])
def health():
    return {"status": "ok", "service": settings.APP_NAME}
