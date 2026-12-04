# C2 — Integração de voz (STT/TTS)

**Estado:** integrada na `main` pelo PR #20 (commit `3668f9b8b7d6266d3927d84324c1edd7698ea3b8`). CI do PR aprovado; a validação real do fornecedor continua dependente da configuração de `GEMINI_API_KEY`.  
**Backend de destino:** Python + FastAPI.  
**Fornecedor:** Google Gemini, através do SDK já utilizado pelo backend.

## Objectivo e limites

C2 disponibiliza reconhecimento de fala (STT) e síntese de fala (TTS) no backend FastAPI, mantendo o motor nativo do navegador como alternativa. A captura de microfone permanece no browser. Os ficheiros de áudio só são enviados ao backend quando o reconhecimento nativo não está disponível ou quando o consumidor invoca explicitamente o endpoint STT.

A clonagem de voz está desactivada. Não são aceites amostras para criar perfis, não são armazenados ficheiros de voz e não há dependência de ElevenLabs/Fish Audio nesta implementação.

## Arquitectura

```text
Browser / CRIZA Assistant
  ├─ MediaDevices + SpeechRecognition (STT primário, local ao browser)
  ├─ MediaRecorder (fallback de captura)
  ├─ FastAPI /api/voice/transcribe
  │    └─ Gemini multimodal → texto transcrito
  ├─ FastAPI /api/voice/synthesize
  │    └─ Gemini TTS → PCM → WAV 24 kHz mono
  └─ SpeechSynthesis (fallback TTS do browser)
```

- O frontend envia Bearer token para endpoints privados.
- O backend deriva a identidade através de `current_user`; não recebe `user_id` do cliente.
- A API não persiste áudio nem transcrições.
- A captura de microfone requer permissão do utilizador e contexto seguro do browser (HTTPS ou localhost).
- STT e TTS são executados sem bloquear o event loop, através de `asyncio.to_thread`.

## Endpoints

| Método | Endpoint | Autenticação | Resultado |
|---|---|---|---|
| GET | `/api/voice/status` | Público | Disponibilidade de Gemini e alternativas do browser, sem expor segredos |
| POST | `/api/voice/transcribe` | Bearer | Multipart `audio` + `language`; devolve `transcript` |
| POST | `/api/voice/synthesize` | Bearer | JSON `text`, `language`, `voice`; devolve WAV |
| GET | `/api/voice/profiles` | Bearer | Lista vazia e indicação de clonagem desactivada |
| POST | `/api/voice/clone-profile` | Bearer | HTTP 410 — funcionalidade deliberadamente desactivada |

### Limites e formatos

- STT: máximo 20 MB por pedido.
- Tipos aceites: WebM, WAV, MPEG/MP3, MP4/M4A, OGG, FLAC e AAC.
- TTS: máximo 5.000 caracteres por pedido.
- Saída TTS: WAV PCM, mono, 16-bit, 24 kHz.
- Voz padrão configurada: `Kore`; o modelo é configurável por `GEMINI_TTS_MODEL`.
- Sem `GEMINI_API_KEY`, os endpoints STT/TTS devolvem 503 e o frontend mantém a alternativa nativa.

## Configuração

No ambiente do backend:

```env
GEMINI_API_KEY=...
GEMINI_MODEL=gemini-2.5-flash
GEMINI_TTS_MODEL=gemini-2.5-flash-tts
```

Não colocar chaves no frontend nem no repositório. O endpoint de estado informa apenas se a chave está configurada.

## Segurança e privacidade

- Todos os endpoints que processam ou listam recursos privados exigem autenticação.
- Upload validado por MIME declarado e tamanho máximo; o conteúdo não é persistido.
- Não há recolha de amostras para clonagem, perfis vocais, IDs externos ou armazenamento permanente de áudio.
- Não registar conteúdo de áudio, transcrições, tokens ou credenciais.
- A transcrição é educativa e não deve ser tratada como registo clínico ou diagnóstico.

## Validação

Os testes automatizados cobrem:
- presença dos contratos no OpenAPI;
- autenticação obrigatória nos endpoints privados;
- ausência de exposição de segredos no estado;
- limites e tipos MIME;
- encapsulamento WAV e parâmetros de áudio.

A validação real de STT/TTS com Gemini depende de `GEMINI_API_KEY` configurada no ambiente de execução. CI não deve alegar que o fornecedor externo foi exercitado quando não existe credencial disponível.
