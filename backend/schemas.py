from __future__ import annotations

from datetime import datetime
from typing import List, Optional

from pydantic import BaseModel, ConfigDict, EmailStr

from models import MaterialStatus, UserRole


# ── Shared config ─────────────────────────────────────────────────────────────

class ORMModel(BaseModel):
    model_config = ConfigDict(from_attributes=True)


# ── Auth ──────────────────────────────────────────────────────────────────────

class UserCreate(BaseModel):
    name: str
    email: EmailStr
    password: str
    role: UserRole


class UserLogin(BaseModel):
    email: EmailStr
    password: str


class UserOut(ORMModel):
    id: int
    name: str
    email: str
    role: UserRole
    created_at: datetime


class Token(BaseModel):
    access_token: str
    token_type: str
    user: UserOut


# ── Course ────────────────────────────────────────────────────────────────────

class CourseCreate(BaseModel):
    name: str
    description: Optional[str] = None
    hint_level: int = 2  # 1-3


class CourseUpdate(BaseModel):
    name: Optional[str] = None
    description: Optional[str] = None
    hint_level: Optional[int] = None
    is_active: Optional[bool] = None


class CourseOut(ORMModel):
    id: int
    name: str
    description: Optional[str]
    course_code: str
    instructor_id: int
    is_active: bool
    hint_level: int
    created_at: datetime
    enrollment_count: Optional[int] = None
    instructor: Optional[UserOut] = None


# ── Enrollment ────────────────────────────────────────────────────────────────

class EnrollmentOut(ORMModel):
    id: int
    student_id: int
    course_id: int
    enrolled_at: datetime
    course: Optional[CourseOut] = None


# ── Material ──────────────────────────────────────────────────────────────────

class MaterialOut(ORMModel):
    id: int
    course_id: int
    filename: str
    original_filename: str
    file_type: str
    status: MaterialStatus
    chunk_count: int
    error_message: Optional[str]
    uploaded_at: datetime


# ── Chat ──────────────────────────────────────────────────────────────────────

class ChatMessageCreate(BaseModel):
    content: str


class ChatMessageOut(ORMModel):
    id: int
    role: str
    content: str
    sources: Optional[str]   # raw JSON string
    created_at: datetime


class ChatResponse(BaseModel):
    message: ChatMessageOut
    sources: List[dict] = []
