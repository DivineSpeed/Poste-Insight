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
