import { Store } from '../Store.js';

export const VoiceStates = Object.freeze({
  IDLE: 'IDLE',
  WAKE_DETECTED: 'WAKE_DETECTED',
  LISTENING: 'LISTENING',
  THINKING: 'THINKING',
  SPEAKING: 'SPEAKING',
  PAUSED: 'PAUSED',
  SLEEPING: 'SLEEPING',
  ERROR: 'ERROR',
});

class VoiceStore extends Store {
  constructor() {
    super({
      status: VoiceStates.IDLE,
      error: null,
      audioLevel: 0,
      transcript: '',
      micStatus: 'MUTED',
      wakeWordEnabled: false,
      ttsEnabled: true,
      voiceLocale: 'pt-PT',
      speechRate: 1,
      voiceProfileId: null,
      voiceProfileName: 'Voz do sistema',
      voiceFallbackNotice: '',
    });
  }

  setStatus(status) {
    if (!Object.values(VoiceStates).includes(status)) return;
    this.setState({ status, error: status === VoiceStates.ERROR ? this.getState().error : null });
  }

  setAudioLevel(audioLevel) {
    const normalized = Math.max(0, Math.min(1, Number(audioLevel) || 0));
    this.setState({ audioLevel: normalized });
  }

  setTranscript(transcript) {
    this.setState({ transcript });
  }

  setMicStatus(micStatus) {
    this.setState({ micStatus });
  }

  setWakeWordEnabled(enabled) {
    this.setState({ wakeWordEnabled: Boolean(enabled) });
  }

  setTtsEnabled(enabled) {
    this.setState({ ttsEnabled: Boolean(enabled) });
  }

  setVoiceLocale(locale) {
    const valid = ['pt-PT', 'pt-BR', 'pt-AO', 'pt'].includes(locale) ? locale : 'pt-PT';
    this.setState({ voiceLocale: valid });
  }

  setSpeechRate(rate) {
    const value = Number(rate);
    this.setState({ speechRate: Number.isFinite(value) ? Math.min(1.5, Math.max(0.75, value)) : 1 });
  }

  setVoiceProfile(profile = null) {
    this.setState({
      voiceProfileId: profile?.id || null,
      voiceProfileName: profile?.name || 'Voz do sistema',
      voiceFallbackNotice: '',
    });
  }

  setVoiceFallbackNotice(message) {
    this.setState({ voiceFallbackNotice: message });
  }

  setError(error) {
    const message = error instanceof Error ? error.message : String(error);
    this.setState({ status: VoiceStates.ERROR, error: message });
  }

  reset() {
    this.setState({ status: VoiceStates.IDLE, error: null, transcript: '', audioLevel: 0 });
  }
}

export const voiceStore = new VoiceStore();
