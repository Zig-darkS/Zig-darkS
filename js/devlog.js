document.addEventListener('DOMContentLoaded', () => {
  initDevlog();
});

let allPosts = [];
let activeTag = 'All';

async function initDevlog() {
  const feedContainer = document.getElementById('devlog-feed');
  if (!feedContainer) return;

  try {
    const res = await fetch('data/devlog.json');
    allPosts = await res.json();
    renderFilters();
    renderPosts();
  } catch (e) {
    feedContainer.innerHTML = '<p style="color: var(--text-muted)">Не удалось загрузить записи девлога.</p>';
  }
}

// Генерация кнопок фильтрации на основе доступных тегов
function renderFilters() {
  const filterContainer = document.getElementById('filter-bar');
  if (!filterContainer) return;

  const tagsSet = new Set(['All']);
  allPosts.forEach(post => post.tags.forEach(t => tagsSet.add(t)));

  filterContainer.innerHTML = Array.from(tagsSet).map(tag => `
    <button class="filter-btn ${tag === activeTag ? 'active' : ''}" data-tag="${tag}">
      ${tag === 'All' ? 'Все посты' : tag}
    </button>
  `).join('');

  filterContainer.querySelectorAll('.filter-btn').forEach(btn => {
    btn.addEventListener('click', () => {
      activeTag = btn.dataset.tag;
      renderFilters();
      renderPosts();
    });
  });
}

// Рендер постов с учетом выпадающего фильтра
function renderPosts() {
  const feedContainer = document.getElementById('devlog-feed');
  
  const filtered = activeTag === 'All' 
    ? allPosts 
    : allPosts.filter(p => p.tags.includes(activeTag));

  if (filtered.length === 0) {
    feedContainer.innerHTML = '<p style="color: var(--text-muted); text-align: center; padding: 40px 0;">Записей с таким тегом пока нет.</p>';
    return;
  }

  feedContainer.innerHTML = filtered.map(post => `
    <article class="card devlog-post">
      <div class="card-inner">
        <div>
          <div class="post-meta">
            <span>📅 ${post.date}</span>
            <span class="post-author">@${post.author}</span>
          </div>
          <h2 class="post-title">${post.title}</h2>
          <p class="post-text">${post.content}</p>
        </div>
        <div class="tags">
          ${post.tags.map(t => `<span class="tag-pill">${t}</span>`).join('')}
        </div>
      </div>
    </article>
  `).join('');
}