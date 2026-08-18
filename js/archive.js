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

function renderProjects() {
  const container = document.getElementById('projects-grid');
  
  const filtered = activeStatus === 'all'
    ? allProjects
    : allProjects.filter(p => p.status === activeStatus);

  if (filtered.length === 0) {
    container.innerHTML = '<p style="color: var(--text-muted); text-align: center; grid-column: 1/-1; padding: 40px 0;">Проектов с таким статусом пока нет.</p>';
    return;
  }

  container.innerHTML = filtered.map(p => `
    <article class="card">
      <div class="card-inner">
        <div>
          <span class="project-status" data-status="${p.status}">${p.statusLabel}</span>
          <h2 class="project-title">${p.title}</h2>
          <div class="project-info-meta">
            <span>📅 ${p.year}</span>
            <span>⚙️ ${p.engine}</span>
            <span>🎮 ${p.genre}</span>
          </div>
          <p style="color: var(--text-main); margin-bottom: 12px; font-weight: 500;">${p.summary}</p>
          
          <div class="project-section">
            <div class="project-section-title">Что успели сделать:</div>
            <div class="project-section-text">${p.whatMade}</div>
          </div>
          
          <div class="project-section">
            <div class="project-section-title">Статус / Причина:</div>
            <div class="project-section-text">${p.whyAbandoned}</div>
          </div>
        </div>

        <div class="tags">
          ${p.tags.map(t => `<span>${t}</span>`).join('')}
        </div>
      </div>
    </article>
  `).join('');
}