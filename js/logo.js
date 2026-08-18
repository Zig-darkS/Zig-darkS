document.addEventListener('DOMContentLoaded', () => {
  initLogoMuseum();
  createModalDOM();
});

let allLogos = [];
let currentFilter = 'all';

// Состояние Зума и Панорамирования
let zoomLevel = 1;
let panX = 0;
let panY = 0;
let isDragging = false;
let startX = 0, startY = 0;
let hasMoved = false;

async function initLogoMuseum() {
  const container = document.getElementById('museum-grid');
  if (!container) return;

  try {
    const res = await fetch('data/logos.json');
    if (!res.ok) throw new Error();
    allLogos = await res.json();
    renderFilters();
    renderLogos();
  } catch (e) {
    container.innerHTML = '<p style="color: var(--text-muted); text-align: center;">Не удалось загрузить галерею логотипов.</p>';
  }
}

function renderFilters() {
  const filterContainer = document.getElementById('museum-filters');
  if (!filterContainer) return;

  const filters = [
    { key: 'all', label: 'Все' },
    { key: 'current', label: '🟢 Текущие' },
    { key: 'used', label: '🔵 Использовались' },
    { key: 'prototype', label: '🟡 Прототипы' },
    { key: 'v3', label: 'Эра v3' },
    { key: 'v2', label: 'Эра v2' },
    { key: 'v1', label: 'Эра v1' }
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

function renderLogos() {
  const container = document.getElementById('museum-grid');

  const filtered = allLogos.filter(item => {
    if (currentFilter === 'all') return true;
    if (['current', 'used', 'prototype'].includes(currentFilter)) {
      return item.status === currentFilter;
    }
    return item.major === currentFilter;
  });

  if (filtered.length === 0) {
    container.innerHTML = '<p style="color: var(--text-muted); text-align: center; grid-column: 1/-1; padding: 40px 0;">Логотипов в этой категории пока нет.</p>';
    return;
  }

  container.innerHTML = filtered.map(item => `
    <article class="card card-clickable" data-id="${item.id}">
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
          <p style="color: var(--text-muted); font-size: 0.85rem; line-height: 1.4;">${item.description}</p>

          <div class="logo-meta-info">
            <span>📐 ${item.resolution}</span>
            <span>💾 ${item.format}</span>
          </div>
        </div>
      </div>
    </article>
  `).join('');

  container.querySelectorAll('.card-clickable').forEach(card => {
    card.addEventListener('click', () => {
      const logoData = allLogos.find(l => l.id === card.dataset.id);
      if (logoData) openLogoInspector(logoData);
    });
  });
}

/* ==========================================================================
   МОДАЛЬНОЕ ОКНО И ИНСПЕКТОР С ЗУМОМ И ВЫБОРОМ ФОНА
   ========================================================================== */
function createModalDOM() {
  if (document.getElementById('logo-modal-overlay')) return;

  const modalHTML = `
    <div id="logo-modal-overlay" class="logo-modal-overlay">
      <div class="logo-modal">
        <button class="modal-close-btn" id="modal-close">&times;</button>
        
        <div class="modal-canvas-stage bg-dark-grid" id="modal-stage">
          
          <!-- Панель управления на холсте -->
          <div class="stage-controls">
            <!-- Зум -->
            <div class="zoom-controls">
              <button class="zoom-btn" id="zoom-out" title="Уменьшить">-</button>
              <span class="zoom-indicator" id="zoom-value">100%</span>
              <button class="zoom-btn" id="zoom-in" title="Увеличить">+</button>
              <button class="zoom-btn" id="zoom-reset" title="Сбросить" style="font-size:0.75rem;">100%</button>
            </div>

            <!-- Фоны -->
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
              <span class="palette-title">Палитра логотипа (Кликни цвет)</span>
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

  // Закрытие
  document.getElementById('modal-close').addEventListener('click', closeModal);
  document.getElementById('logo-modal-overlay').addEventListener('click', (e) => {
    if (e.target.id === 'logo-modal-overlay') closeModal();
  });
  document.addEventListener('keydown', (e) => {
    if (e.key === 'Escape') closeModal();
  });

  // Кнопки масштабирования (исправлена обработка кликов)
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

  initCanvasInteractions();
}

function openLogoInspector(logo) {
  const overlay = document.getElementById('logo-modal-overlay');
  const canvas = document.getElementById('inspector-canvas');
  const ctx = canvas.getContext('2d');
  const img = new Image();

  img.crossOrigin = "Anonymous";
  img.src = logo.image + '?v=' + Date.now();

  img.onload = () => {
    canvas.width = img.width;
    canvas.height = img.height;

    ctx.imageSmoothingEnabled = false;
    ctx.drawImage(img, 0, 0);

    extractPalette(ctx, img.width, img.height);

    const initialPixel = ctx.getImageData(Math.floor(img.width / 2), Math.floor(img.height / 2), 1, 1).data;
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

  // Зум колесиком в точку курсора
  stage.addEventListener('wheel', (e) => {
    e.preventDefault();
    const factor = e.deltaY < 0 ? 1.2 : 0.8;

    const rect = stage.getBoundingClientRect();
    const mouseX = e.clientX - (rect.left + rect.width / 2);
    const mouseY = e.clientY - (rect.top + rect.height / 2);

    zoomToPoint(factor, mouseX, mouseY);
  }, { passive: false });

  // Перетаскивание сцены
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

  // Клик по пикселю (выбор цвета)
  canvas.addEventListener('click', (e) => {
    if (hasMoved) return;

    const rect = canvas.getBoundingClientRect();
    const scaleX = canvas.width / rect.width;
    const scaleY = canvas.height / rect.height;

    const x = Math.floor((e.clientX - rect.left) * scaleX);
    const y = Math.floor((e.clientY - rect.top) * scaleY);

    const ctx = canvas.getContext('2d');
    const pixel = ctx.getImageData(x, y, 1, 1).data;

    if (pixel[3] > 0) {
      updateColorDisplay(pixel[0], pixel[1], pixel[2]);
    }
  });
}

function zoomToPoint(factor, mouseX = 0, mouseY = 0) {
  const oldScale = zoomLevel;
  const newScale = Math.min(Math.max(0.5, zoomLevel * factor), 20);
  const actualFactor = newScale / oldScale;

  if (actualFactor === 1) return;

  panX = mouseX - (mouseX - panX) * actualFactor;
  panY = mouseY - (mouseY - panY) * actualFactor;

  zoomLevel = newScale;
  applyTransform();
}

function resetZoom() {
  zoomLevel = 1;
  panX = 0;
  panY = 0;
  applyTransform();
}

function applyTransform() {
  const canvas = document.getElementById('inspector-canvas');
  const indicator = document.getElementById('zoom-value');
  if (canvas) {
    canvas.style.transform = `translate(${panX}px, ${panY}px) scale(${zoomLevel})`;
  }
  if (indicator) {
    indicator.textContent = `${Math.round(zoomLevel * 100)}%`;
  }
}

function extractPalette(ctx, width, height) {
  const imgData = ctx.getImageData(0, 0, width, height).data;
  const colorMap = {};

  for (let i = 0; i < imgData.length; i += 4) {
    const r = imgData[i], g = imgData[i + 1], b = imgData[i + 2], a = imgData[i + 3];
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
      const rgb = hexToRgb(swatch.dataset.hex);
      if (rgb) updateColorDisplay(rgb.r, rgb.g, rgb.b);
    });
  });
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