import { THEME_DEFINITIONS } from './profileCustomization';

/**
 * Safely applies the active visual theme token to the document root and mobile
 * theme-color meta tag. No-op when executed in non-browser environments (Node tests).
 */
export function applyDocumentTheme(themeId: string, themeColorHex?: string): void {
  if (typeof document === 'undefined') return;

  const fallback = THEME_DEFINITIONS[0];
  const resolved = THEME_DEFINITIONS.find((t) => t.id === themeId) ?? fallback;

  document.documentElement.dataset.theme = resolved.id;

  const metaColor = themeColorHex ?? resolved.themeColorHex;
  const metaThemeEl = document.querySelector('meta[name="theme-color"]');
  if (metaThemeEl && metaColor) {
    metaThemeEl.setAttribute('content', metaColor);
  }
}
