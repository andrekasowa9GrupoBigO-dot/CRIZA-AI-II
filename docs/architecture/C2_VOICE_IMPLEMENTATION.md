# C2 — Integração de voz (STT/TTS)

**Estado:** infraestrutura STT/TTS integrada na `main` pelo PR #20; esta evolução adiciona ElevenLabs como fornecedor TTS configurável.  
**Backend:** Python + FastAPI.  
**STT:** Google Gemini.  
**TTS predefinido:** ElevenLabs; Gemini continua disponível por configuração alternativa.  
**Voz seleccionada:** `O Angolano` (`OkCQEOXgnv10AKiuB1UY`), validada por geração e audição. Personalidade vocal: amigável, conversacional, académica e intelectualmente segura.

## Arquitectura

```text
Browser / CRIZA Assistant
  ├─ SpeechRecognition (STT primário, local ao browser)
  ├─ MediaRecorder (fallback de captura)
  ├─ FastAPI /api/voice/transcribe
  │    └─ Gemini multimodal → texto transcrito
  ├─ FastAPI /api/voice/synthesize
  │    ├─ ElevenLabs TTS → áudio MPEG/MP3
  │    └─ Gemini TTS → PCM → WAV (alternativa configurável)
  └─ SpeechSynthesis (fallback TTS do browser)
```

A captura do microfone permanece no browser. Os pedidos ao backend usam Bearer token, excepto o endpoint público de estado. O backend não persiste áudio nem transcrições e não expõe credenciais ao frontend.

## Endpoints

| Método | Endpoint | Autenticação | Resultado |
|---|---|---|---|
| GET | `/api/voice/status` | Público | Estado dos fornecedores sem segredos |
| POST | `/api/voice/transcribe` | Bearer | Multipart de áudio; transcrição Gemini |
| POST | `/api/voice/synthesize` | Bearer | Texto JSON; áudio MP3 ou WAV |
| GET | `/api/voice/profiles` | Bearer | Lista vazia; clonagem desactivada |
| POST | `/api/voice/clone-profile` | Bearer | HTTP 410 |

## Configuração do backend

Definir exclusivamente no ambiente do backend (Vercel ou ambiente local):

```env
VOICE_TTS_PROVIDER=elevenlabs
ELEVENLABS_API_KEY=
ELEVENLABS_VOICE_ID=OkCQEOXgnv10AKiuB1UY
ELEVENLABS_MODEL_ID=eleven_v4
```

Não colocar a chave no frontend, no GitHub, em ficheiros versionados ou em mensagens. O Voice ID acima é a escolha pretendida, não uma confirmação de que a conta tem acesso ou de que a voz soa efectivamente angolana.

Para usar Gemini TTS em vez de ElevenLabs, definir `VOICE_TTS_PROVIDER=gemini` e configurar `GEMINI_API_KEY`. O STT continua a usar Gemini independentemente do fornecedor TTS.

## Comportamento e falhas

- ElevenLabs é o fornecedor TTS predefinido; o modelo `eleven_v4` é utilizado para maior expressividade e controlo de entoação.
- Sem chave ou Voice ID, o endpoint responde HTTP 503; o frontend mantém o fallback de voz nativa do navegador.
- Credenciais recusadas (HTTP 401/403), Voice ID inacessível (HTTP 404), timeout e indisponibilidade são tratados sem expor a chave.
- ElevenLabs devolve áudio MPEG; Gemini devolve WAV PCM mono, 16-bit, 24 kHz.
- O serviço aplica `[thoughtful]` como orientação de base e `[curious]` antes de frases interrogativas, sem alterar o conteúdo verbal.
- As definições de voz do Eleven v4 usam `stability` e `similarity_boost`; parâmetros de modelos anteriores não são enviados.
- Limite de síntese: 5.000 caracteres e 8.000 bytes UTF-8.
- Sem clonagem, amostras vocais ou armazenamento de áudio.
- A voz masculina angolana foi validada por teste real de geração e audição. A entoação final continua dependente da pontuação e da construção das respostas dos agentes.

## Validação

Os testes automatizados cobrem contratos OpenAPI, autenticação, estado sem exposição de segredos, ausência de credenciais, montagem do pedido ElevenLabs, formatos de saída e limites. Os testes usam resposta simulada e não substituem um teste real com credenciais válidas.
