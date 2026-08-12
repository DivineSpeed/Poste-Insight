import { join } from "node:path";

// Every HTML email (client.templates.ts's renderEmailShell) embeds the logo
// via this cid — nodemailer's standard inline-image mechanism, more
// reliably supported across real email clients than a base64 data URI.
export const LOGO_CID = "posteInsightLogo";

// backend/src/assets/logo/logo-v2.png — the diamond-badge variant (white
// diamond, yellow border, upright logo inside), pre-rotated into the pixels
// themselves rather than a plain logo + a live CSS transform: real email
// clients (Outlook desktop especially) don't reliably support CSS
// transforms, so the rotation has to be baked into the asset instead of
// applied at render time. 2000x2000, square canvas around the diamond.
// Sourced/exported by hand from the app's real logo — no shared package
// exists between backend and frontend (conventions.md), same reasoning as
// REVEAL_PASSWORD's path being duplicated by hand.
export const LOGO_PATH = join(__dirname, "../../assets/logo/logo-v2.png");

// Backend's first-ever use of brand color — duplicated by hand from
// frontend/src/theme/tokens.ts's BRAND_COLORS, itself sourced from the real
// logo asset (conventions.md's Theming section). Named here rather than a
// hex literal loose inside the HTML template string.
export const BRAND_NAVY = "#081d5c";
export const BRAND_YELLOW = "#fdc613";
