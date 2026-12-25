export type Theme = "light" | "dark";

const THEME_KEY = "code-map-theme";

export const readTheme = (): Theme => {
  try {
    return localStorage.getItem(THEME_KEY) === "light" ? "light" : "dark";
  } catch {
    return "dark";
  }
};

export const saveTheme = (theme: string): void => {
  try {
    localStorage.setItem(THEME_KEY, theme);
  } catch {
    return;
  }
};
