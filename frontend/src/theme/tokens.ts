// La Poste Tunisienne's real brand colors, sourced from the actual logo
// asset (src/assets/logo/logo.svg) — not guessed/estimated. Navy feeds
// AntD's own colorPrimary token (antdTheme.ts); yellow deliberately does
// NOT feed any AntD semantic token (colorWarning/colorSuccess/etc.) — using
// it there would conflate "this is our brand" with "this specific data
// means caution," which is a real UX confusion, not just a style nitpick.
// Import BRAND_COLORS.yellow directly wherever something is deliberately a
// brand accent instead (header, logo, active-nav indicator).
//
// #fdc613 is light and saturated — always pair it with dark (navy) text/
// icons on top, never white. White-on-yellow fails WCAG contrast.
export const BRAND_COLORS = {
  navy: "#081d5c",
  yellow: "#fdc613",
} as const;

// Everything below is *derived* from BRAND_COLORS.navy via sRGB linear
// blending — the same math CSS's own color-mix(in srgb, ...) performs
// (LoginPage.module.css already uses that function inline for its
// gradient; this is the same technique, precomputed once here instead of
// retyped per consuming file) — never a second, independently hand-picked
// color scale. Precomputed to real hex rather than left as literal
// color-mix() strings because antdTheme.ts's ThemeConfig needs actual
// color values, not CSS functions, for AntD's own token system.
export const NEUTRAL_COLORS = {
  /** color-mix(in srgb, navy 4%, white 96%) — the app's own page
   * background, distinct from card white, so an elevated surfaceCard panel
   * actually reads as elevated. */
  surfacePage: "#f5f6f8",
  surfaceCard: "#ffffff",
  /** color-mix(in srgb, navy 12%, white 88%) */
  borderSubtle: "#e1e4eb",
  /** color-mix(in srgb, navy 65%, white 35%) */
  textSecondary: "#5e6c95",
  /** color-mix(in srgb, navy 45%, white 55%) */
  textMuted: "#9099b6",
  /** color-mix(in srgb, navy 6%, white 94%) — one step darker than
   * surfacePage, for row/item hover states (e.g. UsersListPage's Table). */
  hoverTint: "#f0f1f5",
} as const;

// AntD's own token, not a second hand-typed radius — Phase 2's card/panel
// treatments (UsersListPage, etc.) reference this too, via --radius
// (cssVariables.ts), so a plain CSS Module can match AntD's own component
// corners exactly instead of guessing the same "10" by eye.
export const BORDER_RADIUS = 10;

// The navy sidebar's own on-dark subset — same derivation, blended toward
// white instead of navy drifting toward black, so inactive icons/labels
// stay legible without a second, unrelated dark palette.
export const ON_DARK_COLORS = {
  text: "#ffffff",
  /** color-mix(in srgb, white 65%, navy 35%) — inactive nav icons/labels. */
  textMuted: "#a9b0c6",
  hoverBg: "rgba(255, 255, 255, 0.09)",
  activeBg: "rgba(255, 255, 255, 0.14)",
} as const;

// Two tiers only — a small one for hover/row states, and one reusing
// LoginPage.module.css's own .logoBadge shadow recipe verbatim for
// elevated panels, so the app has one continuous shadow language instead
// of a second one invented for this pass.
export const SHADOWS = {
  sm: "0 1px 2px rgba(8, 29, 92, 0.06)",
  lg: "0 20px 45px rgba(0, 0, 0, 0.25)",
} as const;

// Names the spacing values already in ad hoc use across the app
// (AppShell.module.css's content padding, LoginPage.module.css's panel
// padding) instead of each new page re-guessing its own number.
export const SPACING = {
  xs: "8px",
  sm: "16px",
  md: "24px",
  lg: "32px",
  xl: "48px",
} as const;

export const TRANSITIONS = {
  fast: "150ms ease",
} as const;

// Self-hosted (frontend/src/assets/fonts/, loaded via theme/fonts.css) —
// no CDN, same "nothing external" posture already applied to
// Mailpit/Ollama/mock-bi-api. Falls back to the platform's own UI font
// stack if the woff2 files fail to load for any reason.
export const FONT_FAMILY = '"IBM Plex Sans", -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif';
