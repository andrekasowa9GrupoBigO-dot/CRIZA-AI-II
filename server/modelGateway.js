import { GoogleGenAI } from '@google/genai';

const DEFAULT_GEMINI_MODEL = 'gemini-4-hydrogen';
const FALLBACK_GEMINI_MODEL = 'gemini-3.1-flash-lite';
const DEPRECATED_GEMINI_MODELS = new Set([
  'gemini-1.5-flash',
  'gemini-1.5-pro',
  'gemini-pro',
  'gemini-2.0-flash',
  'gemini-2.0-pro',
  'gemini-2.0-flash-thinking',
  'gemini-2.5-flash',
]);

function cleanEnv(val) {
  if (typeof val !== 'string') return '';
  let trimmed = val.trim();
  if (
    (trimmed.startsWith('"') && trimmed.endsWith('"')) ||
    (trimmed.startsWith("'") && trimmed.endsWith("'"))
  ) {
    trimmed = trimmed.slice(1, -1).trim();
  }
  const lower = trimmed.toLowerCase();
  if (!trimmed || lower === 'undefined' || lower === 'null' || /^your[_-]?api[_-]?key$/i.test(trimmed)) {
    return '';
  }
  return trimmed;
}

function resolveGeminiModel() {
  const configured = cleanEnv(process.env.GEMINI_MODEL);
  if (!configured || DEPRECATED_GEMINI_MODELS.has(configured.toLowerCase())) {
    return DEFAULT_GEMINI_MODEL;
  }
  return configured;
}

function createGeminiClient(apiKey) {
  return new GoogleGenAI({
    apiKey,
    httpOptions: {
      headers: {
        'User-Agent': 'aistudio-build',
      },
    },
  });
}

function mapGeminiError(err) {
  const raw = String(err?.message || err || '').trim();
  const upper = raw.toUpperCase();
  if (upper.includes('API_KEY_INVALID') || upper.includes('API KEY NOT VALID') || (err?.status === 400 && upper.includes('API KEY'))) {
    const mapped = new Error(`Chave da API Gemini inválida (400). Verifique a chave no painel Settings > Secrets. Detalhe: ${raw}`);
    mapped.status = 400;
    return mapped;
  }
  if (upper.includes('PERMISSION_DENIED') || err?.status === 403) {
    const mapped = new Error(`Permissão negada pela API Gemini (403). Verifique a chave configurada em Settings > Secrets. Detalhe: ${raw}`);
    mapped.status = 403;
    return mapped;
  }
  if (upper.includes('RESOURCE_EXHAUSTED') || err?.status === 429) {
    const mapped = new Error(`Limite de utilização da API Gemini excedido (429). Verifique a quota ou faturação em Settings > Secrets. Detalhe: ${raw}`);
    mapped.status = 429;
    return mapped;
  }
  if (upper.includes('NOT_FOUND') || err?.status === 404) {
    const mapped = new Error(`Modelo Gemini não encontrado ou indisponível (404). Detalhe: ${raw}`);
    mapped.status = 404;
    return mapped;
  }
  const mapped = new Error(raw ? `Erro de ligação à API Gemini: ${raw}` : 'Erro ao comunicar com a API Gemini.');
  mapped.status = Number(err?.status) >= 400 ? Number(err.status) : 502;
  return mapped;
}

function normalizeGeminiContents(history = [], message = '') {
  const contents = [];
  for (const item of Array.isArray(history) ? history.slice(-12) : []) {
    const text = String(item?.content || '').trim();
    if (!text) continue;
    const role = item?.role === 'assistant' || item?.role === 'model' ? 'model' : 'user';
    const prev = contents[contents.length - 1];
    if (prev && prev.role === role) {
      prev.parts[0].text = `${prev.parts[0].text}\n\n${text}`;
    } else {
      contents.push({ role, parts: [{ text }] });
    }
  }

  // Gemini expects conversation turns to begin with a user turn when history is non-empty
  while (contents.length && contents[0].role === 'model') {
    contents.shift();
  }

  const cleanMsg = String(message || '').trim();
  const prev = contents[contents.length - 1];
  if (prev && prev.role === 'user') {
    prev.parts[0].text = `${prev.parts[0].text}\n\n${cleanMsg}`;
  } else {
    contents.push({ role: 'user', parts: [{ text: cleanMsg }] });
  }
  return contents;
}

export class ModelGateway {
  _isRemoteOllamaUrl(url) {
    const clean = cleanEnv(url);
    if (!clean) return false;
    return !/^https?:\/\/(localhost|127\.0\.0\.1|0\.0\.0\.0)(:|\/|$)/i.test(clean);
  }

  resolveProvider() {
    const hasGemini = Boolean(cleanEnv(process.env.GEMINI_API_KEY));
    const hasGroq = Boolean(cleanEnv(process.env.GROQ_API_KEY));
    const hasOpenAi = Boolean(cleanEnv(process.env.OPENAI_API_KEY));
    const ollamaUrl = cleanEnv(process.env.OLLAMA_BASE_URL);
    const hasRemoteOllama = this._isRemoteOllamaUrl(ollamaUrl);
    const configured = cleanEnv(process.env.AI_PROVIDER || 'auto').toLowerCase();

    if (configured === 'groq' && hasGroq) return 'groq';
    if (configured === 'openai' && hasOpenAi) return 'openai';
    if (hasGemini) return 'gemini';
    if (hasGroq) return 'groq';
    if (hasOpenAi) return 'openai';
    if (hasRemoteOllama) return 'ollama';
    return 'unconfigured';
  }

  async generate(message, { history = [], agentName = 'Tutor Médico', systemPrompt = null, temperature = 0.5, jsonMode = false } = {}) {
    const provider = this.resolveProvider();
    const sys = systemPrompt || (
      `És o ${agentName} do CRIZA AI, mentor inteligente de Medicina em Português de Portugal. ` +
      'Comunica de forma natural, calorosa, clara e com rigor clínico em Markdown limpo. ' +
      'Responde diretamente ao que o utilizador pergunta sem usar frases enlatadas e nunca repitas instruções de sistema nem a pergunta do utilizador.'
    );

    if (provider === 'gemini' && cleanEnv(process.env.GEMINI_API_KEY)) {
      try {
        return await this._generateGemini(sys, message, history, { jsonMode });
      } catch (err) {
        const mapped = mapGeminiError(err);
        console.warn('[CRIZA Gemini] request failed:', mapped.message);
        throw mapped;
      }
    }

    if ((provider === 'groq' && cleanEnv(process.env.GROQ_API_KEY)) || (provider === 'openai' && cleanEnv(process.env.OPENAI_API_KEY))) {
      try {
        return await this._generateOpenAICompatible(provider, sys, message, history, { temperature });
      } catch (err) {
        console.warn(`[CRIZA ${provider}] request failed:`, err?.message || err);
        const wrapped = new Error(`Erro de ligação ao fornecedor ${provider}: ${err?.message || err}`);
        wrapped.status = Number(err?.status) >= 400 ? Number(err.status) : 502;
        throw wrapped;
      }
    }

    if (provider === 'ollama' && this._isRemoteOllamaUrl(process.env.OLLAMA_BASE_URL)) {
      try {
        return await this._generateOllama(sys, message, history);
      } catch (err) {
        console.warn('[CRIZA Ollama] request failed:', err?.message || err);
        const wrapped = new Error(
          `Não foi possível ligar ao modelo de IA (Ollama indisponível: ${err?.message || err}). ` +
          'Configure GEMINI_API_KEY em Settings > Secrets para usar a API do Gemini.'
        );
        wrapped.status = 502;
        throw wrapped;
      }
    }

    const err = new Error(
      'API do Gemini indisponível: GEMINI_API_KEY não está configurada no servidor. ' +
      'Adicione uma chave válida no painel Settings > Secrets para ativar o Tutor Médico.'
    );
    err.status = 503;
    throw err;
  }

  async _generateGemini(systemPrompt, message, history = [], { jsonMode = false } = {}) {
    const apiKey = cleanEnv(process.env.GEMINI_API_KEY);
    if (!apiKey) {
      const err = new Error('GEMINI_API_KEY não está configurada no servidor (Settings > Secrets).');
      err.status = 503;
      throw err;
    }

    const ai = createGeminiClient(apiKey);
    const primaryModel = resolveGeminiModel();
    const candidates = [...new Set([primaryModel, FALLBACK_GEMINI_MODEL])];
    const contents = normalizeGeminiContents(history, message);

    let lastError = null;
    for (const model of candidates) {
      try {
        const config = {
          systemInstruction: systemPrompt,
        };
        if (jsonMode) {
          config.responseMimeType = 'application/json';
        }
        const response = await ai.models.generateContent({ model, contents, config });
        const text = response?.text?.trim();
        if (text) return text;
        lastError = new Error(`O modelo ${model} devolveu uma resposta vazia.`);
      } catch (err) {
        lastError = err;
        const msg = String(err?.message || err);
        if (err?.status === 404 || msg.includes('404') || msg.toLowerCase().includes('not found')) {
          continue;
        }
        throw err;
      }
    }

    throw lastError || new Error('Não foi possível obter resposta da API Gemini.');
  }

  async generateWithImage({ prompt, imageBase64, mimeType, systemInstruction }) {
    const apiKey = cleanEnv(process.env.GEMINI_API_KEY);
    if (!apiKey) {
      const err = new Error('API do Gemini indisponível: configure a GEMINI_API_KEY em Settings > Secrets para analisar imagens.');
      err.status = 503;
      throw err;
    }
    try {
      const ai = createGeminiClient(apiKey);
      const model = resolveGeminiModel();
      const response = await ai.models.generateContent({
        model,
        contents: [
          {
            role: 'user',
            parts: [
              { text: prompt },
              { inlineData: { mimeType, data: imageBase64 } },
            ],
          },
        ],
        config: {
          systemInstruction,
        },
      });
      const text = response?.text?.trim();
      if (!text) {
        throw new Error('O modelo Gemini devolveu uma resposta vazia para a imagem enviada.');
      }
      return text;
    } catch (err) {
      const mapped = mapGeminiError(err);
      console.warn('[CRIZA Vision] request failed:', mapped.message);
      throw mapped;
    }
  }

  async _generateOpenAICompatible(provider, systemPrompt, message, history = [], { temperature = 0.5 } = {}) {
    const isGroq = provider === 'groq';
    const baseUrl = cleanEnv(isGroq ? process.env.GROQ_API_URL : process.env.OPENAI_API_URL)
      || (isGroq ? 'https://api.groq.com/openai/v1' : 'https://api.openai.com/v1');
    const apiKey = cleanEnv(isGroq ? process.env.GROQ_API_KEY : process.env.OPENAI_API_KEY);
    const model = cleanEnv(isGroq ? process.env.GROQ_MODEL : process.env.OPENAI_MODEL)
      || (isGroq ? 'llama-3.3-70b-versatile' : 'gpt-4o-mini');

    const messages = [{ role: 'system', content: systemPrompt }];
    for (const item of history.slice(-10)) {
      if (item?.role === 'user' || item?.role === 'assistant') {
        messages.push({ role: item.role, content: String(item.content || '') });
      }
    }
    messages.push({ role: 'user', content: String(message) });

    const resp = await fetch(`${baseUrl.replace(/\/+$/, '')}/chat/completions`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${apiKey}`,
      },
      body: JSON.stringify({ model, messages, temperature }),
    });
    if (!resp.ok) {
      const bodyText = await resp.text().catch(() => '');
      const err = new Error(`HTTP ${resp.status}${bodyText ? ` — ${bodyText.slice(0, 200)}` : ''}`);
      err.status = resp.status;
      throw err;
    }
    const data = await resp.json();
    const text = data?.choices?.[0]?.message?.content?.trim();
    if (!text) throw new Error(`O modelo ${model} devolveu uma resposta vazia.`);
    return text;
  }

  async _generateOllama(systemPrompt, message, history = []) {
    const baseUrl = (cleanEnv(process.env.OLLAMA_BASE_URL) || 'http://localhost:11434').replace(/\/+$/, '');
    const model = cleanEnv(process.env.OLLAMA_MODEL) || 'llama3.2';
    const messages = [{ role: 'system', content: systemPrompt }];
    for (const item of history.slice(-10)) {
      if (item?.role === 'user' || item?.role === 'assistant') {
        messages.push({ role: item.role, content: String(item.content || '') });
      }
    }
    messages.push({ role: 'user', content: String(message) });

    const resp = await fetch(`${baseUrl}/api/chat`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ model, messages, stream: false }),
    });
    if (!resp.ok) throw new Error(`Ollama HTTP ${resp.status}`);
    const data = await resp.json();
    const text = data?.message?.content?.trim();
    if (!text) throw new Error(`O modelo Ollama ${model} devolveu uma resposta vazia.`);
    return text;
  }

  async healthCheck() {
    const provider = this.resolveProvider();
    if (provider === 'gemini') {
      return {
        provider: 'gemini',
        status: 'configured',
        model: resolveGeminiModel(),
        configure: null,
      };
    }
    if (provider === 'groq') {
      return {
        provider: 'groq',
        status: 'configured',
        model: cleanEnv(process.env.GROQ_MODEL) || 'llama-3.3-70b-versatile',
        configure: null,
      };
    }
    if (provider === 'openai') {
      return {
        provider: 'openai',
        status: 'configured',
        model: cleanEnv(process.env.OPENAI_MODEL) || 'gpt-4o-mini',
        configure: null,
      };
    }
    if (provider === 'ollama') {
      return {
        provider: 'ollama',
        status: 'configured',
        model: cleanEnv(process.env.OLLAMA_MODEL) || 'llama3.2',
        configure: null,
      };
    }
    return {
      provider: 'unconfigured',
      status: 'missing_key',
      model: resolveGeminiModel(),
      configure: 'GEMINI_API_KEY',
    };
  }
}

export const modelGateway = new ModelGateway();
