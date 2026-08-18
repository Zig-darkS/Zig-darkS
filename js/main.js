document.addEventListener('DOMContentLoaded', () => {
  initSoundToggle();
  loadStats();
  initEasterEgg();
});

// Переключатель звука
function initSoundToggle() {
  const btn = document.getElementById('sound-toggle');
  let soundEnabled = localStorage.getItem('sound_enabled') === 'true';

  const updateBtn = () => {
    btn.textContent = soundEnabled ? '🔊 SOUND: ON' : '🔇 SOUND: OFF';
    btn.style.borderColor = soundEnabled ? 'var(--accent-primary)' : 'var(--border-color)';
  };

  btn.addEventListener('click', () => {
    soundEnabled = !soundEnabled;
    localStorage.setItem('sound_enabled', soundEnabled);
    updateBtn();
  });

  updateBtn();
}

// Загрузка статистики из JSON
async function loadStats() {
  const container = document.getElementById('stats-container');
  if (!container) return;

  try {
    const res = await fetch('data/stats.json');
    const data = await res.json();

    container.innerHTML = `
      <div class="stat-box"><span class="stat-number">${data.projects_started}</span><span class="stat-label">Начато проектов</span></div>
      <div class="stat-box"><span class="stat-number">${data.projects_finished}</span><span class="stat-label">Завершено</span></div>
      <div class="stat-box"><span class="stat-number">${data.projects_abandoned}</span><span class="stat-label">Заброшено</span></div>
      <div class="stat-box"><span class="stat-number">${data.prototypes}</span><span class="stat-label">Прототипов</span></div>
      <div class="stat-box"><span class="stat-number">${data.null_pointer_exceptions}+</span><span class="stat-label">NullReferenceException</span></div>
    `;
  } catch (e) {
    container.innerHTML = '<p style="color: var(--text-muted)">Статистика временно недоступна</p>';
  }
}

// Простая пасхалка: клик по логотипу
function initEasterEgg() {
  const logo = document.querySelector('.logo');
  let clicks = 0;

  logo.addEventListener('click', (e) => {
    clicks++;
    if (clicks === 5) {
      e.preventDefault();
      alert('🎮 Секретный режим Zig darkS™ активирован! (Пока ничего не произошло, но вы молодец)');
      clicks = 0;
    }
  });
}