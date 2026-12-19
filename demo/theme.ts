type Theme = 'light' | 'dark';

const STORAGE_KEY = 'demo-theme';

const currentTheme = (): Theme => (document.documentElement.dataset.theme === 'dark' ? 'dark' : 'light');

function applyTheme(button: HTMLButtonElement, theme: Theme): void {
  document.documentElement.dataset.theme = theme;
  const next = theme === 'dark' ? 'light' : 'dark';
  button.textContent = theme === 'dark' ? '☾' : '☀';
  button.title = `Switch to ${next} theme`;
  button.setAttribute('aria-label', button.title);
}

export function mountThemeSwitch(button: HTMLButtonElement): void {
  applyTheme(button, currentTheme());
  button.addEventListener('click', () => {
    const theme: Theme = currentTheme() === 'dark' ? 'light' : 'dark';
    localStorage.setItem(STORAGE_KEY, theme);
    applyTheme(button, theme);
  });
}
