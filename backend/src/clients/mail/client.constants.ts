import { join } from "node:path";

// Every HTML email (client.templates.ts's renderEmailShell) embeds the logo
// via this cid — nodemailer's standard inline-image mechanism, more
// reliably supported across real email clients than a base64 data URI.
export const LOGO_CID = "posteInsightLogo";

// backend/src/assets/logo/logo-v2.png — the diamond-badge variant (white diamond, yellow border,
// upright logo inside), pre-rotated into the pixels themselves rather than a plain logo + a live
// CSS transform: real email clients (Outlook desktop especially) don't reliably support CSS
// transforms. 2000x2000, square canvas around the diamond. Sourced/exported by hand from the
// app's real logo — no shared package exists between backend and frontend.
export const LOGO_PATH = join(__dirname, "../../assets/logo/logo-v2.png");

// Duplicated by hand from frontend/src/theme/tokens.ts's BRAND_COLORS — named here rather than a
// hex literal loose inside the HTML template string.
export const BRAND_NAVY = "#081d5c";
export const BRAND_YELLOW = "#fdc613";
