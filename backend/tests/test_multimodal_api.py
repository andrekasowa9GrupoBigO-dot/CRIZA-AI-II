import io

from fastapi.testclient import TestClient
from PIL import Image

from app.main import app
from app.services.multimodal import MediaValidationError, safe_filename, validate_media
from app.services.object_storage import MediaStorageError, _local_path
from pypdf import PdfWriter


def png_bytes():
    output = io.BytesIO()
    Image.new("RGB", (12, 8), (20, 160, 150)).save(output, format="PNG")
    return output.getvalue()


def test_media_routes_are_registered_with_expected_contracts():
    paths = app.openapi()["paths"]
    assert "/api/media/assets" in paths
    assert "/api/media/assets/{asset_id}" in paths
    assert "/api/media/assets/{asset_id}/content" in paths
    assert "/api/media/assets/{asset_id}/analyze" in paths
    assert "post" in paths["/api/media/assets"]
    assert "delete" in paths["/api/media/assets/{asset_id}"]


def test_media_endpoints_require_bearer_authentication():
    client = TestClient(app)
    assert client.get("/api/media/assets").status_code == 401
    assert client.post(
        "/api/media/assets",
        files={"file": ("sample.png", png_bytes(), "image/png")},
    ).status_code == 401


def test_png_content_is_detected_from_bytes_not_client_mime():
    metadata = validate_media("histologia.png", png_bytes())
    assert metadata["mime_type"] == "image/png"
    assert metadata["asset_kind"] == "image"
    assert metadata["width"] == 12
    assert metadata["height"] == 8
    assert len(metadata["sha256"]) == 64


def test_image_extension_must_match_real_content():
    try:
        validate_media("histologia.jpg", png_bytes())
    except MediaValidationError as exc:
        assert "extensão" in str(exc)
    else:
        raise AssertionError("A extensão incompatível deveria ser rejeitada.")


def test_unsupported_or_corrupted_images_are_rejected():
    for filename, payload in [("malware.exe", b"MZpayload"), ("broken.png", b"\x89PNG\r\n\x1a\n")]:
        try:
            validate_media(filename, payload)
        except MediaValidationError:
            pass
        else:
            raise AssertionError(f"{filename} deveria ser rejeitado.")


def test_text_documents_require_utf8_and_supported_extension():
    metadata = validate_media("notas.md", "# Cardiologia".encode("utf-8"))
    assert metadata["mime_type"] == "text/markdown"
    assert metadata["asset_kind"] == "document"
    try:
        validate_media("notas.txt", b"\xff\xfe")
    except MediaValidationError as exc:
        assert "UTF-8" in str(exc)
    else:
        raise AssertionError("Texto inválido deveria ser rejeitado.")


def test_filename_is_reduced_to_safe_basename():
    assert safe_filename("../../pasta/relatorio.pdf") == "relatorio.pdf"
    assert safe_filename("..\\privado\\imagem.png") == "imagem.png"



def test_valid_pdf_is_detected_and_page_count_is_bounded():
    output = io.BytesIO()
    writer = PdfWriter()
    writer.add_blank_page(width=200, height=200)
    writer.write(output)
    metadata = validate_media("caso.pdf", output.getvalue())
    assert metadata["mime_type"] == "application/pdf"
    assert metadata["asset_kind"] == "document"
    assert metadata["page_count"] == 1


def test_private_storage_rejects_path_traversal():
    try:
        _local_path("../outside.txt")
    except MediaStorageError as exc:
        assert "inválida" in str(exc)
    else:
        raise AssertionError("Uma chave fora do directório privado deveria ser rejeitada.")
