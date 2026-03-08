"""
chat/router.py
Handles student ↔ LLM conversations with RAG-backed context.
"""
import json
import logging
from typing import List

from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy.orm import Session

from auth.utils import get_current_user
from config import settings
from database import get_db
from generation.prompt import build_system_prompt
from generation.sglang_client import generate_response
from models import (
    ChatMessage,
    ChatSession,
    Course,
    Enrollment,
    User,
    UserRole,
)
from retrieval.retriever import format_context, get_sources, retrieve_documents
from schemas import ChatMessageCreate, ChatMessageOut, ChatResponse

logger = logging.getLogger(__name__)
router = APIRouter()


# ── Helpers ───────────────────────────────────────────────────────────────────

def _get_or_create_session(
    db: Session,
    user_id: int,
    course_id: int,
) -> ChatSession:
    session = db.query(ChatSession).filter(
        ChatSession.student_id == user_id,
        ChatSession.course_id == course_id,
    ).first()
    if not session:
        session = ChatSession(student_id=user_id, course_id=course_id)
        db.add(session)
        db.commit()
        db.refresh(session)
    return session


def _check_access(
    db: Session,
    user: User,
    course_id: int,
) -> Course:
    """Students must be enrolled; instructors may access any of their courses."""
    course = db.query(Course).filter(Course.id == course_id).first()
    if not course:
        raise HTTPException(status_code=404, detail="Course not found")

    if user.role == UserRole.student:
        enrolled = db.query(Enrollment).filter(
            Enrollment.student_id == user.id,
            Enrollment.course_id == course_id,
        ).first()
        if not enrolled:
            raise HTTPException(status_code=403, detail="You are not enrolled in this course")

    return course


# ── Routes ────────────────────────────────────────────────────────────────────

@router.post("/{course_id}/message", response_model=ChatResponse)
def send_message(
    course_id: int,
    payload: ChatMessageCreate,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    course = _check_access(db, current_user, course_id)
    session = _get_or_create_session(db, current_user.id, course_id)

    # ── Recent conversation history ───────────────────────────────────────────
    recent = (
        db.query(ChatMessage)
        .filter(ChatMessage.session_id == session.id)
        .order_by(ChatMessage.created_at.desc())
        .limit(settings.HISTORY_WINDOW)
        .all()
    )
    recent.reverse()
    history = [{"role": m.role, "content": m.content} for m in recent]

    # ── RAG retrieval ─────────────────────────────────────────────────────────
    docs = retrieve_documents(payload.content, course_id)
    context = format_context(docs)
    sources = get_sources(docs)

    # ── Prompt construction ───────────────────────────────────────────────────
    system_prompt = build_system_prompt(
        course_name=course.name,
        context=context,
        hint_level=course.hint_level,
    )

    # ── LLM generation ────────────────────────────────────────────────────────
    try:
        answer = generate_response(system_prompt, history, payload.content)
    except Exception as exc:
        logger.error("Generation error: %s", exc)
        raise HTTPException(
            status_code=503,
            detail="LLM service is unavailable. Ensure SGLang is running.",
        )

    # ── Persist messages ──────────────────────────────────────────────────────
    db.add(ChatMessage(session_id=session.id, role="user", content=payload.content))
    assistant_msg = ChatMessage(
        session_id=session.id,
        role="assistant",
        content=answer,
        sources=json.dumps(sources) if sources else None,
    )
    db.add(assistant_msg)
    db.commit()
    db.refresh(assistant_msg)

    return ChatResponse(message=assistant_msg, sources=sources)


@router.get("/{course_id}/history", response_model=List[ChatMessageOut])
def get_history(
    course_id: int,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    session = db.query(ChatSession).filter(
        ChatSession.student_id == current_user.id,
        ChatSession.course_id == course_id,
    ).first()
    if not session:
        return []

    return (
        db.query(ChatMessage)
        .filter(ChatMessage.session_id == session.id)
        .order_by(ChatMessage.created_at)
        .all()
    )


@router.delete("/{course_id}/history")
def clear_history(
    course_id: int,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    session = db.query(ChatSession).filter(
        ChatSession.student_id == current_user.id,
        ChatSession.course_id == course_id,
    ).first()
    if session:
        db.query(ChatMessage).filter(ChatMessage.session_id == session.id).delete()
        db.commit()
    return {"message": "Chat history cleared"}
