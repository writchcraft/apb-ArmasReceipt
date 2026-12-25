// Applies the saved theme. Loaded before the page is drawn, so a dark page
// never flashes white. Without a saved choice, the CSS follows the system.
(() => {
  const KEY = 'armas-receipt.theme';
  const root = document.documentElement;

  function apply(theme) {
    if (theme === 'light' || theme === 'dark') root.dataset.theme = theme;
    else delete root.dataset.theme;
  }

  function load() {
    try {
      return localStorage.getItem(KEY);
    } catch {
      return null; // storage is blocked: follow the system
    }
  }

  function save(theme) {
    try {
      if (theme === 'system') localStorage.removeItem(KEY);
      else localStorage.setItem(KEY, theme);
    } catch { /* storage is blocked: the choice lasts until the page closes */ }
  }

  apply(load());

  document.addEventListener('DOMContentLoaded', () => {
    const select = document.getElementById('theme');
    const showChoice = () => { select.value = root.dataset.theme ?? 'system'; };
    showChoice();
    select.addEventListener('change', () => {
      apply(select.value);
      save(select.value);
    });
    // Keep other open tabs the same.
    window.addEventListener('storage', (event) => {
      if (event.key !== KEY && event.key !== null) return;
      apply(load());
      showChoice();
    });
  });
})();
