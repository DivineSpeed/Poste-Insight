import { BORDER_RADIUS, BRAND_COLORS, NEUTRAL_COLORS, ON_DARK_COLORS, SHADOWS, SPACING, TRANSITIONS } from "./tokens";

// Exposes every theme/tokens.ts value as a CSS custom property so CSS
// Modules can reference it (e.g. `background-color: var(--brand-yellow);`,
// `padding: var(--space-lg);`) without a second, hand-typed copy —
// tokens.ts stays the one edited source, this just makes it reachable from
// plain CSS too. One `--<prefix>-<key>` property per token-object entry,
// kebab-cased from the camelCase key.
function setProperties(prefix: string, tokens: Record<string, string>): void {
  for (const [key, value] of Object.entries(tokens)) {
    const kebabKey = key.replace(/[A-Z]/g, (letter) => `-${letter.toLowerCase()}`);
    const name = prefix ? `--${prefix}-${kebabKey}` : `--${kebabKey}`;
    document.documentElement.style.setProperty(name, value);
  }
}

export function applyCssVariables(): void {
  setProperties("brand", BRAND_COLORS);
  // NEUTRAL_COLORS's keys (surfacePage, borderSubtle, textMuted, ...) are
  // already self-describing — no added prefix, so CSS reads var(--surface-page)
  // rather than a redundant var(--neutral-surface-page).
  setProperties("", NEUTRAL_COLORS);
  setProperties("on-dark", ON_DARK_COLORS);
  setProperties("shadow", SHADOWS);
  setProperties("space", SPACING);
  setProperties("transition", TRANSITIONS);
  document.documentElement.style.setProperty("--radius", `${BORDER_RADIUS}px`);
}
