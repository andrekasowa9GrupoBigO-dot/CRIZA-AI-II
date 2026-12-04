import './settings.css';
import { API_BASE_URL } from '../../config/env.js';
import { cloneVoiceProfile, getVoiceProfiles, deleteVoiceProfile } from '../../services/api/voiceProfileService.js';
import { getHealth } from '../../services/api/agentService.js';
import { voiceStore } from '../../stores/voice/voiceStore.js';

const ICONS = {
  ollama: '<rect x="6" y="6" width="12" height="12" rx="2"/><path d="M9 3v3M15 3v3M9 18v3M15 18v3M3 9h3M3 15h3M18 9h3M18 15h3"/>',
  api: '<circle cx="12" cy="12" r="9"/><path d="M3 12h18M12 3c2.5 2.7 2.5 15.3 0 18M12 3c-2.5 2.7-2.5 15.3 0 18"/>',
  voice: '<path d="M12 3a3 3 0 0 0-3 3v6a3 3 0 0 0 6 0V6a3 3 0 0 0-3-3z"/><path d="M5 11a7 7 0 0 0 14 0"/><path d="M12 18v3"/>',
};

function icon(name) {
  return `<svg viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round">${ICONS[name]}</svg>`;
}

function escapeHtml(value) {
  return String(value ?? '')
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;')
    .replaceAll("'", '&#39;');
}

function encodeWav(audioBuffer) {
  const channels = 1;
  const sampleRate = audioBuffer.sampleRate;
  const source = audioBuffer.getChannelData(0);
  const bytesPerSample = 2;
  const blockAlign = channels * bytesPerSample;
  const buffer = new ArrayBuffer(44 + source.length * blockAlign);
  const view = new DataView(buffer);

  const writeString = (offset, value) => {
    for (let index = 0; index < value.length; index += 1) view.setUint8(offset + index, value.charCodeAt(index));
  };

  writeString(0, 'RIFF');
  view.setUint32(4, 36 + source.length * blockAlign, true);
  writeString(8, 'WAVE');
  writeString(12, 'fmt ');
  view.setUint32(16, 16, true);
  view.setUint16(20, 1, true);
  view.setUint16(22, channels, true);
  view.setUint32(24, sampleRate, true);
  view.setUint32(28, sampleRate * blockAlign, true);
  view.setUint16(32, blockAlign, true);
  view.setUint16(34, 16, true);
  writeString(36, 'data');
  view.setUint32(40, source.length * blockAlign, true);

  let offset = 44;
  for (let index = 0; index < source.length; index += 1) {
    const sample = Math.max(-1, Math.min(1, source[index]));
    view.setInt16(offset, sample < 0 ? sample * 0x8000 : sample * 0x7fff, true);
    offset += 2;
  }

  return new Blob([view], { type: 'audio/wav' });
}

async function convertWebmToWav(blob) {
  const context = new (window.AudioContext || window.webkitAudioContext)();
  const decoded = await context.decodeAudioData(await blob.arrayBuffer());
  const wav = encodeWav(decoded);
  await context.close().catch(() => {});
  return new File([wav], 'criza-voice-sample.wav', { type: 'audio/wav' });
}

export default function renderSettings(rootElement) {
  rootElement.innerHTML = `
    <section class="page criza-settings">
      <header class="criza-settings__hero">
        <svg class="criza-settings__ecg" viewBox="0 0 420 44" preserveAspectRatio="none" aria-hidden="true"><path d="M0 24h48l8-2 6-12 8 24 7-17 6 7h52l8-2 6-10 8 22 7-11 6 5h72l8-2 6-13 8 25 7-17 6 7h50" fill="none" stroke="#14b8a6" stroke-width="1.8" stroke-linejoin="round"/></svg>
        <div class="criza-settings__hero-copy">
          <p class="criza-settings__hero-pill">● Ambiente Web • Configurações Técnicas</p>
          <h1>Definições da Plataforma</h1>
          <p class="criza-settings__lead">Configure motores de IA, conectividade em nuvem, áudio e privacidade do ambiente Web.</p>
        </div>
        <div class="criza-settings__visual">
          <div class="criza-brand-lockup"><img class="criza-brand-lockup__img" src="/criza-logo.png" alt="Logótipo CRIZA AI" /><span class="criza-brand-lockup__name">CRIZA <span>AI</span></span></div>
          <p>ESTUDE <span>•</span> APRENDA <span>•</span> EVOLUA COM CRIZA</p>
        </div>
      </header>

      <div class="criza-settings__grid">
        <article class="criza-settings__card criza-settings__card--voice" id="voice-cloning-panel">
          <header class="criza-settings__card-head">
            <div>
              <p class="criza-settings__eyebrow">AUDIO PROFILE</p>
              <h2>Voz do Assistente</h2>
              <p>Síntese Gemini e reconhecimento no navegador, com alternativa por servidor</p>
            </div>
            <span class="criza-settings__tag">GEMINI STT / TTS</span>
          </header>

          <form class="voice-profile-form">
            <div class="criza-settings__fields">
              <label class="criza-settings__field">
                <span>Nome do Perfil Vocal</span>
                <input name="voiceName" required maxlength="80" placeholder="Voz Tutor Médico Angola" />
              </label>
              <label class="criza-settings__field">
                <span>Voice ID Manual (Opcional)</span>
                <input name="manualVoiceId" maxlength="120" placeholder="Cole aqui o Voice ID da sua conta" />
                <small>ElevenLabs / Fish Audio — dispensa gravação.</small>
              </label>
            </div>

            <div class="criza-settings__record">
              <div class="record-controls">
                <button type="button" class="button button-accent" data-record-sample>Gravar Amostra (20s)</button>
                <button type="button" class="button" data-stop-recording disabled>Parar Gravação</button>
                <strong data-record-counter>00:00 / 00:20</strong>
              </div>
              <audio data-record-preview controls hidden></audio>
            </div>

            <div class="voice-dropzone" data-voice-dropzone role="button" tabindex="0" aria-label="Selecionar amostra de áudio">
              <input name="voiceFile" type="file" accept=".wav,.mp3,.webm,.ogg,audio/wav,audio/mpeg,audio/webm,audio/ogg" hidden data-voice-file />
              <span class="voice-dropzone__icon"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 16V4m0 0L8 8m4-4 4 4"/><path d="M4 15v3a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2v-3"/></svg></span>
              <strong>Clique ou arraste a amostra de voz aqui</strong>
              <small>.wav, .mp3, .webm ou .ogg</small>
            </div>
            <p class="voice-file-preview" data-voice-file-preview hidden><span data-voice-file-name></span><button type="button" data-clear-voice-file aria-label="Remover ficheiro">×</button></p>

            <label class="consent-check">
              <input name="consent" type="checkbox" required />
              <span>Confirmo que tenho autorização explícita desta pessoa para utilizar a sua voz.</span>
            </label>

            <button class="button button-accent criza-settings__submit" type="submit">Guardar e Clonar Voz</button>
            <p class="voice-form-result" data-voice-result aria-live="polite"></p>
          </form>

          <div class="profile-list-section">
            <div class="criza-settings__section-head">
              <h3>Perfis Disponíveis</h3>
              <span data-profile-count>—</span>
            </div>
            <div class="profile-list" data-profile-list></div>
          </div>
        </article>

        <article class="criza-settings__card st-card" id="engines-panel">
          <header class="criza-settings__card-head">
            <div><p class="criza-settings__eyebrow">Infraestrutura</p><h2>Motores de IA &amp; Conectividade Web</h2></div>
            <span class="criza-settings__status" data-settings-status><span class="criza-settings__status-dot"></span><span data-settings-status-label>A verificar…</span></span>
          </header>
          <div class="st-info">
            <div><span>Backend API</span><strong data-api-url>${escapeHtml(API_BASE_URL)}</strong></div>
            <div><span>Provedor activo</span><strong data-system-provider>—</strong></div>
            <div><span>Modelo</span><strong data-system-model>—</strong></div>
            <div><span>Base de Dados</span><strong data-system-db>A consultar</strong></div>
            <div><span>Versão</span><strong data-system-version>—</strong></div>
          </div>
          <div class="integration-list">
            <div class="integration-row"><span class="integration-row__icon">${icon('ollama')}</span><div><strong>Motor local</strong><small>Modelo e embeddings no dispositivo</small></div><span class="integration-row__status" data-integration-ollama>A VERIFICAR</span></div>
            <div class="integration-row"><span class="integration-row__icon">${icon('api')}</span><div><strong>Nuvem rápida</strong><small>Provedor remoto configurado</small></div><span class="integration-row__status is-online">DISPONÍVEL</span></div>
            <div class="integration-row"><span class="integration-row__icon">${icon('voice')}</span><div><strong>Voz</strong><small>Gemini TTS e reconhecimento de fala</small></div><span class="integration-row__status">CONFIGURÁVEL</span></div>
          </div>
          <p class="criza-settings__hint" data-system-hint>A contactar o backend CRIZA…</p>
          <button type="button" class="button button-accent" data-test-connection>Testar Conexão</button>
        </article>

        <article class="criza-settings__card st-card" id="privacy-panel">
          <header class="criza-settings__card-head"><div><p class="criza-settings__eyebrow">Privacidade</p><h2>Dados &amp; Privacidade</h2></div></header>
          <p class="criza-settings__hint">Os dados de estudo ficam neste navegador. Exporte um backup antes de limpar o cache local.</p>
          <div class="st-privacy-actions">
            <button type="button" class="button button-accent" data-export-backup>Exportar backup JSON</button>
            <button type="button" class="button st-danger" data-clear-cache>Limpar cache local</button>
          </div>
          <p class="criza-settings__hint" data-privacy-message></p>
        </article>
      </div>
    </section>`;

  const form = rootElement.querySelector('.voice-profile-form');
  const result = rootElement.querySelector('[data-voice-result]');
  const list = rootElement.querySelector('[data-profile-list]');
  const profileCount = rootElement.querySelector('[data-profile-count]');
  const recordButton = rootElement.querySelector('[data-record-sample]');
  const stopButton = rootElement.querySelector('[data-stop-recording]');
  const counter = rootElement.querySelector('[data-record-counter]');
  const preview = rootElement.querySelector('[data-record-preview]');
  const voiceDropzone = rootElement.querySelector('[data-voice-dropzone]');
  const voiceFileInput = rootElement.querySelector('[data-voice-file]');
  const voiceFilePreview = rootElement.querySelector('[data-voice-file-preview]');
  const voiceFileName = rootElement.querySelector('[data-voice-file-name]');
  const privacyMessage = rootElement.querySelector('[data-privacy-message]');

  // C2 enables standard STT/TTS only. Voice cloning remains disabled until
  // verifiable consent, ownership, retention and deletion controls are designed.
  if (form) {
    form.hidden = true;
    const notice = document.createElement('p');
    notice.className = 'criza-settings__hint';
    notice.textContent = 'A clonagem de voz está desactivada. O CRIZA utiliza a voz padrão Gemini quando configurada e recorre à síntese do navegador como alternativa. Nenhuma amostra vocal é armazenada.';
    form.before(notice);
    form.querySelectorAll('input, button').forEach((control) => { control.disabled = true; });
  }

  function setVoiceFilePreview(file) {
    if (!file) {
      voiceFilePreview.hidden = true;
      voiceFileName.textContent = '';
      voiceFileInput.value = '';
      return;
    }
    voiceFilePreview.hidden = false;
    voiceFileName.textContent = `${file.name} • ${(file.size / (1024 * 1024)).toFixed(2)} MB`;
  }

  function pickVoiceFile(file) {
    if (!file) return;
    const transfer = new DataTransfer();
    transfer.items.add(file);
    voiceFileInput.files = transfer.files;
    setVoiceFilePreview(file);
  }

  let recordedBlob = null;
  let recorder = null;
  let mediaStream = null;
  let seconds = 0;
  let timer = null;

  function formatSeconds(value) {
    return `00:${String(value).padStart(2, '0')}`;
  }

  function stopRecording() {
    if (recorder?.state === 'recording') recorder.stop();
  }

  async function loadHealth() {
    const status = rootElement.querySelector('[data-settings-status]');
    const statusLabel = rootElement.querySelector('[data-settings-status-label]');
    const ollama = rootElement.querySelector('[data-integration-ollama]');
    const modelEl = rootElement.querySelector('[data-system-model]');
    const providerEl = rootElement.querySelector('[data-system-provider]');
    const versionEl = rootElement.querySelector('[data-system-version]');
    const hintEl = rootElement.querySelector('[data-system-hint]');
    const dbEl = rootElement.querySelector('[data-system-db]');

    try {
      const health = await getHealth();
      const model = health?.model || {};
      const provider = String(model.provider || 'desconhecido');
      const modelStatus = String(model.status || 'unknown');
      const ollamaOnline = provider === 'ollama' && modelStatus === 'available';

      status?.classList.add('is-online');
      if (statusLabel) statusLabel.textContent = 'Sistema operacional';
      if (ollama) {
        ollama.textContent = ollamaOnline ? 'ONLINE' : provider === 'ollama' ? 'FALLBACK' : 'EM ESPERA';
        ollama.classList.toggle('is-online', ollamaOnline);
        ollama.classList.toggle('is-offline', !ollamaOnline && provider === 'ollama');
      }
      if (modelEl) modelEl.textContent = String(model.model || '—');
      if (providerEl) providerEl.textContent = provider.toUpperCase();
      if (versionEl) versionEl.textContent = `v${health?.version || '—'}`;
      if (dbEl) dbEl.textContent = String(health?.database || health?.storage_backend || health?.db || 'Não informado');
      if (hintEl) {
        hintEl.textContent = model.configure
          ? `Configurar: ${model.configure}`
          : 'Todos os serviços essenciais respondem.';
      }
    } catch (_) {
      status?.classList.add('is-offline');
      if (statusLabel) statusLabel.textContent = 'Backend offline';
      if (ollama) {
        ollama.textContent = 'OFFLINE';
        ollama.classList.remove('is-online');
        ollama.classList.add('is-offline');
      }
      if (hintEl) hintEl.textContent = 'Não foi possível contactar o backend FastAPI.';
    }
  }

  async function loadProfiles() {
    try {
      const data = await getVoiceProfiles();
      list.innerHTML = '';
      const profiles = Array.isArray(data.profiles) ? data.profiles : [];
      if (profileCount) profileCount.textContent = `${profiles.length} ${profiles.length === 1 ? 'perfil' : 'perfis'}`;
      if (!profiles.length) {
        list.innerHTML = '<p>Nenhum perfil vocal guardado.</p>';
        return;
      }
      profiles.forEach((profile) => {
        const card = document.createElement('article');
        card.className = 'profile-card';
        card.innerHTML = `
          <div>
            <b>${escapeHtml(profile.name)}</b>
            <small>${escapeHtml(profile.accent || 'Português Angolano')} · ${escapeHtml(profile.status)}</small>
            ${profile.provider_message ? `<small class="provider-message">${escapeHtml(profile.provider_message)}</small>` : ''}
          </div>
          <div class="profile-actions">
            <button type="button" class="button" data-profile-id="${escapeHtml(profile.id)}">Activar no Assistente</button>
            <button type="button" class="button delete-profile" data-delete-profile-id="${escapeHtml(profile.id)}">Eliminar</button>
          </div>`;
        list.append(card);
      });
      list.querySelectorAll('[data-profile-id]').forEach((button) => {
        button.addEventListener('click', () => {
          const profile = profiles.find((item) => String(item.id) === button.dataset.profileId);
          if (!profile) return;
          voiceStore.setVoiceProfile(profile);
          result.textContent = `Voz activa: ${profile.name}`;
        });
      });

      list.querySelectorAll('[data-delete-profile-id]').forEach((button) => {
        button.addEventListener('click', async () => {
          try {
            await deleteVoiceProfile(button.dataset.deleteProfileId);
            if (String(voiceStore.getState().voiceProfileId) === button.dataset.deleteProfileId) {
              voiceStore.setVoiceProfile(null);
            }
            result.textContent = 'Perfil eliminado.';
            await loadProfiles();
          } catch (error) {
            result.textContent = error.message;
          }
        });
      });
    } catch (error) {
      list.innerHTML = `<p>${escapeHtml(error.message)}</p>`;
      if (profileCount) profileCount.textContent = '—';
    }
  }

  recordButton.addEventListener('click', async () => {
    try {
      mediaStream = await navigator.mediaDevices.getUserMedia({
        audio: { echoCancellation: true, noiseSuppression: true, autoGainControl: true },
        video: false,
      });
      const chunks = [];
      recorder = new MediaRecorder(mediaStream);
      recorder.addEventListener('dataavailable', (event) => {
        if (event.data.size) chunks.push(event.data);
      });
      recorder.addEventListener('stop', () => {
        recordedBlob = new Blob(chunks, { type: recorder.mimeType || 'audio/webm' });
        preview.src = URL.createObjectURL(recordedBlob);
        preview.hidden = false;
        mediaStream?.getTracks().forEach((track) => track.stop());
        clearInterval(timer);
        stopButton.disabled = true;
        recordButton.disabled = false;
        result.textContent = 'Amostra gravada e pronta para pré-escuta.';
      });

      seconds = 0;
      counter.textContent = '00:00 / 00:20';
      recorder.start();
      recordButton.disabled = true;
      stopButton.disabled = false;
      timer = window.setInterval(() => {
        seconds += 1;
        counter.textContent = `${formatSeconds(seconds)} / 00:20`;
        if (seconds >= 20) stopRecording();
      }, 1000);
    } catch (error) {
      result.textContent = 'Não foi possível iniciar o microfone. Verifique a permissão do navegador.';
    }
  });

  stopButton.addEventListener('click', stopRecording);

  form.addEventListener('submit', async (event) => {
    event.preventDefault();
    const data = new FormData(form);
    const name = data.get('voiceName')?.trim();
    const consentConfirmed = data.get('consent') === 'on';
    const uploadedFile = data.get('voiceFile');
    const manualVoiceId = data.get('manualVoiceId')?.trim() || null;

    if (!name || !consentConfirmed) {
      result.textContent = 'Preencha o nome e confirme o consentimento obrigatório.';
      return;
    }

    let file = uploadedFile instanceof File && uploadedFile.size > 0 ? uploadedFile : null;

    if (!manualVoiceId && !file && recordedBlob) {
      try {
        result.textContent = 'A converter a gravação para WAV PCM 16-bit…';
        file = await convertWebmToWav(recordedBlob);
      } catch (error) {
        result.textContent = 'Não foi possível converter a gravação para WAV.';
        return;
      }
    }

    if (!manualVoiceId && !file) {
      result.textContent = 'Selecione um ficheiro, grave uma amostra ou forneça um Voice ID manual.';
      return;
    }

    try {
      result.textContent = 'A guardar e registar o perfil vocal…';
      const saved = await cloneVoiceProfile({ file, name, consentConfirmed, manualVoiceId });
      voiceStore.setVoiceProfile(saved.profile);
      result.textContent = saved.profile.provider_message || 'Perfil guardado.';
      await loadProfiles();
    } catch (error) {
      result.textContent = error.message;
    }
  });

  voiceDropzone.addEventListener('click', () => voiceFileInput.click());
  voiceDropzone.addEventListener('keydown', (event) => {
    if (event.key === 'Enter' || event.key === ' ') {
      event.preventDefault();
      voiceFileInput.click();
    }
  });
  ['dragenter', 'dragover'].forEach((type) => {
    voiceDropzone.addEventListener(type, (event) => {
      event.preventDefault();
      voiceDropzone.classList.add('is-dragover');
    });
  });
  ['dragleave', 'drop'].forEach((type) => {
    voiceDropzone.addEventListener(type, (event) => {
      event.preventDefault();
      voiceDropzone.classList.remove('is-dragover');
    });
  });
  voiceDropzone.addEventListener('drop', (event) => pickVoiceFile(event.dataTransfer?.files?.[0]));
  voiceFileInput.addEventListener('change', (event) => setVoiceFilePreview(event.target.files?.[0]));
  rootElement.querySelector('[data-clear-voice-file]').addEventListener('click', () => setVoiceFilePreview(null));

  rootElement.querySelector('[data-test-connection]').addEventListener('click', async (event) => {
    const button = event.currentTarget;
    button.disabled = true;
    button.textContent = 'A testar ligação…';
    await loadHealth();
    button.disabled = false;
    button.textContent = 'Testar Conexão';
  });

  rootElement.querySelector('[data-export-backup]').addEventListener('click', () => {
    const keys = ['criza_profile', 'criza_accounts', 'criza_solved_cases', 'criza_academy_progress', 'criza.assistant.conversations'];
    const backup = { exportedAt: new Date().toISOString(), data: {} };
    keys.forEach((key) => {
      try { const value = localStorage.getItem(key); if (value) backup.data[key] = JSON.parse(value); } catch (_) {}
    });
    const url = URL.createObjectURL(new Blob([JSON.stringify(backup, null, 2)], { type: 'application/json' }));
    const link = document.createElement('a');
    link.href = url;
    link.download = `criza-backup-${new Date().toISOString().slice(0, 10)}.json`;
    link.click();
    URL.revokeObjectURL(url);
    privacyMessage.textContent = 'Backup exportado com sucesso.';
  });

  rootElement.querySelector('[data-clear-cache]').addEventListener('click', () => {
    if (!window.confirm('Limpar o cache local de progresso e conversas? A sessão actual será mantida.')) return;
    ['criza_solved_cases', 'criza_academy_progress', 'criza.assistant.conversations', 'criza_study_plan', 'criza.pendingPrompt'].forEach((key) => {
      try { localStorage.removeItem(key); sessionStorage.removeItem(key); } catch (_) {}
    });
    privacyMessage.textContent = 'Cache local limpo com segurança.';
  });

  loadProfiles();
  loadHealth();
}
