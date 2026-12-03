import './avatar-editor.css';

const STAGE_SIZE = 248;
const OUTPUT_SIZE = 256;
const MAX_FILE_BYTES = 10 * 1024 * 1024;

export function openAvatarEditorModal({
  currentAvatarUrl = '',
  initials = 'U',
  onSave,
} = {}) {
  const modal = document.createElement('div');
  modal.className = 'ave-modal';
  modal.setAttribute('role', 'dialog');
  modal.setAttribute('aria-modal', 'true');
  modal.setAttribute('aria-label', 'Editar fotografia de perfil');

  modal.innerHTML = `
    <div class="ave-modal__backdrop" data-ave-close></div>
    <div class="ave-modal__dialog">
      <header class="ave-modal__head">
        <div>
          <h2>Fotografia de perfil</h2>
          <p>Carregue uma imagem do dispositivo, ajuste o enquadramento circular e guarde.</p>
        </div>
        <button type="button" class="ave-close" data-ave-close aria-label="Fechar">×</button>
      </header>

      <div class="ave-stage-wrap">
        <div class="ave-stage" data-ave-stage>
          <canvas width="${STAGE_SIZE}" height="${STAGE_SIZE}" data-ave-canvas></canvas>
          <div class="ave-empty" data-ave-empty>
            <span class="ave-empty__initials" data-ave-initials></span>
            <p>Arraste uma imagem para aqui ou escolha um ficheiro do dispositivo.</p>
            <button type="button" class="ave-btn ave-btn--primary" data-ave-pick>Selecionar imagem</button>
          </div>
        </div>
        <p class="ave-stage-hint" data-ave-hint>Formatos aceites: JPG, PNG ou WebP.</p>
      </div>

      <div class="ave-controls" data-ave-controls hidden>
        <div class="ave-zoom-row">
          <div class="ave-zoom-row__head">
            <span>Ampliação (zoom)</span>
            <strong data-ave-zoom-label>1.00x</strong>
          </div>
          <input type="range" min="1" max="3" step="0.02" value="1" data-ave-zoom />
        </div>

        <div class="ave-toolbar">
          <button type="button" class="ave-btn" data-ave-replace>Substituir fotografia</button>
          <button type="button" class="ave-btn" data-ave-center>Centrar posição</button>
        </div>
      </div>

      <div class="ave-error" data-ave-error hidden role="alert"></div>

      <footer class="ave-footer">
        <button type="button" class="ave-btn ave-btn--danger" data-ave-remove hidden>Remover fotografia</button>
        <div class="ave-footer__right">
          <button type="button" class="ave-btn" data-ave-close>Cancelar</button>
          <button type="button" class="ave-btn ave-btn--primary" data-ave-save disabled>Guardar fotografia</button>
        </div>
      </footer>

      <input type="file" accept="image/png,image/jpeg,image/webp" hidden data-ave-file />
    </div>
  `;

  document.body.append(modal);

  const stage = modal.querySelector('[data-ave-stage]');
  const canvas = modal.querySelector('[data-ave-canvas]');
  const ctx = canvas.getContext('2d');
  const emptyOverlay = modal.querySelector('[data-ave-empty]');
  const initialsBadge = modal.querySelector('[data-ave-initials]');
  const controls = modal.querySelector('[data-ave-controls]');
  const hint = modal.querySelector('[data-ave-hint]');
  const zoomInput = modal.querySelector('[data-ave-zoom]');
  const zoomLabel = modal.querySelector('[data-ave-zoom-label]');
  const errorBox = modal.querySelector('[data-ave-error]');
  const fileInput = modal.querySelector('[data-ave-file]');
  const removeBtn = modal.querySelector('[data-ave-remove]');
  const saveBtn = modal.querySelector('[data-ave-save]');

  initialsBadge.textContent = String(initials || 'U').slice(0, 2).toUpperCase();

  let loadedImage = null;
  let zoom = 1;
  let offsetX = 0;
  let offsetY = 0;
  let dragging = false;
  let dragStartX = 0;
  let dragStartY = 0;
  let dragOriginX = 0;
  let dragOriginY = 0;
  let objectUrlToRevoke = null;

  function showError(msg) {
    errorBox.textContent = msg;
    errorBox.hidden = !msg;
  }

  function clampOffsets() {
    if (!loadedImage) return;
    const baseScale = Math.max(STAGE_SIZE / loadedImage.width, STAGE_SIZE / loadedImage.height);
    const scale = baseScale * zoom;
    const drawW = loadedImage.width * scale;
    const drawH = loadedImage.height * scale;
    const maxOffsetX = Math.max(0, (drawW - STAGE_SIZE) / 2);
    const maxOffsetY = Math.max(0, (drawH - STAGE_SIZE) / 2);
    offsetX = Math.max(-maxOffsetX, Math.min(maxOffsetX, offsetX));
    offsetY = Math.max(-maxOffsetY, Math.min(maxOffsetY, offsetY));
  }

  function drawStage() {
    ctx.clearRect(0, 0, STAGE_SIZE, STAGE_SIZE);
    if (!loadedImage) return;

    clampOffsets();

    const baseScale = Math.max(STAGE_SIZE / loadedImage.width, STAGE_SIZE / loadedImage.height);
    const scale = baseScale * zoom;
    const drawW = loadedImage.width * scale;
    const drawH = loadedImage.height * scale;
    const dx = (STAGE_SIZE - drawW) / 2 + offsetX;
    const dy = (STAGE_SIZE - drawH) / 2 + offsetY;

    ctx.drawImage(loadedImage, dx, dy, drawW, drawH);

    // Subtle circular mask outside crop boundary
    const r = STAGE_SIZE / 2 - 4;
    const cx = STAGE_SIZE / 2;
    const cy = STAGE_SIZE / 2;

    ctx.save();
    ctx.beginPath();
    ctx.rect(0, 0, STAGE_SIZE, STAGE_SIZE);
    ctx.arc(cx, cy, r, 0, Math.PI * 2, true);
    ctx.fillStyle = 'rgba(7, 13, 22, 0.62)';
    ctx.fill('evenodd');

    ctx.beginPath();
    ctx.arc(cx, cy, r, 0, Math.PI * 2);
    ctx.strokeStyle = 'rgba(94, 234, 212, 0.85)';
    ctx.lineWidth = 2;
    ctx.stroke();
    ctx.restore();
  }

  function syncUiState() {
    const hasImg = Boolean(loadedImage);
    stage.classList.toggle('has-image', hasImg);
    emptyOverlay.hidden = hasImg;
    controls.hidden = !hasImg;
    saveBtn.disabled = !hasImg;
    removeBtn.hidden = !currentAvatarUrl && !hasImg;
    hint.textContent = hasImg
      ? 'Arraste a fotografia para reposicionar e utilize o controlo abaixo para ajustar o recorte.'
      : 'Formatos aceites: JPG, PNG ou WebP.';
    zoomLabel.textContent = `${zoom.toFixed(2)}x`;
  }

  function loadImageSource(src, { revokeAfter = false } = {}) {
    showError('');
    const img = new Image();
    img.onload = () => {
      if (objectUrlToRevoke && objectUrlToRevoke !== src) {
        URL.revokeObjectURL(objectUrlToRevoke);
        objectUrlToRevoke = null;
      }
      if (revokeAfter) objectUrlToRevoke = src;
      loadedImage = img;
      zoom = 1;
      offsetX = 0;
      offsetY = 0;
      zoomInput.value = '1';
      syncUiState();
      drawStage();
    };
    img.onerror = () => {
      if (revokeAfter) URL.revokeObjectURL(src);
      showError('Não foi possível ler esta imagem. Tente outro ficheiro JPG, PNG ou WebP.');
    };
    img.src = src;
  }

  function handleFile(file) {
    if (!file) return;
    if (!/^image\/(png|jpeg|jpg|webp)$/i.test(file.type || '')) {
      showError('Formato não suportado. Utilize uma imagem JPG, PNG ou WebP.');
      return;
    }
    if (file.size > MAX_FILE_BYTES) {
      showError('A imagem excede o limite de 10 MB.');
      return;
    }
    const url = URL.createObjectURL(file);
    loadImageSource(url, { revokeAfter: true });
  }

  function exportCroppedDataUrl() {
    if (!loadedImage) return '';
    const out = document.createElement('canvas');
    out.width = OUTPUT_SIZE;
    out.height = OUTPUT_SIZE;
    const outCtx = out.getContext('2d');

    const ratio = OUTPUT_SIZE / STAGE_SIZE;
    const baseScale = Math.max(STAGE_SIZE / loadedImage.width, STAGE_SIZE / loadedImage.height);
    const scale = baseScale * zoom * ratio;
    const drawW = loadedImage.width * scale;
    const drawH = loadedImage.height * scale;
    const dx = (OUTPUT_SIZE - drawW) / 2 + offsetX * ratio;
    const dy = (OUTPUT_SIZE - drawH) / 2 + offsetY * ratio;

    outCtx.fillStyle = '#0b131e';
    outCtx.fillRect(0, 0, OUTPUT_SIZE, OUTPUT_SIZE);
    outCtx.drawImage(loadedImage, dx, dy, drawW, drawH);
    return out.toDataURL('image/jpeg', 0.88);
  }

  const abort = new AbortController();

  function close() {
    abort.abort();
    if (objectUrlToRevoke) {
      URL.revokeObjectURL(objectUrlToRevoke);
      objectUrlToRevoke = null;
    }
    modal.remove();
  }

  modal.querySelectorAll('[data-ave-close]').forEach((btn) => {
    btn.addEventListener('click', close);
  });

  modal.querySelector('[data-ave-pick]')?.addEventListener('click', () => fileInput.click());
  modal.querySelector('[data-ave-replace]')?.addEventListener('click', () => fileInput.click());

  fileInput.addEventListener('change', (event) => {
    const file = event.target.files?.[0];
    fileInput.value = '';
    handleFile(file);
  });

  modal.querySelector('[data-ave-center]')?.addEventListener('click', () => {
    zoom = 1;
    offsetX = 0;
    offsetY = 0;
    zoomInput.value = '1';
    zoomLabel.textContent = '1.00x';
    drawStage();
  });

  zoomInput.addEventListener('input', () => {
    zoom = Number(zoomInput.value) || 1;
    zoomLabel.textContent = `${zoom.toFixed(2)}x`;
    drawStage();
  });

  stage.addEventListener('pointerdown', (event) => {
    if (!loadedImage) return;
    dragging = true;
    dragStartX = event.clientX;
    dragStartY = event.clientY;
    dragOriginX = offsetX;
    dragOriginY = offsetY;
    stage.classList.add('is-dragging');
    stage.setPointerCapture(event.pointerId);
  });

  stage.addEventListener('pointermove', (event) => {
    if (!dragging || !loadedImage) return;
    offsetX = dragOriginX + (event.clientX - dragStartX);
    offsetY = dragOriginY + (event.clientY - dragStartY);
    drawStage();
  });

  const endDrag = () => {
    dragging = false;
    stage.classList.remove('is-dragging');
  };
  stage.addEventListener('pointerup', endDrag);
  stage.addEventListener('pointercancel', endDrag);

  stage.addEventListener('dragover', (event) => {
    event.preventDefault();
    stage.classList.add('is-dragover');
  });
  stage.addEventListener('dragleave', () => stage.classList.remove('is-dragover'));
  stage.addEventListener('drop', (event) => {
    event.preventDefault();
    stage.classList.remove('is-dragover');
    const file = event.dataTransfer?.files?.[0];
    handleFile(file);
  });

  removeBtn.addEventListener('click', () => {
    if (typeof onSave === 'function') onSave('');
    close();
  });

  saveBtn.addEventListener('click', () => {
    const dataUrl = exportCroppedDataUrl();
    if (!dataUrl) return;
    if (typeof onSave === 'function') onSave(dataUrl);
    close();
  });

  document.addEventListener('keydown', (event) => {
    if (event.key === 'Escape') close();
  }, { signal: abort.signal });

  if (currentAvatarUrl) {
    loadImageSource(currentAvatarUrl);
  } else {
    syncUiState();
  }
}
