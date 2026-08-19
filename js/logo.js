document.addEventListener('DOMContentLoaded', () => {
  initLogoMuseum();
  createModalDOM();
});

let allLogos = [];
let currentFilter = 'all';
let currentFilteredList = [];
let currentLogoIndex = -1;

// Состояние Зума и Панорамирования (одиночный инспектор)
let zoomLevel = 1;
let panX = 0;
let panY = 0;
let isDragging = false;
let startX = 0, startY = 0;
let hasMoved = false;

// Подсветка цвета из палитры
let originalImageData = null;
let activeHighlightColor = null;

// Режим сравнения
let compareModeActive = false;
let compareSelection = [];
let cmpZoom = 1, cmpPanX = 0, cmpPanY = 0;
let cmpDragging = false, cmpStartX = 0, cmpStartY = 0, cmpHasMoved = false;

async function initLogoMuseum() {
  const container = document.getElementById('museum-grid');
  if (!container) return;

  try {
    const res = await fetch('data/logos.json');
    if (!res.ok) throw new Error();
    const raw = await res.json();
    allLogos = raw.map(normalizeLogo);
    renderFilters();
    initCompareUI();
    renderLogos();
  } catch (e) {
    container.innerHTML = '<p style="color: var(--text-muted); text-align: center;">Не удалось загрузить галерею логотипов.</p>';
  }
}

/* ==========================================================================
   НОРМАЛИЗАЦИЯ ЗАПИСИ ЛОГО
   В data/logos.json обязательны только version, status, image.
   Остальное (id, title, major, statusLabel) выводится автоматически,
   но можно явно переопределить полем в конкретной записи при желании.
   ========================================================================== */
const STATUS_LABELS = {
  current: 'Текущее',
  used: 'Использовалось',
  prototype: 'Прототип'
};

function normalizeLogo(raw) {
  const version = raw.version || '';
  const id = raw.id || version.toLowerCase();
  const majorMatch = version.match(/^v\d+/i);
  const major = raw.major || (majorMatch ? majorMatch[0].toUpperCase() : version.toUpperCase());
  const title = raw.title || `Zig darkS ${version}`;
  const statusLabel = raw.statusLabel || STATUS_LABELS[raw.status] || raw.status || '';

  return {
    id,
    title,
    major,
    version,
    status: raw.status,
    statusLabel,
    image: raw.image,
    description: raw.description || ''
  };
}

function renderFilters() {
  const filterContainer = document.getElementById('museum-filters');
  if (!filterContainer) return;

  const filters = [
    { key: 'all', label: 'Все' },
    { key: 'current', label: 'Текущие' },
    { key: 'used', label: 'Использовались' },
    { key: 'prototype', label: 'Прототипы' },
    { key: 'v5', label: 'V5' },
    { key: 'v4', label: 'V4' },
    { key: 'v3', label: 'V3' },
    { key: 'v2', label: 'V2' },
    { key: 'v1', label: 'V1' }
  ];

  filterContainer.innerHTML = filters.map(f => `
    <button class="filter-btn ${f.key === currentFilter ? 'active' : ''}" data-filter="${f.key}">
      ${f.label}
    </button>
  `).join('');

  filterContainer.querySelectorAll('.filter-btn').forEach(btn => {
    btn.addEventListener('click', () => {
      currentFilter = btn.dataset.filter;
      renderFilters();
      renderLogos();
    });
  });
}

/* ==========================================================================
   РЕЖИМ СРАВНЕНИЯ — панель включения
   ========================================================================== */
function initCompareUI() {
  if (document.getElementById('compare-toggle-bar')) return;
  const grid = document.getElementById('museum-grid');
  if (!grid) return;

  const bar = document.createElement('div');
  bar.id = 'compare-toggle-bar';
  bar.className = 'compare-toggle-bar';
  bar.innerHTML = `
    <button id="compare-mode-btn" class="compare-mode-btn">Режим сравнения</button>
    <span id="compare-hint" class="compare-hint" style="display:none;"></span>
  `;
  grid.parentNode.insertBefore(bar, grid);

  document.getElementById('compare-mode-btn').addEventListener('click', () => {
    compareModeActive = !compareModeActive;
    compareSelection = [];
    document.getElementById('compare-mode-btn').classList.toggle('active', compareModeActive);
    document.getElementById('compare-hint').style.display = compareModeActive ? 'inline' : 'none';
    updateCompareHint();
    renderLogos();
  });
}

function updateCompareHint() {
  const hint = document.getElementById('compare-hint');
  if (hint) hint.textContent = `Выберите 2 лого для сравнения (${compareSelection.length}/2)`;
}

function toggleCompareSelect(id) {
  const idx = compareSelection.indexOf(id);
  if (idx >= 0) {
    compareSelection.splice(idx, 1);
  } else {
    if (compareSelection.length >= 2) compareSelection.shift();
    compareSelection.push(id);
  }
  updateCompareHint();
  renderLogos();

  if (compareSelection.length === 2) {
    openCompareModal(compareSelection[0], compareSelection[1]);
  }
}

/* ==========================================================================
   СЕТКА КАРТОЧЕК
   ========================================================================== */
function getFormatFromPath(path) {
  const clean = path.split('?')[0];
  const ext = clean.split('.').pop();
  return ext ? ext.toUpperCase() : '—';
}

function renderLogos() {
  const container = document.getElementById('museum-grid');

  const filtered = allLogos.filter(item => {
    if (currentFilter === 'all') return true;
    if (['current', 'used', 'prototype'].includes(currentFilter)) {
      return item.status === currentFilter;
    }
    return item.major === currentFilter;
  });

  currentFilteredList = filtered;

  if (filtered.length === 0) {
    container.innerHTML = '<p style="color: var(--text-muted); text-align: center; grid-column: 1/-1; padding: 40px 0;">Логотипов в этой категории пока нет.</p>';
    return;
  }

  container.innerHTML = filtered.map(item => `
    <article class="card card-clickable ${compareModeActive ? 'compare-selectable' : ''} ${compareSelection.includes(item.id) ? 'compare-selected' : ''}" data-id="${item.id}">
      <div class="card-inner">
        <div class="logo-card-preview">
          <img src="${item.image}" alt="${item.title}" loading="lazy">
        </div>

        <div style="margin-top: 16px;">
          <div style="display: flex; justify-content: space-between; align-items: center; margin-bottom: 8px;">
            <span class="logo-status-badge" data-status="${item.status}">${item.statusLabel}</span>
            <span style="color: var(--brand-color-1); font-weight: 700; font-size: 0.85rem;">${item.version}</span>
          </div>

          <h3 style="font-size: 1.2rem; margin-bottom: 6px;">${item.title}</h3>
          <p style="color: var(--text-muted); font-size: 0.85rem; line-height: 1.4;">${item.description || ''}</p>

          <div class="logo-meta-info">
            <span class="meta-resolution"> …</span>
            <span class="meta-format"> …</span>
          </div>
        </div>
      </div>
    </article>
  `).join('');

  // Автоопределение разрешения и формата по факту загрузки картинки
  container.querySelectorAll('.card-clickable').forEach(card => {
    const imgEl = card.querySelector('img');
    const metaRes = card.querySelector('.meta-resolution');
    const metaFmt = card.querySelector('.meta-format');

    const applyMeta = () => {
      if (metaRes) metaRes.textContent = ` ${imgEl.naturalWidth}x${imgEl.naturalHeight}`;
      if (metaFmt) metaFmt.textContent = ` ${getFormatFromPath(imgEl.src)}`;
    };

    if (imgEl.complete && imgEl.naturalWidth) {
      applyMeta();
    } else {
      imgEl.addEventListener('load', applyMeta);
    }
  });

  container.querySelectorAll('.card-clickable').forEach(card => {
    const id = card.dataset.id;
    card.addEventListener('click', () => {
      if (compareModeActive) {
        toggleCompareSelect(id);
        return;
      }
      const logoData = allLogos.find(l => l.id === id);
      if (logoData) openLogoInspector(logoData);
    });
  });
}

/* ==========================================================================
   МОДАЛЬНОЕ ОКНО И ИНСПЕКТОР С ЗУМОМ, ПОДСВЕТКОЙ И НАВИГАЦИЕЙ
   ========================================================================== */
function createModalDOM() {
  if (document.getElementById('logo-modal-overlay')) return;

  const modalHTML = `
    <div id="logo-modal-overlay" class="logo-modal-overlay">
      <div class="logo-modal">
        <button class="modal-close-btn" id="modal-close">&times;</button>
        <button class="modal-nav-btn modal-nav-prev" id="nav-prev" title="Предыдущее">‹</button>
        <button class="modal-nav-btn modal-nav-next" id="nav-next" title="Следующее">›</button>

        <div class="modal-canvas-stage bg-dark-grid" id="modal-stage">

          <div class="stage-controls">
            <div class="zoom-controls">
              <button class="zoom-btn" id="zoom-out" title="Уменьшить">-</button>
              <span class="zoom-indicator" id="zoom-value">100%</span>
              <button class="zoom-btn" id="zoom-in" title="Увеличить">+</button>
              <button class="zoom-btn" id="zoom-reset" title="Сбросить" style="font-size:0.75rem;">100%</button>
            </div>

            <div class="bg-controls">
              <button class="bg-btn active" data-bg="dark-grid" title="Тёмная шахматка">🏁</button>
              <button class="bg-btn" data-bg="light-grid" title="Светлая шахматка">🏁</button>
              <button class="bg-btn" data-bg="black" title="Чёрный фон">⬛</button>
              <button class="bg-btn" data-bg="white" title="Белый фон">⬜</button>
            </div>
          </div>

          <canvas id="inspector-canvas"></canvas>
        </div>

        <div class="modal-bottom-panel">
          <div class="panel-content">
            <div class="palette-section">
              <span class="palette-title">Палитра логотипа (клик — выбрать, повтор — подсветить/снять)</span>
              <div id="palette-swatches" class="palette-swatches"></div>
            </div>

            <div class="color-inspector">
              <div id="current-color-preview" class="current-color-preview"></div>
              <div class="color-codes-grid">
                <div class="color-code-item">
                  <span>HEX</span>
                  <strong id="code-hex">#000000</strong>
                </div>
                <div class="color-code-item">
                  <span>RGB</span>
                  <strong id="code-rgb">0, 0, 0</strong>
                </div>
                <div class="color-code-item">
                  <span>HSV</span>
                  <strong id="code-hsv">0°, 0%, 0%</strong>
                </div>
                <div class="color-code-item">
                  <span>HSL</span>
                  <strong id="code-hsl">0°, 0%, 0%</strong>
                </div>
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  `;

  document.body.insertAdjacentHTML('beforeend', modalHTML);

  // Закрытие / навигация клавиатурой
  document.getElementById('modal-close').addEventListener('click', closeModal);
  document.getElementById('logo-modal-overlay').addEventListener('click', (e) => {
    if (e.target.id === 'logo-modal-overlay') closeModal();
  });
  document.addEventListener('keydown', (e) => {
    const overlay = document.getElementById('logo-modal-overlay');
    if (!overlay || !overlay.classList.contains('active')) return;
    if (e.key === 'Escape') closeModal();
    if (e.key === 'ArrowLeft') navigateLogo(-1);
    if (e.key === 'ArrowRight') navigateLogo(1);
  });

  // Стрелки перелистывания
  document.getElementById('nav-prev').addEventListener('click', (e) => {
    e.stopPropagation();
    navigateLogo(-1);
  });
  document.getElementById('nav-next').addEventListener('click', (e) => {
    e.stopPropagation();
    navigateLogo(1);
  });

  // Кнопки масштабирования
  document.getElementById('zoom-in').addEventListener('click', (e) => {
    e.stopPropagation();
    zoomToPoint(1.25);
  });
  document.getElementById('zoom-out').addEventListener('click', (e) => {
    e.stopPropagation();
    zoomToPoint(0.8);
  });
  document.getElementById('zoom-reset').addEventListener('click', (e) => {
    e.stopPropagation();
    resetZoom();
  });

  // Переключение фонов
  const stage = document.getElementById('modal-stage');
  document.querySelectorAll('.bg-btn').forEach(btn => {
    btn.addEventListener('click', (e) => {
      e.stopPropagation();
      document.querySelectorAll('.bg-btn').forEach(b => b.classList.remove('active'));
      btn.classList.add('active');
      stage.className = 'modal-canvas-stage bg-' + btn.dataset.bg;
    });
  });

  // Копирование кодов цвета по клику
  ['code-hex', 'code-rgb', 'code-hsv', 'code-hsl'].forEach(id => {
    const el = document.getElementById(id);
    if (!el) return;
    el.style.cursor = 'pointer';
    el.title = 'Нажмите, чтобы скопировать';
    el.addEventListener('click', () => {
      const value = el.textContent;
      if (!navigator.clipboard) return;
      navigator.clipboard.writeText(value).then(() => {
        const old = el.textContent;
        el.textContent = 'Скопировано!';
        setTimeout(() => { el.textContent = old; }, 800);
      }).catch(() => {});
    });
  });

  initCanvasInteractions();
}

function navigateLogo(direction) {
  if (!currentFilteredList.length || currentLogoIndex === -1) return;
  const nextIndex = (currentLogoIndex + direction + currentFilteredList.length) % currentFilteredList.length;
  openLogoInspector(currentFilteredList[nextIndex]);
}

function openLogoInspector(logo) {
  currentLogoIndex = currentFilteredList.findIndex(l => l.id === logo.id);

  const overlay = document.getElementById('logo-modal-overlay');
  const canvas = document.getElementById('inspector-canvas');
  const ctx = canvas.getContext('2d');
  const img = new Image();

  activeHighlightColor = null;
  document.querySelectorAll('.swatch').forEach(s => s.classList.remove('highlighted'));

  img.crossOrigin = "Anonymous";
  img.src = logo.image + '?v=' + Date.now();

  img.onload = () => {
    canvas.width = img.width;
    canvas.height = img.height;

    ctx.imageSmoothingEnabled = false;
    ctx.drawImage(img, 0, 0);

    // Сохраняем оригинальные пиксели — нужны и для подсветки, и для точного пипетки-клика
    originalImageData = ctx.getImageData(0, 0, img.width, img.height);

    extractPalette(originalImageData);

    const cx = Math.floor(img.width / 2);
    const cy = Math.floor(img.height / 2);
    const idx = (cy * originalImageData.width + cx) * 4;
    const initialPixel = originalImageData.data.slice(idx, idx + 4);
    if (initialPixel[3] > 0) {
      updateColorDisplay(initialPixel[0], initialPixel[1], initialPixel[2]);
    }

    resetZoom();
    overlay.classList.add('active');
  };
}

function closeModal() {
  const overlay = document.getElementById('logo-modal-overlay');
  if (overlay) overlay.classList.remove('active');
}

function initCanvasInteractions() {
  const stage = document.getElementById('modal-stage');
  const canvas = document.getElementById('inspector-canvas');

  stage.addEventListener('wheel', (e) => {
    e.preventDefault();
    const factor = e.deltaY < 0 ? 1.2 : 0.8;

    const rect = stage.getBoundingClientRect();
    const mouseX = e.clientX - (rect.left + rect.width / 2);
    const mouseY = e.clientY - (rect.top + rect.height / 2);

    zoomToPoint(factor, mouseX, mouseY);
  }, { passive: false });

  stage.addEventListener('mousedown', (e) => {
    if (e.target.closest('.stage-controls')) return;
    isDragging = true;
    hasMoved = false;
    startX = e.clientX - panX;
    startY = e.clientY - panY;
  });

  window.addEventListener('mousemove', (e) => {
    if (!isDragging) return;
    const currentX = e.clientX - startX;
    const currentY = e.clientY - startY;

    if (Math.abs(currentX - panX) > 3 || Math.abs(currentY - panY) > 3) {
      hasMoved = true;
    }

    panX = currentX;
    panY = currentY;
    applyTransform();
  });

  window.addEventListener('mouseup', () => {
    isDragging = false;
  });

  // Клик по пикселю — цвет читается из оригинальных данных, а не из текущей (возможно затемнённой) отрисовки
  canvas.addEventListener('click', (e) => {
    if (hasMoved || !originalImageData) return;

    const rect = canvas.getBoundingClientRect();
    const scaleX = canvas.width / rect.width;
    const scaleY = canvas.height / rect.height;

    const x = Math.floor((e.clientX - rect.left) * scaleX);
    const y = Math.floor((e.clientY - rect.top) * scaleY);
    if (x < 0 || y < 0 || x >= originalImageData.width || y >= originalImageData.height) return;

    const idx = (y * originalImageData.width + x) * 4;
    const pixel = originalImageData.data.slice(idx, idx + 4);

    if (pixel[3] > 0) {
      updateColorDisplay(pixel[0], pixel[1], pixel[2]);
    }
  });
}

function zoomToPoint(factor, mouseX = 0, mouseY = 0, animate = false) {
  const oldScale = zoomLevel;
  const newScale = Math.min(Math.max(0.5, zoomLevel * factor), 20);
  const actualFactor = newScale / oldScale;

  if (actualFactor === 1) return;

  panX = mouseX - (mouseX - panX) * actualFactor;
  panY = mouseY - (mouseY - panY) * actualFactor;

  zoomLevel = newScale;
  applyTransform(animate);
}

function resetZoom(animate = false) {
  zoomLevel = 1;
  panX = 0;
  panY = 0;
  applyTransform(animate);
}

// animate=true только для явных кликов по кнопкам зума — при перетаскивании
// и колесе мыши трансформация применяется мгновенно, без сглаживания/лага
function applyTransform(animate = false) {
  const canvas = document.getElementById('inspector-canvas');
  const indicator = document.getElementById('zoom-value');
  if (canvas) {
    canvas.style.transition = animate ? 'transform 0.15s ease' : 'none';
    canvas.style.transform = `translate(${panX}px, ${panY}px) scale(${zoomLevel})`;
  }
  if (indicator) {
    indicator.textContent = `${Math.round(zoomLevel * 100)}%`;
  }
}

/* ==========================================================================
   ПАЛИТРА И ПОДСВЕТКА ВЫБРАННОГО ЦВЕТА НА ЛОГО
   ========================================================================== */
function extractPalette(imgData) {
  const data = imgData.data;
  const colorMap = {};

  for (let i = 0; i < data.length; i += 4) {
    const r = data[i], g = data[i + 1], b = data[i + 2], a = data[i + 3];
    if (a < 128) continue;

    const hex = rgbToHex(r, g, b);
    if (hex.toLowerCase() === '#ffffff') continue;

    colorMap[hex] = (colorMap[hex] || 0) + 1;
  }

  const sortedColors = Object.keys(colorMap)
    .sort((a, b) => colorMap[b] - colorMap[a])
    .slice(0, 10);

  const swatchesContainer = document.getElementById('palette-swatches');
  if (sortedColors.length === 0) {
    swatchesContainer.innerHTML = '<span style="color:var(--text-muted); font-size:0.8rem;">Нет цветов</span>';
    return;
  }

  swatchesContainer.innerHTML = sortedColors.map(hex => `
    <div class="swatch" style="background-color: ${hex};" data-hex="${hex}"></div>
  `).join('');

  swatchesContainer.querySelectorAll('.swatch').forEach(swatch => {
    swatch.addEventListener('click', () => {
      const hex = swatch.dataset.hex;
      const rgb = hexToRgb(hex);
      if (rgb) updateColorDisplay(rgb.r, rgb.g, rgb.b);
      toggleHighlight(hex);
    });
  });
}

function toggleHighlight(hex) {
  if (activeHighlightColor && activeHighlightColor.toLowerCase() === hex.toLowerCase()) {
    activeHighlightColor = null;
    redrawOriginal();
  } else {
    activeHighlightColor = hex;
    applyHighlight(hex);
  }

  document.querySelectorAll('.swatch').forEach(s => {
    s.classList.toggle(
      'highlighted',
      !!activeHighlightColor && s.dataset.hex.toLowerCase() === activeHighlightColor.toLowerCase()
    );
  });
}

function redrawOriginal() {
  const canvas = document.getElementById('inspector-canvas');
  const ctx = canvas.getContext('2d');
  if (originalImageData) ctx.putImageData(originalImageData, 0, 0);
}

function applyHighlight(hex) {
  if (!originalImageData) return;
  const target = hexToRgb(hex);
  if (!target) return;

  const canvas = document.getElementById('inspector-canvas');
  const ctx = canvas.getContext('2d');
  const src = originalImageData.data;
  const out = ctx.createImageData(originalImageData.width, originalImageData.height);
  const dst = out.data;
  const tolerance = 12;

  for (let i = 0; i < src.length; i += 4) {
    const r = src[i], g = src[i + 1], b = src[i + 2], a = src[i + 3];
    if (a === 0) { dst[i + 3] = 0; continue; }

    const match =
      Math.abs(r - target.r) <= tolerance &&
      Math.abs(g - target.g) <= tolerance &&
      Math.abs(b - target.b) <= tolerance;

    if (match) {
      dst[i] = r; dst[i + 1] = g; dst[i + 2] = b; dst[i + 3] = a;
    } else {
      const gray = r * 0.3 + g * 0.59 + b * 0.11;
      dst[i] = gray * 0.35;
      dst[i + 1] = gray * 0.35;
      dst[i + 2] = gray * 0.35;
      dst[i + 3] = a * 0.5;
    }
  }

  ctx.putImageData(out, 0, 0);
}

function updateColorDisplay(r, g, b) {
  const hex = rgbToHex(r, g, b);
  const hsv = rgbToHsv(r, g, b);
  const hsl = rgbToHsl(r, g, b);

  document.getElementById('current-color-preview').style.backgroundColor = hex;
  document.getElementById('code-hex').textContent = hex.toUpperCase();
  document.getElementById('code-rgb').textContent = `${r}, ${g}, ${b}`;
  document.getElementById('code-hsv').textContent = `${hsv.h}°, ${hsv.s}%, ${hsv.v}%`;
  document.getElementById('code-hsl').textContent = `${hsl.h}°, ${hsl.s}%, ${hsl.l}%`;

  document.querySelectorAll('.swatch').forEach(s => {
    s.classList.toggle('active', s.dataset.hex.toLowerCase() === hex.toLowerCase());
  });
}

function rgbToHex(r, g, b) {
  return "#" + [r, g, b].map(x => x.toString(16).padStart(2, '0')).join('');
}

function hexToRgb(hex) {
  const result = /^#?([a-f\d]{2})([a-f\d]{2})([a-f\d]{2})$/i.exec(hex);
  return result ? {
    r: parseInt(result[1], 16),
    g: parseInt(result[2], 16),
    b: parseInt(result[3], 16)
  } : null;
}

function rgbToHsv(r, g, b) {
  r /= 255; g /= 255; b /= 255;
  const max = Math.max(r, g, b), min = Math.min(r, g, b);
  const d = max - min;
  let h, s = (max === 0 ? 0 : d / max);
  const v = max;

  if (max === min) {
    h = 0;
  } else {
    switch (max) {
      case r: h = (g - b) / d + (g < b ? 6 : 0); break;
      case g: h = (b - r) / d + 2; break;
      case b: h = (r - g) / d + 4; break;
    }
    h /= 6;
  }
  return { h: Math.round(h * 360), s: Math.round(s * 100), v: Math.round(v * 100) };
}

function rgbToHsl(r, g, b) {
  r /= 255; g /= 255; b /= 255;
  const max = Math.max(r, g, b), min = Math.min(r, g, b);
  let h, s, l = (max + min) / 2;

  if (max === min) {
    h = s = 0;
  } else {
    const d = max - min;
    s = l > 0.5 ? d / (2 - max - min) : d / (max + min);
    switch (max) {
      case r: h = (g - b) / d + (g < b ? 6 : 0); break;
      case g: h = (b - r) / d + 2; break;
      case b: h = (r - g) / d + 4; break;
    }
    h /= 6;
  }
  return { h: Math.round(h * 360), s: Math.round(s * 100), l: Math.round(l * 100) };
}

/* ==========================================================================
   РЕЖИМ СРАВНЕНИЯ ДВУХ ЛОГО С СИНХРОННЫМ ЗУМОМ/ПАНОРАМИРОВАНИЕМ
   ========================================================================== */
function createCompareModalDOM() {
  if (document.getElementById('compare-modal-overlay')) return;

  const html = `
    <div id="compare-modal-overlay" class="logo-modal-overlay">
      <div class="logo-modal compare-modal">
        <button class="modal-close-btn" id="compare-modal-close">&times;</button>

        <div class="compare-controls">
          <div class="zoom-controls">
            <button class="zoom-btn" id="cmp-zoom-out" title="Уменьшить">-</button>
            <span class="zoom-indicator" id="cmp-zoom-value">100%</span>
            <button class="zoom-btn" id="cmp-zoom-in" title="Увеличить">+</button>
            <button class="zoom-btn" id="cmp-zoom-reset" title="Сбросить" style="font-size:0.75rem;">100%</button>
          </div>
          <span class="compare-sync-note">Зум и перемещение синхронизированы между обоими лого</span>
        </div>

        <div class="compare-stage-wrapper">
          <div class="modal-canvas-stage bg-dark-grid compare-stage" id="cmp-stage-a">
            <canvas id="cmp-canvas-a"></canvas>
            <div class="compare-label" id="cmp-label-a"></div>
          </div>
          <div class="modal-canvas-stage bg-dark-grid compare-stage" id="cmp-stage-b">
            <canvas id="cmp-canvas-b"></canvas>
            <div class="compare-label" id="cmp-label-b"></div>
          </div>
        </div>
      </div>
    </div>
  `;

  document.body.insertAdjacentHTML('beforeend', html);

  document.getElementById('compare-modal-close').addEventListener('click', closeCompareModal);
  document.getElementById('compare-modal-overlay').addEventListener('click', (e) => {
    if (e.target.id === 'compare-modal-overlay') closeCompareModal();
  });
  document.addEventListener('keydown', (e) => {
    const overlay = document.getElementById('compare-modal-overlay');
    if (overlay && overlay.classList.contains('active') && e.key === 'Escape') closeCompareModal();
  });

  document.getElementById('cmp-zoom-in').addEventListener('click', (e) => { e.stopPropagation(); cmpZoomToPoint(1.25); });
  document.getElementById('cmp-zoom-out').addEventListener('click', (e) => { e.stopPropagation(); cmpZoomToPoint(0.8); });
  document.getElementById('cmp-zoom-reset').addEventListener('click', (e) => { e.stopPropagation(); cmpResetZoom(); });

  ['cmp-stage-a', 'cmp-stage-b'].forEach(stageId => {
    const stage = document.getElementById(stageId);

    stage.addEventListener('wheel', (e) => {
      e.preventDefault();
      const factor = e.deltaY < 0 ? 1.2 : 0.8;
      const rect = stage.getBoundingClientRect();
      const mouseX = e.clientX - (rect.left + rect.width / 2);
      const mouseY = e.clientY - (rect.top + rect.height / 2);
      cmpZoomToPoint(factor, mouseX, mouseY);
    }, { passive: false });

    stage.addEventListener('mousedown', (e) => {
      cmpDragging = true;
      cmpHasMoved = false;
      cmpStartX = e.clientX - cmpPanX;
      cmpStartY = e.clientY - cmpPanY;
    });
  });

  window.addEventListener('mousemove', (e) => {
    if (!cmpDragging) return;
    const currentX = e.clientX - cmpStartX;
    const currentY = e.clientY - cmpStartY;
    if (Math.abs(currentX - cmpPanX) > 3 || Math.abs(currentY - cmpPanY) > 3) cmpHasMoved = true;
    cmpPanX = currentX;
    cmpPanY = currentY;
    applyCompareTransform();
  });
  window.addEventListener('mouseup', () => { cmpDragging = false; });
}

function cmpZoomToPoint(factor, mouseX = 0, mouseY = 0) {
  const oldScale = cmpZoom;
  const newScale = Math.min(Math.max(0.5, cmpZoom * factor), 20);
  const actualFactor = newScale / oldScale;
  if (actualFactor === 1) return;

  cmpPanX = mouseX - (mouseX - cmpPanX) * actualFactor;
  cmpPanY = mouseY - (mouseY - cmpPanY) * actualFactor;
  cmpZoom = newScale;
  applyCompareTransform();
}

function cmpResetZoom() {
  cmpZoom = 1;
  cmpPanX = 0;
  cmpPanY = 0;
  applyCompareTransform();
}

function applyCompareTransform() {
  ['cmp-canvas-a', 'cmp-canvas-b'].forEach(id => {
    const c = document.getElementById(id);
    if (c) c.style.transform = `translate(${cmpPanX}px, ${cmpPanY}px) scale(${cmpZoom})`;
  });
  const indicator = document.getElementById('cmp-zoom-value');
  if (indicator) indicator.textContent = `${Math.round(cmpZoom * 100)}%`;
}

function loadIntoCanvas(logo, canvasId, labelId) {
  const canvas = document.getElementById(canvasId);
  const ctx = canvas.getContext('2d');
  const img = new Image();
  img.crossOrigin = "Anonymous";
  img.src = logo.image + '?v=' + Date.now();
  img.onload = () => {
    canvas.width = img.width;
    canvas.height = img.height;
    ctx.imageSmoothingEnabled = false;
    ctx.drawImage(img, 0, 0);

    const label = document.getElementById(labelId);
    if (label) label.textContent = `${logo.title} · ${img.naturalWidth}x${img.naturalHeight}`;
  };
}

function openCompareModal(idA, idB) {
  createCompareModalDOM();

  const logoA = allLogos.find(l => l.id === idA);
  const logoB = allLogos.find(l => l.id === idB);
  if (!logoA || !logoB) return;

  loadIntoCanvas(logoA, 'cmp-canvas-a', 'cmp-label-a');
  loadIntoCanvas(logoB, 'cmp-canvas-b', 'cmp-label-b');

  cmpResetZoom();
  document.getElementById('compare-modal-overlay').classList.add('active');
}

function closeCompareModal() {
  const overlay = document.getElementById('compare-modal-overlay');
  if (overlay) overlay.classList.remove('active');

  compareSelection = [];
  compareModeActive = false;

  const btn = document.getElementById('compare-mode-btn');
  if (btn) btn.classList.remove('active');
  const hint = document.getElementById('compare-hint');
  if (hint) hint.style.display = 'none';

  renderLogos();
}