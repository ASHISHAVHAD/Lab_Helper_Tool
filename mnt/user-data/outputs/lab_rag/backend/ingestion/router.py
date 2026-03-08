"""
ingestion/router.py
Handles file uploads and material management for instructors.
Ingestion runs as a FastAPI BackgroundTask so the upload response
is returned immediately.
"""
import logging
import os
import uuid
from pathlib import Path
from typing import List

from fastapi import APIRouter, BackgroundTasks, Depends, File, HTTPException, UploadFile
from sqlalchemy.orm import Session

from auth.utils import require_instructor
from config import settings
from database import get_db, SessionLocal
from ingestion.embedder import ingest_file
from ingestion.processor import SUPPORTED_EXTENSIONS
from models import Course, Material, MaterialStatus, User
from retrieval.vector_store import delete_material_vectors
from schemas import MaterialOut

logger = logging.getLogger(__name__)
router = APIRouter()


# ── Background ingestion task ─────────────────────────────────────────────────

def _run_ingestion(
    file_path: str,
    course_id: int,
    material_id: int,
    original_filename: str,
) -> None:
    """Runs in a thread-pool background task — has its own DB session."""
    db = SessionLocal()
    try:
        material = db.query(Material).filter(Material.id == material_id).first()
        if not material:
            return

        material.status = MaterialStatus.processing
        db.commit()

        chunk_count = ingest_file(file_path, course_id, material_id, original_filename)

        material.status = MaterialStatus.completed
        material.chunk_count = chunk_count
        db.commit()

    except Exception as exc:
        logger.error("Ingestion failed (material=%d): %s", material_id, exc)
        db.rollback()
        # Re-open a fresh session for the error update
        db2 = SessionLocal()
        try:
            mat = db2.query(Material).filter(Material.id == material_id).first()
            if mat:
                mat.status = MaterialStatus.failed
                mat.error_message = str(exc)[:1000]
                db2.commit()
        finally:
            db2.close()
    finally:
        db.close()


# ── Routes ────────────────────────────────────────────────────────────────────

@router.post(
    "/courses/{course_id}/materials",
    response_model=MaterialOut,
    status_code=201,
)
async def upload_material(
    course_id: int,
    background_tasks: BackgroundTasks,
    file: UploadFile = File(...),
    db: Session = Depends(get_db),
    current_user: User = Depends(require_instructor),
):
    # Verify ownership
    course = db.query(Course).filter(
        Course.id == course_id,
        Course.instructor_id == current_user.id,
    ).first()
    if not course:
        raise HTTPException(status_code=404, detail="Course not found")

    # Validate extension
    ext = Path(file.filename).suffix.lower()
    if ext not in SUPPORTED_EXTENSIONS:
        raise HTTPException(
            status_code=400,
            detail=f"Unsupported file type '{ext}'. Supported: {', '.join(sorted(SUPPORTED_EXTENSIONS))}",
        )

    # Read and validate size
    contents = await file.read()
    max_bytes = settings.MAX_FILE_SIZE_MB * 1024 * 1024
    if len(contents) > max_bytes:
        raise HTTPException(
            status_code=413,
            detail=f"File exceeds {settings.MAX_FILE_SIZE_MB} MB limit",
        )

    # Persist file
    os.makedirs(settings.UPLOAD_DIR, exist_ok=True)
    stored_name = f"{uuid.uuid4()}{ext}"
    file_path = os.path.join(settings.UPLOAD_DIR, stored_name)
    with open(file_path, "wb") as fh:
        fh.write(contents)

    # Create DB record
    material = Material(
        course_id=course_id,
        filename=stored_name,
        original_filename=file.filename,
        file_type=ext.lstrip("."),
        file_path=file_path,
        status=MaterialStatus.pending,
    )
    db.add(material)
    db.commit()
    db.refresh(material)

    # Queue ingestion in background
    background_tasks.add_task(
        _run_ingestion,
        file_path,
        course_id,
        material.id,
        file.filename,
    )

    return material


@router.get("/courses/{course_id}/materials", response_model=List[MaterialOut])
def list_materials(
    course_id: int,
    db: Session = Depends(get_db),
    current_user: User = Depends(require_instructor),
):
    if not db.query(Course).filter(
        Course.id == course_id,
        Course.instructor_id == current_user.id,
    ).first():
        raise HTTPException(status_code=404, detail="Course not found")

    return db.query(Material).filter(Material.course_id == course_id).all()


@router.delete("/courses/{course_id}/materials/{material_id}")
def delete_material(
    course_id: int,
    material_id: int,
    db: Session = Depends(get_db),
    current_user: User = Depends(require_instructor),
):
    if not db.query(Course).filter(
        Course.id == course_id,
        Course.instructor_id == current_user.id,
    ).first():
        raise HTTPException(status_code=404, detail="Course not found")

    material = db.query(Material).filter(
        Material.id == material_id,
        Material.course_id == course_id,
    ).first()
    if not material:
        raise HTTPException(status_code=404, detail="Material not found")

    # Remove vectors then file
    delete_material_vectors(material_id)
    if os.path.exists(material.file_path):
        os.remove(material.file_path)

    db.delete(material)
    db.commit()
    return {"message": "Material deleted"}
