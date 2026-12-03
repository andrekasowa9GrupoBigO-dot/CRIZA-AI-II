import * as THREE from 'three';
import { LabEngine } from '../../pages/laboratory/lab/core/engine.js';
import { anatomy } from '../../pages/laboratory/lab/modules/anatomy.js';
import { voiceEngine } from '../../services/voice/voiceEngine.js';

function escapeHtml(value) {
  return String(value ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

export function createVideoTourPlayer(data, callbacks = {}) {
  const { onOpenLab = null, onClose = null } = callbacks;
  const mode = data?.mode === 'veo' && data?.video_url ? 'veo' : 'tour';
  const scenes = mode === 'tour' && Array.isArray(data?.script?.scenes) ? data.script.scenes : [];

  let root = null;
  let canvasHost = null;
  let captionEl = null;
  let navEl = null;
  let engine = null;
  let sceneIndex = 0;
  let isPlaying = false;

  function setCaption(text) {
    if (captionEl) captionEl.textContent = text;
  }

  function applyCameraMove(move) {
    if (!engine) return;
    const lower = (move || '').toLowerCase();
    const target = new THREE.Vector3(...engine.controls.target.toArray());
    if (lower.includes('giro')) {
      engine.animateCameraTo(
        new THREE.Vector3(engine.camera.position.x + 1.6, engine.camera.position.y, engine.camera.position.z + 1.4),
        target, 1100,
      );
    } else if (lower.includes('aproxim') || lower.includes('zoom')) {
      const dir = new THREE.Vector3(...engine.camera.position.toArray()).sub(target).normalize();
      engine.animateCameraTo(target.clone().addScaledVector(dir, -0.9), target, 1100);
    } else {
      engine.animateCameraTo(target.clone().add(new THREE.Vector3(0.4, 0.3, 0.4)), target, 900);
    }
  }

  function playScene(index) {
    const scene = scenes[index] || scenes[0];
    if (!scene) { setCaption(''); return; }
    setCaption(scene.narration);
    if (mode === 'tour' && engine) applyCameraMove(scene.camera_move);
    if (isPlaying) voiceEngine.speak(scene.narration);
  }

  function goNext() {
    if (!scenes.length) return;
    sceneIndex = Math.min(scenes.length - 1, sceneIndex + 1);
    playScene(sceneIndex);
    updateNav();
  }

  function goPrev() {
    if (!scenes.length) return;
    sceneIndex = Math.max(0, sceneIndex - 1);
    playScene(sceneIndex);
    updateNav();
  }

  function updateNav() {
    if (!navEl) return;
    navEl.querySelector('[data-video-prev]').disabled = sceneIndex <= 0;
    navEl.querySelector('[data-video-next]').disabled = sceneIndex >= scenes.length - 1;
    navEl.querySelector('[data-video-pos]').textContent = `${sceneIndex + 1}/${scenes.length}`;
    const playBtn = navEl.querySelector('[data-video-play]');
    if (playBtn) playBtn.textContent = isPlaying ? '⏸' : '▶';
  }

  function togglePlay() {
    if (!scenes.length) return;
    isPlaying = !isPlaying;
    updateNav();
    if (isPlaying) playScene(sceneIndex);
    else voiceEngine.cancelSpeech();
  }

  function buildVeoDom() {
    root.innerHTML = `
      <div class="video-tour-player is-veo">
        <div class="video-tour-header">
          <strong>${escapeHtml(data?.title || 'Vídeo CRIZA')}</strong>
          <button type="button" class="video-tour-close" data-video-close>✕</button>
        </div>
        <div class="video-tour-caption" data-caption-wide>${escapeHtml(scenes[0]?.narration || data?.title || '')}</div>
        <div class="video-tour-surface">
          <video class="video-tour-video" controls playsinline src="${escapeHtml(data?.video_url || '')}"></video>
          ${data?.error ? `<p class="video-tour-error">${escapeHtml(data.error)}</p>` : ''}
        </div>
        <div class="video-tour-actions">
          <button type="button" class="button button-accent" data-video-open-lab>Abrir no Laboratório</button>
        </div>
      </div>`;
    captionEl = root.querySelector('[data-caption-wide]');
    navEl = root.querySelector('[data-video-open-lab]') ? null : null;
  }

  function buildTourDom() {
    root.innerHTML = `
      <div class="video-tour-player is-tour">
        <div class="video-tour-header">
          <strong>${escapeHtml(data?.title || 'Tour 3D Educativo')}</strong>
          <button type="button" class="video-tour-close" data-video-close>✕</button>
        </div>
        <div class="video-tour-surface" data-video-canvas-host></div>
        <div class="video-tour-caption" data-caption-wide></div>
        <nav class="video-tour-nav" aria-label="Controlos do tour">
          <button type="button" data-video-prev disabled>‹</button>
          <span data-video-pos></span>
          <button type="button" data-video-play>▶</button>
          <button type="button" data-video-next>›</button>
          <button type="button" class="button button-accent" data-video-open-lab>Abrir no Laboratório</button>
        </nav>
      </div>`;
    canvasHost = root.querySelector('[data-video-canvas-host]');
    captionEl = root.querySelector('[data-caption-wide]');
    navEl = root.querySelector('.video-tour-nav');
    engine = new LabEngine(canvasHost.appendChild(document.createElement('canvas')));
    const ok = engine.init({ bgColor: 0x040d14 });
    if (ok) engine.start(() => {});
    playScene(sceneIndex);
    updateNav();
  }

  function close() {
    if (isPlaying) voiceEngine.cancelSpeech();
    if (engine) engine.dispose();
    engine = null;
    root?.remove();
    root = null;
    onClose?.();
  }

  function mount(parent) {
    root = document.createElement('div');
    root.className = 'video-tour-shell';
    parent.appendChild(root);
    if (mode === 'veo') {
      buildVeoDom();
      captionEl.textContent = scenes[0]?.narration || data?.title || '';
    } else {
      buildTourDom();
    }
    root.querySelector('[data-video-close]')?.addEventListener('click', close);
    root.querySelector('[data-video-open-lab]')?.addEventListener('click', () => {
      close();
      onOpenLab?.();
    });
    return root;
  }

  return { mount, close };
}
