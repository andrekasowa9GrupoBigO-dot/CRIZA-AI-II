import { askMultiAgentRealtime } from '../multiagentApi.js';
import { synthesizeVoice, transcribeAudio } from '../api/voiceProfileService.js';
import { VoiceStates, voiceStore } from '../../stores/voice/voiceStore.js';
import { getSelectedAgent } from '../../stores/agent/agentSelectionStore.js';
import { resolveSessionId } from '../../stores/session/sessionStore.js';

const ERROR_TTS_PATTERNS = [
  /responseerror/i,
  /não está disponível neste momento/i,
  /nao esta disponivel neste momento/i,
  /erro ao conectar/i,
  /erro de conexão/i,
  /erro de conexao/i,
  /falha ao processar/i,
  /indisponível/i,
  /indisponivel/i,
];

export function canSpeak(text) {
  const clean = String(text || '').trim();
  if (!clean) return false;
  return !ERROR_TTS_PATTERNS.some((pattern) => pattern.test(clean));
}

function pickPortugueseVoice() {
  if (!('speechSynthesis' in window)) return null;
  const voices = window.speechSynthesis.getVoices() || [];
  const preferred = voiceStore.getState().voiceLocale;
  const exactPreferred = voices.find(
    (voice) => String(voice.lang || '').toLowerCase() === String(preferred || '').toLowerCase(),
  );
  if (exactPreferred) return exactPreferred;
  for (const lang of ['pt-PT', 'pt-BR', 'pt-AO']) {
    const exact = voices.find((voice) => String(voice.lang || '').toLowerCase() === lang.toLowerCase());
    if (exact) return exact;
  }
  const portuguese = voices.find((voice) => String(voice.lang || '').toLowerCase().startsWith('pt'));
  return portuguese || voices[0] || null;
}

function pickRecognitionLang() {
  const languages = (navigator.languages || [navigator.language || ''])
    .map((language) => String(language || '').toLowerCase());
  if (languages.some((language) => language.startsWith('pt-pt'))) return 'pt-PT';
  if (languages.some((language) => language.startsWith('pt-br'))) return 'pt-BR';
  if (languages.some((language) => language.startsWith('pt'))) return 'pt-PT';
  return 'pt-PT';
}

class VoiceEngine {
  constructor() {
    this.audioContext = null;
    this.speechAudioContext = null;
    this.analyser = null;
    this.microphone = null;
    this.stream = null;
    this.levelFrame = null;
    this.recognition = null;
    this.isRecognizing = false;
    this.activeListening = false;
    this.pauseTimer = null;
    this.finalTranscript = '';
    this.conversationId = 'criza-assistant';
    this.clonedSource = null;
    this.currentSpokenText = '';
    this.speechQueue = [];
    this.speechSessionId = 0;
    this.isSpeaking = false;
    this.speechPaused = false;
    this.speechPausePromise = null;
    this.micSuspended = false;
    this.resumeListeningAfterSpeech = false;
    this.fallbackRecorder = null;
    this.fallbackChunks = [];
  }

  supported() {
    return Boolean(navigator.mediaDevices?.getUserMedia)
      && Boolean(window.SpeechRecognition || window.webkitSpeechRecognition || window.MediaRecorder);
  }

  createRecognition() {
    const Recognition = window.SpeechRecognition || window.webkitSpeechRecognition;
    if (!Recognition) throw new Error('Reconhecimento de fala não é suportado neste navegador. Use Chrome ou Edge.');

    const recognition = new Recognition();
    recognition.lang = pickRecognitionLang();
    recognition.continuous = true;
    recognition.interimResults = true;
    recognition.maxAlternatives = 1;

    recognition.onstart = () => { this.isRecognizing = true; };

    recognition.onresult = (event) => {
      if (this.isSpeaking || voiceStore.getState().status === VoiceStates.SPEAKING) return;

      let interim = '';
      let finalText = '';
      for (let index = event.resultIndex; index < event.results.length; index += 1) {
        const text = event.results[index][0].transcript;
        if (event.results[index].isFinal) finalText += text;
        else interim += text;
      }

      if (finalText) this.finalTranscript = `${this.finalTranscript} ${finalText}`.trim();
      const combined = `${this.finalTranscript} ${interim}`.trim();
      voiceStore.setTranscript(combined);

      if (this.detectWakeWord(combined) && !this.activeListening) {
        this.finalTranscript = '';
        voiceStore.setStatus(VoiceStates.WAKE_DETECTED);
        this.playWakeTone();
        window.setTimeout(() => {
          this.finalTranscript = '';
          this.activeListening = true;
          voiceStore.setStatus(VoiceStates.LISTENING);
        }, 350);
        return;
      }

      if (this.activeListening) {
        clearTimeout(this.pauseTimer);
        this.pauseTimer = window.setTimeout(() => {
          const question = (this.finalTranscript || combined).trim();
          if (question) this.submitTranscribedMessage(question);
        }, 1200);
      }
    };

    recognition.onerror = (event) => {
      this.isRecognizing = false;
      if (event.error === 'aborted' || event.error === 'no-speech') return;
      const message = event.error === 'not-allowed' || event.error === 'service-not-allowed'
        ? 'Permissão do microfone negada — usa o Chat de Texto ao lado.'
        : 'Microfone indisponível — usa o Chat de Texto ao lado.';
      voiceStore.setMicStatus('PERMISSION DENIED');
      voiceStore.setTranscript(message);
      window.dispatchEvent(new CustomEvent('criza:voice-error', { detail: { message } }));
      voiceStore.setStatus(VoiceStates.IDLE);
    };

    recognition.onend = () => {
      this.isRecognizing = false;
      if (
        !this.isSpeaking &&
        this.stream &&
        voiceStore.getState().status !== VoiceStates.SPEAKING &&
        voiceStore.getState().status !== VoiceStates.PAUSED &&
        (voiceStore.getState().wakeWordEnabled || this.activeListening)
      ) {
        this.safeStartRecognition();
      }
    };

    return recognition;
  }

  beginSpeech() {
    this.speechSessionId += 1;
    clearTimeout(this.pauseTimer);
    this.pauseTimer = null;
    this.resumeListeningAfterSpeech = this.activeListening && Boolean(this.stream);
    this.activeListening = false;
    this.finalTranscript = '';
    voiceStore.setTranscript('');
    this.isSpeaking = true;
    this.speechPaused = false;
    voiceStore.setStatus(VoiceStates.SPEAKING);
    this.safeStopRecognition();
    if (this.stream && !this.micSuspended) {
      this.stream.getAudioTracks().forEach((track) => { track.enabled = false; });
      this.micSuspended = true;
    }
    return this.speechSessionId;
  }

  restoreMicrophone() {
    if (!this.micSuspended) return;
    this.stream?.getAudioTracks().forEach((track) => { track.enabled = true; });
    this.micSuspended = false;
  }

  finishSpeech() {
    this.isSpeaking = false;
    this.speechPaused = false;
    if ([VoiceStates.SPEAKING, VoiceStates.PAUSED].includes(voiceStore.getState().status)) voiceStore.setStatus(VoiceStates.IDLE);
    this.restoreMicrophone();
    if (this.resumeListeningAfterSpeech && this.stream) {
      this.resumeListeningAfterSpeech = false;
      this.activeListening = true;
      voiceStore.setStatus(VoiceStates.LISTENING);
      this.safeStartRecognition();
    }
  }

  safeStartRecognition() {
    if (this.isRecognizing) return;
    if (this.isSpeaking) return;
    if ([VoiceStates.SPEAKING, VoiceStates.PAUSED].includes(voiceStore.getState().status)) return;
    if (!this.recognition || !this.stream) return;
    try {
      this.recognition.start();
    } catch (_) {
      this.isRecognizing = false;
    }
  }

  safeStopRecognition() {
    if (!this.recognition) return;
    if (this.isRecognizing) {
      try { this.recognition.stop(); } catch (_) {}
    }
    this.isRecognizing = false;
  }

  detectWakeWord(text) {
    if (!voiceStore.getState().wakeWordEnabled) return false;
    const normalized = text.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '');
    return /(ola criza|ola, criza|criza)/.test(normalized);
  }

  async startListening() {
    if ([VoiceStates.SPEAKING, VoiceStates.PAUSED].includes(voiceStore.getState().status)) this.interruptAndListen();

    const Recognition = window.SpeechRecognition || window.webkitSpeechRecognition;
    if (!Recognition) {
      if (navigator.mediaDevices?.getUserMedia && window.MediaRecorder) {
        await this.startFallbackRecording();
        return;
      }
      const message = 'Reconhecimento de voz não suportado neste navegador — usa o Chat de Texto ao lado.';
      voiceStore.setMicStatus('MUTED');
      voiceStore.setTranscript(message);
      window.dispatchEvent(new CustomEvent('criza:voice-error', { detail: { message } }));
      voiceStore.setStatus(VoiceStates.IDLE);
      return;
    }

    try {
      if (!this.stream && navigator.mediaDevices?.getUserMedia) {
        this.stream = await navigator.mediaDevices.getUserMedia({
          audio: { echoCancellation: true, noiseSuppression: true, autoGainControl: true },
          video: false,
        });
        this.audioContext = new (window.AudioContext || window.webkitAudioContext)();
        this.analyser = this.audioContext.createAnalyser();
        this.analyser.fftSize = 512;
        this.analyser.smoothingTimeConstant = 0.82;
        this.microphone = this.audioContext.createMediaStreamSource(this.stream);
        this.microphone.connect(this.analyser);
        this.measureAudioLevel();
      }
      voiceStore.setMicStatus('MIC ACTIVE');
    } catch (error) {
      const denied = error?.name === 'NotAllowedError' || error?.name === 'SecurityError';
      voiceStore.setMicStatus(denied ? 'PERMISSION DENIED' : 'MUTED');
      const message = denied
        ? 'Permissão do microfone negada — usa o Chat de Texto ao lado.'
        : 'Microfone indisponível — usa o Chat de Texto ao lado.';
      voiceStore.setTranscript(message);
      window.dispatchEvent(new CustomEvent('criza:voice-error', { detail: { message } }));
    }

    try {
      if (!this.recognition) this.recognition = this.createRecognition();
      this.finalTranscript = '';
      voiceStore.setTranscript('');
      this.activeListening = true;
      voiceStore.setStatus(VoiceStates.LISTENING);
      this.safeStartRecognition();
    } catch (error) {
      const message = 'Microfone indisponível — usa o Chat de Texto ao lado.';
      voiceStore.setTranscript(message);
      window.dispatchEvent(new CustomEvent('criza:voice-error', { detail: { message } }));
      voiceStore.setStatus(VoiceStates.IDLE);
    }
  }

  async startFallbackRecording() {
    try {
      this.stream = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: true, noiseSuppression: true, autoGainControl: true }, video: false });
      const preferredMime = typeof MediaRecorder.isTypeSupported === 'function'
        ? ['audio/webm;codecs=opus', 'audio/webm', 'audio/ogg'].find((type) => MediaRecorder.isTypeSupported(type))
        : '';
      this.fallbackChunks = [];
      this.fallbackRecorder = new MediaRecorder(this.stream, preferredMime ? { mimeType: preferredMime } : undefined);
      this.fallbackRecorder.addEventListener('dataavailable', (event) => { if (event.data?.size) this.fallbackChunks.push(event.data); });
      this.fallbackRecorder.addEventListener('stop', async () => {
        const recording = new Blob(this.fallbackChunks, { type: this.fallbackRecorder?.mimeType || 'audio/webm' });
        this.fallbackRecorder = null;
        this.fallbackChunks = [];
        this.stream?.getTracks().forEach((track) => track.stop());
        this.stream = null;
        if (!recording.size) return;
        voiceStore.setStatus(VoiceStates.THINKING);
        try {
          const result = await transcribeAudio(recording, voiceStore.getState().voiceLocale || 'Português');
          const transcript = String(result.transcript || '').trim();
          if (!transcript) throw new Error('Não foi possível reconhecer fala no áudio.');
          voiceStore.setTranscript(transcript);
          await this.submitTranscribedMessage(transcript);
        } catch (error) {
          const message = error?.message || 'Falha na transcrição do áudio.';
          voiceStore.setTranscript(message);
          window.dispatchEvent(new CustomEvent('criza:voice-error', { detail: { message } }));
          voiceStore.setStatus(VoiceStates.IDLE);
        }
      });
      this.fallbackRecorder.start();
      voiceStore.setMicStatus('MIC ACTIVE');
      voiceStore.setTranscript('A gravar… prima Parar para enviar a transcrição.');
      voiceStore.setStatus(VoiceStates.LISTENING);
    } catch (error) {
      const message = error?.name === 'NotAllowedError' ? 'Permissão do microfone negada.' : 'Não foi possível iniciar a gravação.';
      voiceStore.setMicStatus('PERMISSION DENIED');
      voiceStore.setTranscript(message);
      window.dispatchEvent(new CustomEvent('criza:voice-error', { detail: { message } }));
      voiceStore.setStatus(VoiceStates.IDLE);
    }
  }

  measureAudioLevel() {
    const data = new Uint8Array(this.analyser.frequencyBinCount);
    const update = () => {
      this.analyser.getByteFrequencyData(data);
      let sum = 0;
      for (let index = 0; index < data.length; index += 1) sum += data[index] * data[index];
      const rms = Math.sqrt(sum / data.length) / 255;
      voiceStore.setAudioLevel(Math.min(1, rms * 2.8));
      this.levelFrame = requestAnimationFrame(update);
    };
    update();
  }

  stopListening() {
    clearTimeout(this.pauseTimer);
    this.activeListening = false;
    this.resumeListeningAfterSpeech = false;
    this.safeStopRecognition();
    if (this.fallbackRecorder?.state === 'recording') {
      this.fallbackRecorder.stop();
      voiceStore.setMicStatus('PROCESSING');
      return;
    }
    if (this.stream) {
      this.stream.getTracks().forEach((track) => track.stop());
      this.stream = null;
    }
    if (this.microphone) this.microphone.disconnect();
    this.microphone = null;
    if (this.audioContext) this.audioContext.close().catch(() => {});
    this.audioContext = null;
    if (this.levelFrame) cancelAnimationFrame(this.levelFrame);
    this.levelFrame = null;
    voiceStore.setAudioLevel(0);
    voiceStore.setMicStatus('MUTED');
    voiceStore.setStatus(VoiceStates.IDLE);
  }

  enableWakeWord(enabled) {
    voiceStore.setWakeWordEnabled(enabled);
    if (enabled && !this.stream) {
      this.startListening().then(() => {
        this.activeListening = false;
        voiceStore.setStatus(VoiceStates.IDLE);
      });
    } else if (!enabled) {
      this.stopListening();
    }
  }

  async submitTranscribedMessage(text) {
    clearTimeout(this.pauseTimer);
    this.safeStopRecognition();
    this.activeListening = false;
    this.finalTranscript = '';
    voiceStore.setStatus(VoiceStates.THINKING);
    window.dispatchEvent(new CustomEvent('criza:voice-user-message', { detail: { text } }));

    try {
      const result = await askMultiAgentRealtime({
        query: text,
        sessionId: resolveSessionId(),
        targetAgent: getSelectedAgent(),
        context: {},
        onProgress: (progress) => {
          window.dispatchEvent(new CustomEvent('criza:voice-progress', { detail: progress }));
        },
      });
      window.dispatchEvent(new CustomEvent('criza:voice-result', { detail: { result, query: text } }));
      if (voiceStore.getState().ttsEnabled) await this.speak(result.response || '');
      else voiceStore.setStatus(VoiceStates.IDLE);
    } catch (error) {
      const message = 'Servidor IA offline ou microfone indisponível — usa o Chat de Texto ao lado.';
      voiceStore.setTranscript(message);
      window.dispatchEvent(new CustomEvent('criza:voice-error', { detail: { message } }));
      voiceStore.setStatus(VoiceStates.IDLE);
    }
  }

  async speak(text) {
    const cleanText = text.replace(/[*#>`_~-]/g, ' ').replace(/\s+/g, ' ').trim();
    if (!canSpeak(cleanText)) {
      voiceStore.setVoiceFallbackNotice('Leitura automática ignorada: a resposta contém uma mensagem técnica.');
      voiceStore.setStatus(VoiceStates.IDLE);
      return;
    }
    const session = this.beginSpeech();
    try {
      const buffer = await synthesizeVoice(cleanText);
      if (session !== this.speechSessionId) return;
      await this.playClonedAudioBuffer(buffer, session);
      return;
    } catch (error) {
      if (session !== this.speechSessionId) return;
      voiceStore.setVoiceFallbackNotice(error.code === 'VOICE_PROVIDER_NOT_CONFIGURED'
        ? 'Síntese do fornecedor de voz indisponível. A voz do navegador foi utilizada.'
        : 'Não foi possível sintetizar no servidor. A voz do navegador foi utilizada.');
    }

    if (session !== this.speechSessionId) return;
    this.speakWithBrowser(cleanText, session);
  }

  speakWithBrowser(text, session = this.speechSessionId) {
    if (!('speechSynthesis' in window)) {
      voiceStore.setError('Síntese de voz não suportada neste navegador.');
      return;
    }

    window.speechSynthesis.cancel();
    this.speechQueue = text.replace(/[*#>`_~-]/g, ' ').replace(/\s+/g, ' ').split(/(?<=[.!?])\s+/).filter(Boolean);

    const speakNext = () => {
      if (session !== this.speechSessionId) return;
      if (this.speechQueue.length === 0) {
        this.currentSpokenText = '';
        this.finishSpeech();
        return;
      }
      const sentence = this.speechQueue.shift();
      this.currentSpokenText = sentence;
      const utterance = new SpeechSynthesisUtterance(sentence);
      const voice = pickPortugueseVoice();
      if (voice) {
        utterance.voice = voice;
        utterance.lang = voice.lang || 'pt-PT';
      } else {
        utterance.lang = 'pt-PT';
      }
      utterance.rate = voiceStore.getState().speechRate || 1;
      utterance.pitch = 1;
      utterance.onstart = () => {
        if (session !== this.speechSessionId) return;
        this.isSpeaking = true;
        voiceStore.setStatus(VoiceStates.SPEAKING);
        this.safeStopRecognition();
      };
      utterance.onend = () => {
        if (session !== this.speechSessionId) return;
        if (voiceStore.getState().status !== VoiceStates.SPEAKING) {
          this.finishSpeech();
          return;
        }
        speakNext();
      };
      utterance.onerror = (event) => {
        if (session !== this.speechSessionId) return;
        if (event.error === 'canceled' || event.error === 'interrupted') return;
        voiceStore.setError(`Erro de síntese de voz: ${event.error}`);
        this.finishSpeech();
      };
      window.speechSynthesis.speak(utterance);
      if (this.speechPaused) window.speechSynthesis.pause();
    };

    speakNext();
  }

  async playClonedAudioBuffer(arrayBuffer, session = this.speechSessionId) {
    // A reprodução TTS usa um AudioContext próprio: parar/iniciar o microfone
    // ou actualizar o analisador de entrada não pode interromper a resposta falada.
    const context = this.speechAudioContext || new (window.AudioContext || window.webkitAudioContext)();
    this.speechAudioContext = context;
    if (context.state === 'suspended' && !this.speechPaused) await context.resume();

    const decoded = await context.decodeAudioData(arrayBuffer.slice(0));
    if (session !== this.speechSessionId) return;
    const source = context.createBufferSource();
    this.clonedSource = source;
    source.buffer = decoded;
    source.connect(context.destination);
    source.onended = () => {
      if (this.clonedSource === source) this.clonedSource = null;
      voiceStore.setAudioLevel(0);
      if (session === this.speechSessionId) this.finishSpeech();
    };
    source.start();
    if (this.speechPaused) {
      if (context.state === 'running') await context.suspend();
      voiceStore.setStatus(VoiceStates.PAUSED);
    } else {
      voiceStore.setStatus(VoiceStates.SPEAKING);
    }
  }

  interruptAndListen() {
    this.cancelSpeech();
    voiceStore.setStatus(VoiceStates.LISTENING);
    voiceStore.setTranscript('');
    this.activeListening = true;
    if (this.stream) this.safeStartRecognition();
  }

  cancelSpeech() {
    this.speechSessionId += 1;
    window.speechSynthesis?.cancel();
    this.speechQueue = [];
    this.currentSpokenText = '';
    this.isSpeaking = false;
    this.speechPaused = false;
    this.speechPausePromise = null;
    this.resumeListeningAfterSpeech = false;
    if (this.clonedSource) {
      try { this.clonedSource.stop(); } catch (_) {}
      this.clonedSource = null;
    }
    this.restoreMicrophone();
    voiceStore.setAudioLevel(0);
  }

  pauseSpeaking() {
    if (voiceStore.getState().status !== VoiceStates.SPEAKING) return;
    this.speechPaused = true;
    if (this.clonedSource && this.speechAudioContext) {
      this.speechPausePromise = this.speechAudioContext.suspend().catch(() => {});
    } else {
      window.speechSynthesis?.pause();
    }
    voiceStore.setStatus(VoiceStates.PAUSED);
  }

  resumeSpeaking() {
    if (voiceStore.getState().status !== VoiceStates.PAUSED) return;
    this.speechPaused = false;
    if (this.clonedSource && this.speechAudioContext) {
      Promise.resolve(this.speechPausePromise)
        .then(() => this.speechAudioContext?.resume())
        .catch(() => {});
      this.speechPausePromise = null;
    } else {
      window.speechSynthesis?.resume();
    }
    voiceStore.setStatus(VoiceStates.SPEAKING);
  }

  stopSpeaking() {
    this.cancelSpeech();
    if ([VoiceStates.SPEAKING, VoiceStates.PAUSED].includes(voiceStore.getState().status)) {
      voiceStore.setStatus(VoiceStates.IDLE);
    }
  }

  playWakeTone() {
    try {
      const context = this.audioContext || new (window.AudioContext || window.webkitAudioContext)();
      const oscillator = context.createOscillator();
      const gain = context.createGain();
      oscillator.type = 'sine';
      oscillator.frequency.setValueAtTime(520, context.currentTime);
      gain.gain.setValueAtTime(0.0001, context.currentTime);
      gain.gain.exponentialRampToValueAtTime(0.055, context.currentTime + 0.02);
      gain.gain.exponentialRampToValueAtTime(0.0001, context.currentTime + 0.18);
      oscillator.connect(gain).connect(context.destination);
      oscillator.start();
      oscillator.stop(context.currentTime + 0.19);
    } catch (_) {}
  }
}

export const voiceEngine = new VoiceEngine();
