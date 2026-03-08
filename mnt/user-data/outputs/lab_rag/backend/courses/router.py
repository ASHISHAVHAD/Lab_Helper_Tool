import random
import string
from typing import List

from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy.orm import Session, joinedload

from auth.utils import get_current_user, require_instructor, require_student
from database import get_db
from models import Course, Enrollment, User, UserRole
from schemas import CourseCreate, CourseOut, CourseUpdate, EnrollmentOut

router = APIRouter()


# ── Helpers ───────────────────────────────────────────────────────────────────

def _generate_code(length: int = 8) -> str:
    return "".join(random.choices(string.ascii_uppercase + string.digits, k=length))


def _unique_code(db: Session) -> str:
    for _ in range(10):
        code = _generate_code()
        if not db.query(Course).filter(Course.course_code == code).first():
            return code
    raise RuntimeError("Could not generate unique course code")


# ── Instructor routes ─────────────────────────────────────────────────────────

@router.post("/", response_model=CourseOut, status_code=201)
def create_course(
    payload: CourseCreate,
    db: Session = Depends(get_db),
    current_user: User = Depends(require_instructor),
):
    course = Course(
        name=payload.name,
        description=payload.description,
        course_code=_unique_code(db),
        instructor_id=current_user.id,
        hint_level=max(1, min(3, payload.hint_level)),
    )
    db.add(course)
    db.commit()
    db.refresh(course)
    return course


@router.get("/my", response_model=List[CourseOut])
def list_my_courses(
    db: Session = Depends(get_db),
    current_user: User = Depends(require_instructor),
):
    return (
        db.query(Course)
        .options(joinedload(Course.enrollments))
        .filter(Course.instructor_id == current_user.id)
        .all()
    )


@router.put("/{course_id}", response_model=CourseOut)
def update_course(
    course_id: int,
    payload: CourseUpdate,
    db: Session = Depends(get_db),
    current_user: User = Depends(require_instructor),
):
    course = db.query(Course).filter(
        Course.id == course_id,
        Course.instructor_id == current_user.id,
    ).first()
    if not course:
        raise HTTPException(status_code=404, detail="Course not found")

    for field, value in payload.model_dump(exclude_unset=True).items():
        setattr(course, field, value)

    db.commit()
    db.refresh(course)
    return course


@router.delete("/{course_id}")
def delete_course(
    course_id: int,
    db: Session = Depends(get_db),
    current_user: User = Depends(require_instructor),
):
    course = db.query(Course).filter(
        Course.id == course_id,
        Course.instructor_id == current_user.id,
    ).first()
    if not course:
        raise HTTPException(status_code=404, detail="Course not found")

    # Also remove vectors from Qdrant
    try:
        from retrieval.vector_store import delete_course_vectors
        delete_course_vectors(course_id)
    except Exception:
        pass

    db.delete(course)
    db.commit()
    return {"message": "Course deleted"}


@router.get("/enrolled-students/{course_id}")
def enrolled_students(
    course_id: int,
    db: Session = Depends(get_db),
    current_user: User = Depends(require_instructor),
):
    course = db.query(Course).filter(
        Course.id == course_id,
        Course.instructor_id == current_user.id,
    ).first()
    if not course:
        raise HTTPException(status_code=404, detail="Course not found")

    enrollments = (
        db.query(Enrollment)
        .options(joinedload(Enrollment.student))
        .filter(Enrollment.course_id == course_id)
        .all()
    )
    return [
        {"id": e.student.id, "name": e.student.name, "email": e.student.email,
         "enrolled_at": e.enrolled_at}
        for e in enrollments
    ]


# ── Student routes ────────────────────────────────────────────────────────────

@router.get("/enrolled", response_model=List[CourseOut])
def list_enrolled_courses(
    db: Session = Depends(get_db),
    current_user: User = Depends(require_student),
):
    enrollments = (
        db.query(Enrollment)
        .options(joinedload(Enrollment.course).joinedload(Course.enrollments))
        .filter(Enrollment.student_id == current_user.id)
        .all()
    )
    return [e.course for e in enrollments]


@router.post("/{course_id}/enroll", response_model=EnrollmentOut, status_code=201)
def enroll(
    course_id: int,
    db: Session = Depends(get_db),
    current_user: User = Depends(require_student),
):
    course = db.query(Course).filter(
        Course.id == course_id,
        Course.is_active == True,
    ).first()
    if not course:
        raise HTTPException(status_code=404, detail="Course not found or inactive")

    if db.query(Enrollment).filter(
        Enrollment.student_id == current_user.id,
        Enrollment.course_id == course_id,
    ).first():
        raise HTTPException(status_code=400, detail="Already enrolled")

    enrollment = Enrollment(student_id=current_user.id, course_id=course_id)
    db.add(enrollment)
    db.commit()
    db.refresh(enrollment)
    return enrollment


@router.delete("/{course_id}/unenroll")
def unenroll(
    course_id: int,
    db: Session = Depends(get_db),
    current_user: User = Depends(require_student),
):
    enrollment = db.query(Enrollment).filter(
        Enrollment.student_id == current_user.id,
        Enrollment.course_id == course_id,
    ).first()
    if not enrollment:
        raise HTTPException(status_code=404, detail="Not enrolled")

    db.delete(enrollment)
    db.commit()
    return {"message": "Unenrolled successfully"}


# ── Shared routes ─────────────────────────────────────────────────────────────

@router.get("/", response_model=List[CourseOut])
def list_all_courses(
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    """All active courses — visible to everyone (for browsing)."""
    return (
        db.query(Course)
        .options(joinedload(Course.enrollments), joinedload(Course.instructor))
        .filter(Course.is_active == True)
        .all()
    )


@router.get("/{course_id}", response_model=CourseOut)
def get_course(
    course_id: int,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    course = (
        db.query(Course)
        .options(joinedload(Course.enrollments), joinedload(Course.instructor))
        .filter(Course.id == course_id)
        .first()
    )
    if not course:
        raise HTTPException(status_code=404, detail="Course not found")
    return course
