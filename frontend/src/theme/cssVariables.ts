import { BRAND_COLORS } from "./tokens";

// Exposes BRAND_COLORS as CSS custom properties so CSS Modules can
// reference brand colors (e.g. `background-color: var(--brand-yellow);`)
// without a second, hand-typed copy of the hex values — tokens.ts stays
// the one edited source, this just makes it reachable from plain CSS too.
export function applyCssVariables(): void {
  document.documentElement.style.setProperty("--brand-navy", BRAND_COLORS.navy);
  document.documentElement.style.setProperty("--brand-yellow", BRAND_COLORS.yellow);
}
