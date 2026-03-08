"""
ingestion/processor.py
Loads each supported file type into a list of LangChain Documents.
"""
import logging
from pathlib import Path
from typing import List

from langchain_core.documents import Document

logger = logging.getLogger(__name__)


# ── Individual loaders ────────────────────────────────────────────────────────

def _load_pdf(path: str) -> List[Document]:
    from langchain_community.document_loaders import PyMuPDFLoader
    return PyMuPDFLoader(path).load()


def _load_docx(path: str) -> List[Document]:
    from langchain_community.document_loaders import Docx2txtLoader
    return Docx2txtLoader(path).load()


def _load_pptx(path: str) -> List[Document]:
    """
    python-pptx based loader — extracts text from each slide.
    """
    try:
        from pptx import Presentation  # type: ignore

        prs = Presentation(path)
        docs: List[Document] = []
        for slide_num, slide in enumerate(prs.slides, 1):
            texts = []
            for shape in slide.shapes:
                if shape.has_text_frame:
                    for para in shape.text_frame.paragraphs:
                        line = " ".join(run.text for run in para.runs).strip()
                        if line:
                            texts.append(line)
            if texts:
                docs.append(
                    Document(
                        page_content="\n".join(texts),
                        metadata={"source": Path(path).name, "page": slide_num},
                    )
                )
        return docs
    except Exception as e:
        logger.error("PPTX loading failed: %s", e)
        return []


def _load_image(path: str) -> List[Document]:
    """OCR an image file using pytesseract."""
    try:
        import pytesseract  # type: ignore
        from PIL import Image  # type: ignore

        img = Image.open(path)
        text = pytesseract.image_to_string(img).strip()
        if text:
            return [
                Document(
                    page_content=text,
                    metadata={"source": Path(path).name, "type": "image"},
                )
            ]
        return []
    except ImportError:
        logger.warning(
            "pytesseract / Pillow not installed — skipping image OCR for %s", path
        )
        return []
    except Exception as e:
        logger.error("Image OCR failed for %s: %s", path, e)
        return []


def _load_video(path: str) -> List[Document]:
    """
    Extract text from video by OCR-ing a keyframe every 30 seconds.
    Requires: opencv-python-headless, pytesseract, Pillow.
    """
    try:
        import cv2  # type: ignore
        import pytesseract  # type: ignore
        from PIL import Image  # type: ignore
        import numpy as np  # type: ignore

        cap = cv2.VideoCapture(path)
        fps = cap.get(cv2.CAP_PROP_FPS) or 25
        frame_interval = max(1, int(fps * 30))  # every ~30 s

        docs: List[Document] = []
        frame_idx = 0

        while cap.isOpened():
            ret, frame = cap.read()
            if not ret:
                break
            if frame_idx % frame_interval == 0:
                pil_img = Image.fromarray(cv2.cvtColor(frame, cv2.COLOR_BGR2RGB))
                text = pytesseract.image_to_string(pil_img).strip()
                if text:
                    ts = frame_idx / fps
                    docs.append(
                        Document(
                            page_content=text,
                            metadata={
                                "source": Path(path).name,
                                "timestamp": f"{ts:.0f}s",
                                "type": "video_frame",
                            },
                        )
                    )
            frame_idx += 1

        cap.release()
        return docs

    except ImportError:
        logger.warning(
            "OpenCV / pytesseract not installed — skipping video OCR for %s", path
        )
        return []
    except Exception as e:
        logger.error("Video processing failed for %s: %s", path, e)
        return []


def _load_txt(path: str) -> List[Document]:
    with open(path, "r", encoding="utf-8", errors="ignore") as fh:
        text = fh.read()
    return [Document(page_content=text, metadata={"source": Path(path).name})]


# ── Dispatch table ─────────────────────────────────────────────────────────────

_LOADERS = {
    ".pdf":  _load_pdf,
    ".docx": _load_docx,
    ".doc":  _load_docx,
    ".pptx": _load_pptx,
    ".ppt":  _load_pptx,
    ".txt":  _load_txt,
    ".md":   _load_txt,
    ".png":  _load_image,
    ".jpg":  _load_image,
    ".jpeg": _load_image,
    ".gif":  _load_image,
    ".bmp":  _load_image,
    ".mp4":  _load_video,
    ".avi":  _load_video,
    ".mov":  _load_video,
    ".mkv":  _load_video,
}

SUPPORTED_EXTENSIONS = set(_LOADERS.keys())


def process_file(file_path: str) -> List[Document]:
    """
    Dispatch to the appropriate loader based on file extension.
    Raises ValueError for unsupported types.
    """
    ext = Path(file_path).suffix.lower()
    loader = _LOADERS.get(ext)
    if loader is None:
        raise ValueError(
            f"Unsupported file type '{ext}'. "
            f"Supported: {', '.join(sorted(SUPPORTED_EXTENSIONS))}"
        )
    docs = loader(file_path)
    logger.info("Loaded %d document(s) from %s", len(docs), file_path)
    return docs
