from pathlib import Path

from fastapi import FastAPI
from fastapi.responses import FileResponse
from fastapi.staticfiles import StaticFiles
from fastapi.middleware.cors import CORSMiddleware
from app.api.agents import router as agents_router, chat_router
from app.api.conversations import router as conversations_router
from app.api.knowledge import router as knowledge_router
from app.api.auth import router as auth_router, profile_router
from app.api.clinical import router as clinical_router
from app.api.voice import router as voice_router
from app.api.media import router as media_router
from app.api.training import router as training_router
from app.api.websocket import router as websocket_router
from app.core.config import settings
from app.schemas import HealthResponse

app = FastAPI(title=settings.app_name, version="0.3.0", description="API do ecossistema multiagente CRIZA AI.")
app.add_middleware(CORSMiddleware, allow_origins=settings.cors_origin_list, allow_credentials=True, allow_methods=["*"], allow_headers=["*"])
app.include_router(agents_router, prefix="/api")
app.include_router(chat_router, prefix="/api")
app.include_router(conversations_router, prefix="/api")
app.include_router(knowledge_router, prefix="/api")
app.include_router(auth_router, prefix="/api")
app.include_router(profile_router, prefix="/api")
app.include_router(clinical_router, prefix="/api")
app.include_router(voice_router, prefix="/api")
app.include_router(media_router, prefix="/api")
app.include_router(training_router, prefix="/api")
app.include_router(websocket_router)


@app.get("/api/health", tags=["System"], include_in_schema=False, response_model=HealthResponse)
@app.get("/health", tags=["System"], response_model=HealthResponse)
async def health():
    return {"status": "ok", "service": "criza-api", "environment": settings.environment}


FRONTEND_DIST = Path(__file__).resolve().parents[2] / "frontend" / "dist"


@app.get("/", include_in_schema=False)
async def root():
    index_file = FRONTEND_DIST / "index.html"
    if index_file.is_file():
        return FileResponse(index_file)
    return {"name": settings.app_name, "docs": "/docs", "health": "/health"}


# Serve the built Vite application only when a production build is present.
# API and WebSocket routes are registered above this catch-all mount.
if (FRONTEND_DIST / "index.html").is_file():
    app.mount("/", StaticFiles(directory=str(FRONTEND_DIST), html=True), name="frontend")
