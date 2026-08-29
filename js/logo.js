document.addEventListener('DOMContentLoaded', () => {
  initLogoMuseum();
  createModalDOM();
});

let allLogos = [];
let selectedFilters = new Set(['all']);
let searchQuery = '';
let currentFilteredList = [];
let currentLogoIndex = -1;

// Состояние Зума и Панорамирования (одиночный инспектор)
let zoomLevel = 1;
let panX = 0;
let panY = 0;
let isDragging = false;
let startX = 0, startY = 0;
let hasMoved = false;

// Состояние тач-жестов
let touchStartDist = 0;
let startZoom = 1;

// Палитра, выбор нескольких цветов и статистика пикселей
let originalImageData = null;
let activeHighlightColors = new Set();
let currentPalette = [];
let currentPaletteCounts = [];
let totalVisiblePixels = 0;
let pixelClusterIndices = null;

// Режим сравнения
let compareModeActive = false;
let compareSelection = [];
let cmpZoom = 1, cmpPanX = 0, cmpPanY = 0;
let cmpDragging = false, cmpStartX = 0, cmpStartY = 0, cmpHasMoved = false;
let cmpTouchStartDist = 0, cmpStartZoom = 1;

async function initLogoMuseum() {
  const container = document.getElementById('museum-grid');
  if (!container) return;

  try {
    const res = await fetch('data/logos.json');
    if (!res.ok) throw new Error();
    const raw = await res.json();
    allLogos = raw.map(normalizeLogo);
    setupFilterUI();
    renderLogos();
  } catch (e) {
    container.innerHTML = '<p style="color: var(--text-muted); text-align: center;">Не удалось загрузить галерею логотипов.</p>';
  }
}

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

  // Если автора нет, сохраняем пустую строку вместо "Неизвестный автор"
  const createdBy = raw.createdBy || raw.created_by || '';

  return {
    id,
    title,
    major,
    version,
    status: raw.status,
    statusLabel,
    image: raw.image,
    description: raw.description || '',
    smoothPalette: Boolean(raw.smoothPalette || raw.isJpeg),
    maxColors: raw.maxColors || null,
    createdBy
  };
}

function setupFilterUI() {
  const filterContainer = document.getElementById('museum-filters');
  if (!filterContainer) return;

  filterContainer.style.display = 'flex';
  filterContainer.style.alignItems = 'center';
  filterContainer.style.justifyContent = 'space-between';
  filterContainer.style.flexWrap = 'wrap';
  filterContainer.style.gap = '12px';

  // Автоматически собираем только существующие непустые имена авторов
  const uniqueAuthors = [...new Set(allLogos.map(item => item.createdBy).filter(Boolean))];

  const baseFilters = [
    { key: 'all', label: 'Все' },
    { key: 'current', label: 'Текущие' },
    { key: 'used', label: 'Использовались' },
    { key: 'prototype', label: 'Прототипы' },
    { key: 'V5', label: 'V5' },
    { key: 'V4', label: 'V4' },
    { key: 'V3', label: 'V3' },
    { key: 'V2', label: 'V2' },
    { key: 'V1', label: 'V1' }
  ];

  const authorFilters = uniqueAuthors.map(author => ({
    key: `author:${author}`,
    label: author
  }));

  const filters = [...baseFilters, ...authorFilters];

  const buttonsHtml = filters.map(f => `
    <button class="filter-btn ${selectedFilters.has(f.key) ? 'active' : ''}" data-filter="${f.key}" aria-pressed="${selectedFilters.has(f.key)}">
      ${f.label}
    </button>
  `).join('');

  const compareHtml = `
    <div class="compare-toolbar-right" style="margin-left: auto; display: flex; align-items: center; gap: 10px;">
      <span id="compare-hint" class="compare-hint" style="display:none;"></span>
      <button id="compare-mode-btn" class="compare-mode-btn" aria-pressed="false">Режим сравнения</button>
    </div>
  `;

  filterContainer.innerHTML = `<div class="filters-group" style="display: flex; flex-wrap: wrap; gap: 8px;">${buttonsHtml}</div>` + compareHtml;

  filterContainer.querySelectorAll('.filter-btn').forEach(btn => {
    btn.addEventListener('click', () => {
      const key = btn.dataset.filter;
      if (key === 'all') {
        selectedFilters.clear();
        selectedFilters.add('all');
      } else {
        selectedFilters.delete('all');
        if (selectedFilters.has(key)) {
          selectedFilters.delete(key);
        } else {
          selectedFilters.add(key);
        }
        if (selectedFilters.size === 0) {
          selectedFilters.add('all');
        }
      }
      updateFilterUI();
      renderLogos();
    });
  });

  const compareBtn = document.getElementById('compare-mode-btn');
  if (compareBtn) {
    compareBtn.addEventListener('click', () => {
      compareModeActive = !compareModeActive;
      compareSelection = [];
      compareBtn.classList.toggle('active', compareModeActive);
      compareBtn.setAttribute('aria-pressed', compareModeActive);
      const hint = document.getElementById('compare-hint');
      if (hint) hint.style.display = compareModeActive ? 'inline' : 'none';
      updateCompareHint();
      renderLogos();
    });
  }

  updateFilterUI();
}

function updateFilterUI() {
  const filterContainer = document.getElementById('museum-filters');
  if (!filterContainer) return;

  filterContainer.querySelectorAll('.filter-btn').forEach(btn => {
    const key = btn.dataset.filter;
    const isActive = selectedFilters.has(key);
    btn.classList.toggle('active', isActive);
    btn.setAttribute('aria-pressed', isActive);
  });

  updateCompareHint();
}

function updateCompareHint() {
  const hint = document.getElementById('compare-hint');
  if (hint) hint.textContent = `(${compareSelection.length}/2)`;
}

function setSearchQuery(query) {
  searchQuery = query.trim().toLowerCase();
  renderLogos();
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

function getFormatFromPath(path) {
  const clean = path.split('?')[0];
  const ext = clean.split('.').pop();
  return ext ? ext.toUpperCase() : '—';
}

function renderLogos() {
  const container = document.getElementById('museum-grid');
  const STATUS_KEYS = ['current', 'used', 'prototype'];

  const filtered = allLogos.filter(item => {
    if (searchQuery) {
      const matchTitle = item.title.toLowerCase().includes(searchQuery);
      const matchDesc = item.description.toLowerCase().includes(searchQuery);
      const matchVer = item.version.toLowerCase().includes(searchQuery);
      const matchAuthor = item.createdBy ? item.createdBy.toLowerCase().includes(searchQuery) : false;
      if (!matchTitle && !matchDesc && !matchVer && !matchAuthor) return false;
    }

    if (selectedFilters.has('all')) return true;

    const activeStatuses = [...selectedFilters].filter(f => STATUS_KEYS.includes(f));
    const activeAuthors = [...selectedFilters].filter(f => f.startsWith('author:')).map(f => f.replace('author:', ''));
    const activeMajors = [...selectedFilters].filter(f => !STATUS_KEYS.includes(f) && !f.startsWith('author:') && f !== 'all');

    const matchStatus = activeStatuses.length === 0 || activeStatuses.includes(item.status);
    const matchMajor = activeMajors.length === 0 || activeMajors.includes(item.major);
    const matchAuthor = activeAuthors.length === 0 || activeAuthors.includes(item.createdBy);

    return matchStatus && matchMajor && matchAuthor;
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
            ${item.createdBy ? `<span class="meta-author">by: ${item.createdBy}</span>` : ''}
            <span class="meta-resolution"> …</span>
            <span class="meta-format"> …</span>
          </div>
        </div>
      </div>
    </article>
  `).join('');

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

function createModalDOM() {
  if (document.getElementById('logo-modal-overlay')) return;

  const modalHTML = `
    <div id="logo-modal-overlay" class="logo-modal-overlay" role="dialog" aria-modal="true" aria-label="Инспектор логотипа">
      <div class="logo-modal">
        <button class="modal-close-btn" id="modal-close" aria-label="Закрыть">&times;</button>
        <button class="modal-nav-btn modal-nav-prev" id="nav-prev" title="Предыдущее" aria-label="Предыдущее лого">‹</button>
        <button class="modal-nav-btn modal-nav-next" id="nav-next" title="Следующее" aria-label="Следующее лого">›</button>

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
              <div style="display: flex; justify-content: space-between; align-items: center; margin-bottom: 8px;">
                <span class="palette-title">Палитра логотипа</span>
                <div style="display: flex; gap: 6px;">
                  <button id="palette-btn-all" class="zoom-btn" style="padding: 2px 8px; font-size: 0.75rem; width: auto;" title="Подсветить все цвета">Выбрать все</button>
                  <button id="palette-btn-none" class="zoom-btn" style="padding: 2px 8px; font-size: 0.75rem; width: auto;" title="Сбросить выбор">Снять выбор</button>
                </div>
              </div>

              <div id="palette-swatches" class="palette-swatches"></div>
              <div id="palette-stats" style="margin-top: 6px; font-size: 0.8rem; color: var(--text-muted);"></div>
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
                <div class="color-code-item">
                  <span>Пикселей</span>
                  <strong id="code-count">0 (0%)</strong>
                </div>
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  `;

  document.body.insertAdjacentHTML('beforeend', modalHTML);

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

  document.getElementById('nav-prev').addEventListener('click', (e) => {
    e.stopPropagation();
    navigateLogo(-1);
  });
  document.getElementById('nav-next').addEventListener('click', (e) => {
    e.stopPropagation();
    navigateLogo(1);
  });

  document.getElementById('zoom-in').addEventListener('click', (e) => {
    e.stopPropagation();
    zoomToPoint(1.25, 0, 0, true);
  });
  document.getElementById('zoom-out').addEventListener('click', (e) => {
    e.stopPropagation();
    zoomToPoint(0.8, 0, 0, true);
  });
  document.getElementById('zoom-reset').addEventListener('click', (e) => {
    e.stopPropagation();
    resetZoom(true);
  });

  document.getElementById('palette-btn-all').addEventListener('click', selectAllPaletteColors);
  document.getElementById('palette-btn-none').addEventListener('click', deselectAllPaletteColors);

  const stage = document.getElementById('modal-stage');
  document.querySelectorAll('.bg-btn').forEach(btn => {
    btn.addEventListener('click', (e) => {
      e.stopPropagation();
      document.querySelectorAll('.bg-btn').forEach(b => b.classList.remove('active'));
      btn.classList.add('active');
      stage.className = 'modal-canvas-stage bg-' + btn.dataset.bg;
    });
  });

  ['code-hex', 'code-rgb', 'code-hsv', 'code-hsl', 'code-count'].forEach(id => {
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

  activeHighlightColors.clear();
  document.querySelectorAll('.swatch').forEach(s => s.classList.remove('highlighted'));

  img.crossOrigin = "Anonymous";
  img.src = logo.image;

  img.onload = () => {
    canvas.width = img.width;
    canvas.height = img.height;

    ctx.imageSmoothingEnabled = false;
    ctx.drawImage(img, 0, 0);

    originalImageData = ctx.getImageData(0, 0, img.width, img.height);
    extractPalette(originalImageData, logo);

    const cx = Math.floor(img.width / 2);
    const cy = Math.floor(img.height / 2);
    const idx = (cy * originalImageData.width + cx) * 4;
    const initialPixel = originalImageData.data.slice(idx, idx + 4);
    if (initialPixel[3] > 0) {
      updateColorDisplay(initialPixel[0], initialPixel[1], initialPixel[2]);
    }

    resetZoom(false);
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

    zoomToPoint(factor, mouseX, mouseY, true);
  }, { passive: false });

  stage.addEventListener('mousedown', (e) => {
    if (e.target.closest('.stage-controls')) return;
    e.preventDefault();
    isDragging = true;
    hasMoved = false;
    startX = e.clientX - panX;
    startY = e.clientY - panY;
    stage.style.cursor = 'grabbing';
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
    applyTransform(false);
  });

  window.addEventListener('mouseup', () => {
    if (isDragging) {
      isDragging = false;
      stage.style.cursor = 'default';
    }
  });

  stage.addEventListener('touchstart', (e) => {
    if (e.target.closest('.stage-controls')) return;

    if (e.touches.length === 1) {
      isDragging = true;
      hasMoved = false;
      startX = e.touches[0].clientX - panX;
      startY = e.touches[0].clientY - panY;
    } else if (e.touches.length === 2) {
      isDragging = false;
      touchStartDist = Math.hypot(
        e.touches[0].clientX - e.touches[1].clientX,
        e.touches[0].clientY - e.touches[1].clientY
      );
      startZoom = zoomLevel;
    }
  }, { passive: true });

  stage.addEventListener('touchmove', (e) => {
    if (e.touches.length === 1 && isDragging) {
      const currentX = e.touches[0].clientX - startX;
      const currentY = e.touches[0].clientY - startY;

      if (Math.abs(currentX - panX) > 3 || Math.abs(currentY - panY) > 3) {
        hasMoved = true;
      }

      panX = currentX;
      panY = currentY;
      applyTransform(false);
    } else if (e.touches.length === 2 && touchStartDist > 0) {
      const currentDist = Math.hypot(
        e.touches[0].clientX - e.touches[1].clientX,
        e.touches[0].clientY - e.touches[1].clientY
      );
      const factor = currentDist / touchStartDist;
      zoomLevel = Math.min(Math.max(0.5, startZoom * factor), 20);
      applyTransform(false);
    }
  }, { passive: true });

  stage.addEventListener('touchend', (e) => {
    if (e.touches.length < 2) {
      touchStartDist = 0;
    }
    if (e.touches.length === 0) {
      isDragging = false;
    }
  });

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

function zoomToPoint(factor, mouseX = 0, mouseY = 0, animate = true) {
  const oldScale = zoomLevel;
  const newScale = Math.min(Math.max(0.5, zoomLevel * factor), 20);
  const actualFactor = newScale / oldScale;

  if (actualFactor === 1) return;

  panX = mouseX - (mouseX - panX) * actualFactor;
  panY = mouseY - (mouseY - panY) * actualFactor;

  zoomLevel = newScale;
  applyTransform(animate);
}

function resetZoom(animate = true) {
  zoomLevel = 1;
  panX = 0;
  panY = 0;
  applyTransform(animate);
}

function applyTransform(animate = true) {
  const canvas = document.getElementById('inspector-canvas');
  const indicator = document.getElementById('zoom-value');
  if (canvas) {
    canvas.style.transition = animate ? 'transform 0.15s ease-out' : 'none';
    canvas.style.transform = `translate(${panX}px, ${panY}px) scale(${zoomLevel})`;
  }
  if (indicator) {
    indicator.textContent = `${Math.round(zoomLevel * 100)}%`;
  }
}

function extractPalette(imgData, logo = {}) {
  const data = imgData.data;
  const totalPixelCount = imgData.width * imgData.height;
  const colorMap = {};

  for (let i = 0; i < data.length; i += 4) {
    const a = data[i + 3];
    if (a < 128) continue;

    const r = data[i], g = data[i + 1], b = data[i + 2];
    const hex = rgbToHex(r, g, b);
    colorMap[hex] = (colorMap[hex] || 0) + 1;
  }

  const allHexes = Object.keys(colorMap);
  const swatchesContainer = document.getElementById('palette-swatches');
  if (!swatchesContainer) return;

  if (allHexes.length === 0) {
    swatchesContainer.innerHTML = '<span style="color:var(--text-muted); font-size:0.8rem;">Нет цветов</span>';
    return;
  }

  const isJpgFormat = Boolean(logo.image && /\.(jpg|jpeg)$/i.test(logo.image));
  const isSmooth = logo.smoothPalette || isJpgFormat || allHexes.length > 32;

  let finalColors = [];

  if (!isSmooth) {
    finalColors = allHexes.sort((a, b) => colorMap[b] - colorMap[a]);
  } else {
    const sortedByFreq = allHexes.sort((a, b) => colorMap[b] - colorMap[a]);
    const maxLimit = logo.maxColors || 10;
    const distanceThreshold = 45;

    const selected = [];
    for (const hex of sortedByFreq) {
      const rgb = hexToRgb(hex);
      if (!rgb) continue;

      const isTooSimilar = selected.some(sHex => {
        const sRgb = hexToRgb(sHex);
        return colorDistance(rgb, sRgb) < distanceThreshold;
      });

      if (!isTooSimilar) {
        selected.push(hex);
        if (selected.length >= maxLimit) break;
      }
    }
    finalColors = selected;
  }

  currentPalette = finalColors;
  currentPaletteCounts = new Array(finalColors.length).fill(0);
  pixelClusterIndices = new Int16Array(totalPixelCount);
  totalVisiblePixels = 0;

  const finalRgbs = finalColors.map(hexToRgb);

  for (let p = 0; p < totalPixelCount; p++) {
    const i = p * 4;
    const a = data[i + 3];

    if (a < 128) {
      pixelClusterIndices[p] = -1;
      continue;
    }

    totalVisiblePixels++;
    const pixelRgb = { r: data[i], g: data[i + 1], b: data[i + 2] };

    let closestIdx = 0;
    let minDist = Infinity;

    for (let c = 0; c < finalRgbs.length; c++) {
      const dist = colorDistance(pixelRgb, finalRgbs[c]);
      if (dist < minDist) {
        minDist = dist;
        closestIdx = c;
      }
    }

    pixelClusterIndices[p] = closestIdx;
    currentPaletteCounts[closestIdx]++;
  }

  swatchesContainer.innerHTML = finalColors.map((hex, idx) => {
    const count = currentPaletteCounts[idx];
    const pct = totalVisiblePixels ? ((count / totalVisiblePixels) * 100).toFixed(1) : 0;
    return `
      <div class="swatch" style="background-color: ${hex};" data-hex="${hex}" data-index="${idx}" title="${hex.toUpperCase()} — ${count.toLocaleString()} px (${pct}%)"></div>
    `;
  }).join('');

  swatchesContainer.querySelectorAll('.swatch').forEach(swatch => {
    swatch.addEventListener('click', () => {
      const hex = swatch.dataset.hex;
      const rgb = hexToRgb(hex);
      if (rgb) updateColorDisplay(rgb.r, rgb.g, rgb.b);
      toggleHighlight(hex);
    });
  });

  updatePaletteStats();
}

function colorDistance(rgb1, rgb2) {
  const dr = rgb1.r - rgb2.r;
  const dg = rgb1.g - rgb2.g;
  const db = rgb1.b - rgb2.b;
  return Math.sqrt(dr * dr + dg * dg + db * db);
}

function toggleHighlight(hex) {
  const lowerHex = hex.toLowerCase();

  if (activeHighlightColors.has(lowerHex)) {
    activeHighlightColors.delete(lowerHex);
  } else {
    activeHighlightColors.add(lowerHex);
  }

  updateSwatchesUI();
  applyMultiHighlight();
  updatePaletteStats();
}

function selectAllPaletteColors() {
  currentPalette.forEach(hex => activeHighlightColors.add(hex.toLowerCase()));
  updateSwatchesUI();
  applyMultiHighlight();
  updatePaletteStats();
}

function deselectAllPaletteColors() {
  activeHighlightColors.clear();
  updateSwatchesUI();
  redrawOriginal();
  updatePaletteStats();
}

function updateSwatchesUI() {
  document.querySelectorAll('.swatch').forEach(s => {
    const hex = s.dataset.hex.toLowerCase();
    s.classList.toggle('highlighted', activeHighlightColors.has(hex));
  });
}

function updatePaletteStats() {
  const statsEl = document.getElementById('palette-stats');
  if (!statsEl) return;

  if (activeHighlightColors.size === 0) {
    statsEl.textContent = `Всего видимых пикселей: ${totalVisiblePixels.toLocaleString()}`;
    return;
  }

  let selectedPixels = 0;
  currentPalette.forEach((hex, idx) => {
    if (activeHighlightColors.has(hex.toLowerCase())) {
      selectedPixels += currentPaletteCounts[idx];
    }
  });

  const pct = totalVisiblePixels ? ((selectedPixels / totalVisiblePixels) * 100).toFixed(1) : 0;
  statsEl.textContent = `Выбрано цветов: ${activeHighlightColors.size} из ${currentPalette.length} | Пикселей: ${selectedPixels.toLocaleString()} (${pct}%)`;
}

function redrawOriginal() {
  const canvas = document.getElementById('inspector-canvas');
  const ctx = canvas.getContext('2d');
  if (originalImageData) ctx.putImageData(originalImageData, 0, 0);
}

function applyMultiHighlight() {
  if (!originalImageData || !pixelClusterIndices) return;

  if (activeHighlightColors.size === 0 || activeHighlightColors.size === currentPalette.length) {
    redrawOriginal();
    return;
  }

  const activeIndices = new Set();
  currentPalette.forEach((hex, idx) => {
    if (activeHighlightColors.has(hex.toLowerCase())) {
      activeIndices.add(idx);
    }
  });

  const canvas = document.getElementById('inspector-canvas');
  const ctx = canvas.getContext('2d');
  const src = originalImageData.data;
  const out = ctx.createImageData(originalImageData.width, originalImageData.height);
  const dst = out.data;
  const totalPixels = originalImageData.width * originalImageData.height;

  for (let p = 0; p < totalPixels; p++) {
    const i = p * 4;
    const clusterIdx = pixelClusterIndices[p];

    if (clusterIdx === -1) {
      dst[i + 3] = 0;
      continue;
    }

    if (activeIndices.has(clusterIdx)) {
      dst[i] = src[i];
      dst[i + 1] = src[i + 1];
      dst[i + 2] = src[i + 2];
      dst[i + 3] = src[i + 3];
    } else {
      const gray = src[i] * 0.3 + src[i + 1] * 0.59 + src[i + 2] * 0.11;
      dst[i] = gray * 0.35;
      dst[i + 1] = gray * 0.35;
      dst[i + 2] = gray * 0.35;
      dst[i + 3] = src[i + 3] * 0.5;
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

  const targetRgb = { r, g, b };
  let matchCount = 0;

  if (currentPalette.length > 0 && pixelClusterIndices) {
    let closestIdx = 0;
    let minDist = Infinity;
    const finalRgbs = currentPalette.map(hexToRgb);

    for (let c = 0; c < finalRgbs.length; c++) {
      const dist = colorDistance(targetRgb, finalRgbs[c]);
      if (dist < minDist) {
        minDist = dist;
        closestIdx = c;
      }
    }
    matchCount = currentPaletteCounts[closestIdx] || 0;
  }

  const pct = totalVisiblePixels ? ((matchCount / totalVisiblePixels) * 100).toFixed(1) : 0;
  document.getElementById('code-count').textContent = `${matchCount.toLocaleString()} px (${pct}%)`;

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

function createCompareModalDOM() {
  if (document.getElementById('compare-modal-overlay')) return;

  const html = `
    <div id="compare-modal-overlay" class="logo-modal-overlay" role="dialog" aria-modal="true" aria-label="Сравнение логотипов">
      <div class="logo-modal compare-modal">
        <button class="modal-close-btn" id="compare-modal-close" aria-label="Закрыть">&times;</button>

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
      e.preventDefault();
      cmpDragging = true;
      cmpHasMoved = false;
      cmpStartX = e.clientX - cmpPanX;
      cmpStartY = e.clientY - cmpPanY;
      stage.style.cursor = 'grabbing';
    });

    stage.addEventListener('touchstart', (e) => {
      if (e.touches.length === 1) {
        cmpDragging = true;
        cmpHasMoved = false;
        cmpStartX = e.touches[0].clientX - cmpPanX;
        cmpStartY = e.touches[0].clientY - cmpPanY;
      } else if (e.touches.length === 2) {
        cmpDragging = false;
        cmpTouchStartDist = Math.hypot(
          e.touches[0].clientX - e.touches[1].clientX,
          e.touches[0].clientY - e.touches[1].clientY
        );
        cmpStartZoom = cmpZoom;
      }
    }, { passive: true });

    stage.addEventListener('touchmove', (e) => {
      if (e.touches.length === 1 && cmpDragging) {
        const currentX = e.touches[0].clientX - cmpStartX;
        const currentY = e.touches[0].clientY - cmpStartY;
        if (Math.abs(currentX - cmpPanX) > 3 || Math.abs(currentY - cmpPanY) > 3) cmpHasMoved = true;
        cmpPanX = currentX;
        cmpPanY = currentY;
        applyCompareTransform();
      } else if (e.touches.length === 2 && cmpTouchStartDist > 0) {
        const currentDist = Math.hypot(
          e.touches[0].clientX - e.touches[1].clientX,
          e.touches[0].clientY - e.touches[1].clientY
        );
        const factor = currentDist / cmpTouchStartDist;
        cmpZoom = Math.min(Math.max(0.5, cmpStartZoom * factor), 20);
        applyCompareTransform();
      }
    }, { passive: true });

    stage.addEventListener('touchend', (e) => {
      if (e.touches.length < 2) cmpTouchStartDist = 0;
      if (e.touches.length === 0) cmpDragging = false;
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

  window.addEventListener('mouseup', () => {
    if (cmpDragging) {
      cmpDragging = false;
      ['cmp-stage-a', 'cmp-stage-b'].forEach(stageId => {
        const s = document.getElementById(stageId);
        if (s) s.style.cursor = 'default';
      });
    }
  });
}

function cmpZoomToPoint(factor, mouseX = 0, mouseY = 0) {
  const oldScale = cmpZoom;
  const newScale = Math.min(Math.max(0.5, cmpZoom * factor), 20);
  const actualFactor = newScale / oldScale;
  if (actualFactor === 1) return;

  cmpPanX = mouseX - (mouseX - cmpPanX) * actualFactor;
  cmpPanY = mouseY - (mouseY - panY) * actualFactor;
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
    if (c) {
      c.style.transition = 'transform 0.15s ease-out';
      c.style.transform = `translate(${cmpPanX}px, ${cmpPanY}px) scale(${cmpZoom})`;
    }
  });
  const indicator = document.getElementById('cmp-zoom-value');
  if (indicator) indicator.textContent = `${Math.round(cmpZoom * 100)}%`;
}

function loadIntoCanvas(logo, canvasId, labelId) {
  const canvas = document.getElementById(canvasId);
  const ctx = canvas.getContext('2d');
  const img = new Image();
  img.crossOrigin = "Anonymous";
  img.src = logo.image;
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
  if (btn) {
    btn.classList.remove('active');
    btn.setAttribute('aria-pressed', 'false');
  }
  const hint = document.getElementById('compare-hint');
  if (hint) hint.style.display = 'none';

  renderLogos();
}