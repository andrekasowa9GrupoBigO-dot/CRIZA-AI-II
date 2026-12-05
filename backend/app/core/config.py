from functools import lru_cache
from pydantic_settings import BaseSettings, SettingsConfigDict


class Settings(BaseSettings):
    app_name: str = "CRIZA AI API"
    environment: str = "development"
    api_v1_prefix: str = "/api"
    cors_origins: str = "https://criza-frontend.vercel.app,https://criza-frontend-git-main-andrekasowa9-4707s-projects.vercel.app,http://localhost:3000,http://127.0.0.1:3000,http://localhost:5173,http://127.0.0.1:5173"
    gemini_api_key: str = ""
    gemini_model: str = "gemini-3.5-flash-lite"
    gemini_tts_model: str = "gemini-2.5-flash-tts"
    voice_tts_provider: str = "elevenlabs"
    elevenlabs_api_key: str = ""
    elevenlabs_voice_id: str = "OkCQEOXgnv10AKiuB1UY"
    elevenlabs_model_id: str = "eleven_multilingual_v2"
    embedding_model: str = "gemini-embedding-001"
    knowledge_ingest_api_key: str = ""
    knowledge_max_file_bytes: int = 15728640
    ai_provider: str = "gemini"
    database_url: str = "postgresql+asyncpg://criza:criza_dev@localhost:5432/criza"
    supabase_url: str = ""
    supabase_anon_key: str = ""
    redis_url: str = "redis://localhost:6379/0"
    object_storage_endpoint: str = ""
    object_storage_bucket: str = "criza-files"
    object_storage_access_key: str = ""
    object_storage_secret_key: str = ""
    object_storage_region: str = "us-east-1"
    media_storage_path: str = "./var/private-media"
    media_max_file_bytes: int = 15728640
    media_max_image_pixels: int = 25000000
    media_max_pdf_pages: int = 50
    log_level: str = "INFO"

    model_config = SettingsConfigDict(
        env_file=".env",
        env_file_encoding="utf-8",
        extra="ignore",
        case_sensitive=False,
    )

    @property
    def cors_origin_list(self) -> list[str]:
        return [origin.strip() for origin in self.cors_origins.split(",") if origin.strip()]


@lru_cache
def get_settings() -> Settings:
    return Settings()


settings = get_settings()
