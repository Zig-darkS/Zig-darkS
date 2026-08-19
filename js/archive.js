document.addEventListener('DOMContentLoaded', () => {
  initArchive();
});

let allProjects = [];
let activeStatus = 'all';

async function initArchive() {
  const container = document.getElementById('projects-grid');
  if (!container) return;

  try {
    const res = await fetch('data/projects.json');
    allProjects = await res.json();
    renderFilters();
    renderProjects();
  } catch (e) {
    container.innerHTML = '<p style="color: var(--text-muted)">Не удалось загрузить архив проектов.</p>';
  }
}

function renderFilters() {
  const filterContainer = document.getElementById('archive-filters');
  if (!filterContainer) return;

  const statuses = [
    { key: 'all', label: 'Все' },
    { key: 'active', label: '🟢 Активные' },
    { key: 'prototype', label: '🟡 Прототипы' },
    { key: 'abandoned', label: '⚫ Заброшенные' },
    { key: 'idea', label: '🔵 Идеи' }
  ];

  filterContainer.innerHTML = statuses.map(st => `
    <button class="archive-filter-btn ${st.key === activeStatus ? 'active' : ''}" data-status="${st.key}">
      ${st.label}
    </button>
  `).join('');

  filterContainer.querySelectorAll('.archive-filter-btn').forEach(btn => {
    btn.addEventListener('click', () => {
      activeStatus = btn.dataset.status;
      renderFilters();
      renderProjects();
    });
  });
}

// Собирает строку мета-инфо (год/движок/жанр) только из непустых полей
function buildMetaHtml(p) {
  const items = [];
  if (p.year) items.push(`<span>📅 ${p.year}</span>`);
  if (p.engine) items.push(`<span>⚙️ ${p.engine}</span>`);
  if (p.genre) items.push(`<span>🎮 ${p.genre}</span>`);
  return items.length ? `<div class="project-info-meta">${items.join('')}</div>` : '';
}

function buildSectionHtml(title, text) {
  if (!text) return '';
  return `
    <div class="project-section">
      <div class="project-section-title">${title}</div>
      <div class="project-section-text">${text}</div>
    </div>
  `;
}

function renderProjects() {
  const container = document.getElementById('projects-grid');

  const filtered = activeStatus === 'all'
    ? allProjects
    : allProjects.filter(p => p.status === activeStatus);

  if (filtered.length === 0) {
    container.innerHTML = '<p style="color: var(--text-muted); text-align: center; grid-column: 1/-1; padding: 40px 0;">Проектов с таким статусом пока нет.</p>';
    return;
  }

  container.innerHTML = filtered.map(p => {
    const statusHtml = p.status
      ? `<span class="project-status" data-status="${p.status}">${p.statusLabel || ''}</span>`
      : '';

    const summaryHtml = p.summary
      ? `<p style="color: var(--text-main); margin-bottom: 12px; font-weight: 500;">${p.summary}</p>`
      : '';

    const sectionsHtml =
      buildSectionHtml('Что успели сделать:', p.whatMade) +
      buildSectionHtml('Статус / Причина:', p.whyAbandoned);

    const tagsHtml = (p.tags && p.tags.length)
      ? `<div class="tags">${p.tags.map(t => `<span>${t}</span>`).join('')}</div>`
      : '';

    return `
      <article class="card">
        <div class="card-inner">
          <div>
            ${statusHtml}
            <h2 class="project-title">${p.title || 'Без названия'}</h2>
            ${buildMetaHtml(p)}
            ${summaryHtml}
            ${sectionsHtml}
          </div>
          ${tagsHtml}
        </div>
      </article>
    `;
  }).join('');
}
