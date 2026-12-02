export type Theme = "light" | "dark";

export const THEME_STORAGE_KEY = "ct-theme";
export const THEME_EVENT = "ct:theme";

// Runs before the first paint, so a saved theme never flashes the other one.
export const THEME_SCRIPT = `try{var t=localStorage.getItem("${THEME_STORAGE_KEY}");if(t==="light"||t==="dark")document.documentElement.dataset.theme=t}catch(e){}`;

// The theme on screen: the saved choice, otherwise the system preference.
export function currentTheme(): Theme {
  const chosen = document.documentElement.dataset.theme;
  if (chosen === "light" || chosen === "dark") return chosen;
  return window.matchMedia("(prefers-color-scheme: dark)").matches ? "dark" : "light";
}

export function applyTheme(theme: Theme): void {
  document.documentElement.dataset.theme = theme;
  try {
    localStorage.setItem(THEME_STORAGE_KEY, theme);
  } catch {
    // Private browsing can refuse storage; the choice then lasts until reload.
  }
  window.dispatchEvent(new Event(THEME_EVENT));
}
