from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware
from app.api.agents import router as agents_router, chat_router
from app.api.conversations import router as conversations_router
from app.api.knowledge import router as knowledge_router
from app.api.auth import router as auth_router, profile_router
from app.core.config import settings

app = FastAPI(title=settings.app_name, version="0.2.0", description="API do ecossistema multiagente CRIZA AI.")
app.add_middleware(CORSMiddleware, allow_origins=settings.cors_origin_list, allow_credentials=True, allow_methods=["*"], allow_headers=["*"])
app.include_router(agents_router, prefix=settings.api_v1_prefix)
app.include_router(chat_router, prefix=settings.api_v1_prefix)
app.include_router(conversations_router, prefix=settings.api_v1_prefix)
app.include_router(knowledge_router, prefix=settings.api_v1_prefix)
app.include_router(auth_router, prefix=settings.api_v1_prefix)
app.include_router(profile_router, prefix=settings.api_v1_prefix)

@app.get("/api/health", tags=["System"], include_in_schema=False)
@app.get("/health", tags=["System"])
async def health():
    return {"status": "ok", "service": "criza-api", "environment": settings.environment}

@app.get("/", include_in_schema=False)
async def root():
    return {"name": settings.app_name, "docs": "/docs", "health": "/health"}
