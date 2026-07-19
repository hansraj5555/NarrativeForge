# NarrativeForge

NarrativeForge turns source material into polished content through a traceable, multi-stage workflow. I built it to experiment with structured content generation while keeping every intermediate step visible and reviewable.

## Features

- Accepts text, web pages, and PDF uploads
- Extracts facts before drafting to reduce unsupported claims
- Plans, writes, evaluates, and conditionally rewrites each piece
- Produces X threads, LinkedIn posts, and YouTube scripts
- Streams live progress from the backend to the browser
- Saves previous runs and their complete execution traces

## Screenshots

### Create a run

![NarrativeForge input screen](assets/screenshots/screenshot-1.png)

### Review generated content

![NarrativeForge output screen](assets/screenshots/screenshot-2.png)

### Inspect the pipeline trace

![NarrativeForge trace view](assets/screenshots/screenshot-3.png)

## Tech stack

- React, Tailwind CSS, and shadcn/ui
- FastAPI and Server-Sent Events
- MongoDB with Motor
- Google Gemini API

## Local setup

### 1. Configure the backend

```bash
cd backend
python -m venv .venv
# Windows: .venv\Scripts\activate
# macOS/Linux: source .venv/bin/activate
pip install -r requirements.txt
```

Copy `.env.example` to `.env`, add your Gemini API key, then start the API:

```bash
uvicorn server:app --reload
```

The API runs at `http://localhost:8000` by default.

### 2. Start the frontend

In a second terminal:

```bash
cd frontend
npm install
npm start
```

Open `http://localhost:3000` in your browser. To use a backend at another address, set `REACT_APP_BACKEND_URL` in `frontend/.env`.

## API routes

| Method | Route | Description |
| --- | --- | --- |
| `POST` | `/api/runs` | Start a run from text or a URL |
| `POST` | `/api/runs/upload` | Start a run from a PDF |
| `GET` | `/api/runs/{id}/stream` | Stream pipeline events |
| `GET` | `/api/runs` | List recent runs |
| `GET` | `/api/runs/{id}` | Retrieve a run and its trace |
| `DELETE` | `/api/runs/{id}` | Delete a saved run |
| `GET` | `/api/formats` | List supported output formats |

## Project structure

```text
backend/            FastAPI application and generation pipeline
frontend/           React interface
assets/screenshots/ README screenshots
```
