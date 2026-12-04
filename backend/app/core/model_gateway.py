from google import genai
from google.genai import types

from app.core.config import settings


class ModelUnavailableError(RuntimeError):
    """Raised when no configured language model can answer the request."""


class ModelGateway:
    """Single integration boundary for model providers.

    Application services must call this gateway rather than SDKs directly.
    This keeps provider configuration, timeouts and future provider fallbacks
    out of the agent implementation.
    """

    def __init__(self) -> None:
        self._client = (
            genai.Client(api_key=settings.gemini_api_key)
            if settings.gemini_api_key
            else None
        )

    async def generate(self, *, system_instruction: str, prompt: str) -> str:
        if self._client is None:
            raise ModelUnavailableError(
                "GEMINI_API_KEY não configurada. Defina a chave no ambiente do backend."
            )
        try:
            response = await self._client.aio.models.generate_content(
                model=settings.gemini_model,
                contents=prompt,
                config=types.GenerateContentConfig(
                    system_instruction=system_instruction,
                    temperature=0.2,
                ),
            )
            text = (response.text or "").strip()
            if not text:
                raise ModelUnavailableError("O modelo não devolveu conteúdo.")
            return text
        except ModelUnavailableError:
            raise
        except Exception as exc:
            raise ModelUnavailableError("O serviço de IA está temporariamente indisponível.") from exc


    async def generate_with_image(
        self,
        *,
        prompt: str,
        image_bytes: bytes,
        mime_type: str,
        system_instruction: str,
    ) -> str:
        """Generate a grounded multimodal response using the shared Gemini client."""
        if self._client is None:
            raise ModelUnavailableError(
                "GEMINI_API_KEY não configurada. Defina a chave no ambiente do backend."
            )
        if not image_bytes or mime_type not in {"image/jpeg", "image/png", "image/webp"}:
            raise ModelUnavailableError("Imagem vazia ou tipo MIME não suportado.")
        try:
            image_part = types.Part.from_bytes(data=image_bytes, mime_type=mime_type)
            response = await self._client.aio.models.generate_content(
                model=settings.gemini_model,
                contents=[prompt, image_part],
                config=types.GenerateContentConfig(
                    system_instruction=system_instruction,
                    temperature=0.2,
                ),
            )
            text = (response.text or "").strip()
            if not text:
                raise ModelUnavailableError("O modelo multimodal não devolveu conteúdo.")
            return text
        except ModelUnavailableError:
            raise
        except Exception as exc:
            raise ModelUnavailableError("O serviço multimodal está temporariamente indisponível.") from exc


model_gateway = ModelGateway()
