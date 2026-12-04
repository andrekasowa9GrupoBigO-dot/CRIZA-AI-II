"""Provider-neutral multimodal analysis service using the shared ModelGateway."""
from io import BytesIO

from pypdf import PdfReader

from app.core.model_gateway import ModelUnavailableError, model_gateway


EDUCATIONAL_DISCLAIMER = (
    "Análise exclusivamente educativa. Não constitui diagnóstico, laudo radiológico, "
    "interpretação clínica definitiva ou recomendação terapêutica para um paciente real."
)


async def analyse_asset(*, content: bytes, mime_type: str, filename: str, prompt: str = "") -> dict:
    user_prompt = (prompt or "Analisa este material para fins de estudo em Medicina.").strip()
    if mime_type.startswith("image/"):
        response = await model_gateway.generate_with_image(
            prompt=(
                "Analisa visualmente o material fornecido para aprendizagem médica. "
                "Descreve apenas estruturas e características observáveis; separa observação de hipótese; "
                "assinala limitações de qualidade e contexto. Não emitas diagnóstico, laudo ou prescrição.\n\n"
                f"Pedido do estudante: {user_prompt}"
            ),
            image_bytes=content,
            mime_type=mime_type,
            system_instruction=(
                "És o módulo multimodal educativo do CRIZA AI. Responde em Português, com rigor científico. "
                "A imagem pode ser um diagrama anatómico, esquema fisiológico, lâmina histológica ou imagem médica. "
                "Não afirmes que identificaste achados clínicos definitivos e não substituas um profissional de saúde."
            ),
        )
    elif mime_type == "application/pdf":
        reader = PdfReader(BytesIO(content), strict=False)
        extracted = "\n\n".join((page.extract_text() or "") for page in reader.pages)
        if not extracted.strip():
            raise ValueError("O PDF não contém texto extraível. OCR de documentos digitalizados não está activo.")
        if len(extracted) > 60000:
            extracted = extracted[:60000] + "\n[Conteúdo truncado para respeitar o limite de análise.]"
        response = await model_gateway.generate(
            system_instruction=(
                "És o módulo multimodal educativo do CRIZA AI. Analisa documentos para estudantes de Medicina. "
                "Não inventes conteúdo ausente nem transformes material educativo em aconselhamento clínico."
            ),
            prompt=f"Documento: {filename}\nPedido: {user_prompt}\n\nConteúdo extraído:\n{extracted}",
        )
    else:
        text = content.decode("utf-8-sig")
        if len(text) > 60000:
            text = text[:60000] + "\n[Conteúdo truncado para respeitar o limite de análise.]"
        response = await model_gateway.generate(
            system_instruction=(
                "És o módulo multimodal educativo do CRIZA AI. Analisa o texto fornecido para estudantes de Medicina. "
                "Distingue afirmações do documento de explicações complementares."
            ),
            prompt=f"Documento: {filename}\nPedido: {user_prompt}\n\nConteúdo:\n{text}",
        )
    return {
        "response": response,
        "disclaimer": EDUCATIONAL_DISCLAIMER,
        "mime_type": mime_type,
    }
