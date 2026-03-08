# Lab RAG Assistant

A production-grade RAG-LLM system for guided student learning. Instructors upload course materials; students chat with an AI assistant that uses the Socratic method — guiding rather than answering directly.

---

## Architecture

```
┌─────────────────────────────────────────────────────┐
│                 React Frontend (port 5173)           │
│         Bootstrap 5 · React Router · Axios          │
└────────────────────────┬────────────────────────────┘
                         │ REST API
┌────────────────────────▼────────────────────────────┐
│              FastAPI Backend (port 8000)             │
│                                                      │
│  ┌──────────┐  ┌──────────┐  ┌──────────────────┐  │
│  │   Auth   │  │ Courses  │  │    Ingestion     │  │
│  │  (JWT)   │  │  (CRUD)  │  │ (upload→chunks)  │  │
│  └──────────┘  └──────────┘  └────────┬─────────┘  │
│                                        │ Background  │
│  ┌──────────────────────────┐    ┌─────▼──────────┐ │
│  │       Chat Router        │    │  Embedder      │ │
│  │  (RAG pipeline per msg)  │    │  (HuggingFace) │ │
│  └────────┬─────────────────┘    └─────┬──────────┘ │
└───────────┼───────────────────────────┼────────────┘
            │                           │
   ┌────────▼───────┐        ┌──────────▼──────────┐
   │  SGLang Server │        │  Qdrant Vector DB   │
   │  (port 30000)  │        │  (port 6333)        │
   │  LLaMA / Qwen  │        │  course-filtered    │
   └────────────────┘        └─────────────────────┘
            ▲
            │ LangChain ChatOpenAI (OpenAI-compat API)
   ┌────────┴────────────────────────────────────────┐
   │  SQLite DB  (users, courses, enrollments,       │
   │             materials, chat sessions/messages)  │
   └─────────────────────────────────────────────────┘
```

---

## Modules

| Module | Path | Responsibility |
|--------|------|----------------|
| **Ingestion** | `backend/ingestion/` | File parsing, chunking, embedding, Qdrant storage |
| **Retrieval** | `backend/retrieval/` | Similarity search with course-level filtering |
| **Generation** | `backend/generation/` | SGLang client + Socratic prompt builder |
| **Auth** | `backend/auth/` | JWT tokens, bcrypt passwords, role guards |
| **Courses** | `backend/courses/` | Course CRUD, enrollment |
| **Chat** | `backend/chat/` | Message handling, session history, RAG pipeline |

---

## Prerequisites

- Python 3.10+
- Node.js 18+
- Docker (for Qdrant)
- SGLang running (see below)
- Tesseract OCR (optional, for image/video processing)

### Install Tesseract (Ubuntu/Debian)
```bash
sudo apt install tesseract-ocr
```

---

## Setup

### 1. Start Qdrant
```bash
docker-compose up -d
```

### 2. Start SGLang
```bash
# Install SGLang
pip install sglang[all]

# Launch with your model (example: LLaMA 3.1 8B)
python -m sglang.launch_server \
  --model-path meta-llama/Llama-3.1-8B-Instruct \
  --host 0.0.0.0 \
  --port 30000

# Or with a quantized model to save VRAM:
python -m sglang.launch_server \
  --model-path meta-llama/Llama-3.1-8B-Instruct \
  --quantization awq \
  --host 0.0.0.0 \
  --port 30000
```

### 3. Backend
```bash
cd backend

# Create and activate virtual environment
python -m venv venv
source venv/bin/activate   # Windows: venv\Scripts\activate

# Install dependencies
pip install -r ../requirements.txt

# Configure environment
cp ../.env.example .env
# Edit .env — set SGLANG_MODEL to your loaded model

# Start server
uvicorn main:app --host 0.0.0.0 --port 8000 --reload
```

The API docs are available at: http://localhost:8000/api/docs

### 4. Frontend
```bash
cd frontend
npm install
npm run dev
```

App available at: http://localhost:5173

---

## User Flows

### Instructor
1. Register at `/register` with role **Instructor**
2. Login → redirected to **Instructor Dashboard**
3. Create a course → set name, description, and **hint level** (1=Socratic, 2=Balanced, 3=Generous)
4. Go to **Manage** → upload PDF, Word, PowerPoint, images, or video
5. Ingestion runs in the background — status shows Pending → Processing → Ready
6. View enrolled students under the **Students** tab

### Student
1. Register at `/register` with role **Student**  
   _(one registration, enroll in as many courses as you want)_
2. Login → **Student Dashboard**
3. Browse all active courses → click **Enroll**
4. Click **Open Chat** → ask questions
5. The assistant guides with hints, never direct answers
6. Sources from course materials are shown below each response

---

## Configuration

| Variable | Default | Description |
|----------|---------|-------------|
| `SGLANG_BASE_URL` | `http://localhost:30000/v1` | SGLang OpenAI-compatible endpoint |
| `SGLANG_MODEL` | `meta-llama/Llama-3.1-8B-Instruct` | Model name loaded in SGLang |
| `EMBEDDING_MODEL` | `BAAI/bge-large-en-v1.5` | Local HuggingFace embedding model |
| `CHUNK_SIZE` | `512` | Tokens per chunk |
| `CHUNK_OVERLAP` | `64` | Overlap between chunks |
| `TOP_K` | `5` | Retrieved chunks per query |
| `HISTORY_WINDOW` | `6` | Messages kept in LLM context |
| `QDRANT_HOST` | `localhost` | Qdrant server host |

---

## Supported File Types

| Type | Extension | Method |
|------|-----------|--------|
| PDF | `.pdf` | PyMuPDF (page-level extraction) |
| Word | `.docx`, `.doc` | python-docx |
| PowerPoint | `.pptx`, `.ppt` | python-pptx (slide-level) |
| Text | `.txt`, `.md` | Direct read |
| Images | `.png`, `.jpg`, `.jpeg`, `.gif`, `.bmp` | pytesseract OCR |
| Video | `.mp4`, `.avi`, `.mov`, `.mkv` | OpenCV keyframe OCR |

---

## Evaluation Notes

For RnD evaluation, key metrics to track:

```
RAGAS metrics:   faithfulness, answer_relevancy, context_precision, context_recall
Performance:     TTFT, tokens/sec, retrieval latency, end-to-end latency
Pedagogical:     hint appropriateness, Socratic adherence (LLM-as-judge)
```

Experiments to run:
- Chunk size ablation (256 / 512 / 1024)
- Embedding model comparison (bge-large vs bge-base vs nomic-embed-text)
- Top-K retrieval (3 / 5 / 10)
- Model size tradeoff (7B vs 14B vs 70B)
- Hint level effect on pedagogical quality
