// User-facing copy, so it follows the project's French-only scope
// (implementation-plan.md's i18n row) even though it's backend-generated —
// these are emails sent to real office managers/admins, not internal
// strings, and the frontend's react-i18next layer doesn't reach here.

import { BRAND_NAVY, BRAND_YELLOW, LOGO_CID } from "./client.constants";

// The branded shell every HTML email renders inside — table-based markup
// and inline styles throughout, not the app's own CSS Modules/flexbox
// approach: real email clients (Outlook chief among them) strip <style>
// tags and don't reliably support modern layout CSS, so this deliberately
// doesn't reuse frontend styling conventions.
//
// The logo's own artwork (strokes + wordmark) is navy — v1 placed it
// directly on the navy header and made everything but the two yellow
// diamonds disappear. Fixed with the same diamond-badge motif
// AuthPageLayout.module.css's .logoBadge uses on the frontend (white
// diamond, yellow border, upright logo inside) — but as a pre-rotated
// static asset (client.constants.ts's LOGO_PATH), not the frontend's live
// CSS transform: real email clients (Outlook desktop especially) don't
// reliably support CSS transforms, so the rotation has to already be baked
// into the image's own pixels. No extra white-plate wrapper needed around
// it (unlike the v1/v2 plain-logo attempts) — the asset already carries its
// own contrast framing.
//
// Header background — two layers, same recipe AppSidebar.module.css's
// .sider uses (a faint repeating diamond lattice over a depth gradient),
// but literal hex/rgba values throughout, not var()/color-mix(): neither
// is reliably supported in email HTML, and no build step processes this
// template either.
//
// Diamond lattice (topmost, listed first): AppSidebar.module.css's own
// texture — two crossed repeating-linear-gradients, 45deg/-45deg,
// transparent up to 20px then a thin line — same on-brand diamond shape
// as the signature motif, tiled as a texture instead of a single marker.
// Line alpha is 0.09, not .sider's own verbatim 0.04 — 0.04 confirmed
// genuinely invisible at email-preview scale, the same "nearly invisible
// at the old value" problem this app's sidebar redesign already hit once
// with its hover/active state alphas, fixed there with the same roughly-2x
// bump this reuses rather than picking a new number from scratch.
//
// Depth gradient (listed last, so it sits *underneath* the lattice): the
// same depth AuthPageLayout.module.css's brand panel gradient has
// (--brand-navy blended 14% toward white / 18% toward black — this file's
// own hex computation of that exact recipe). Must be last: CSS stacks
// background-image layers with the first one on top, and this gradient is
// fully opaque across its whole area (no transparency in any of its three
// hex stops) — listed first, it silently hides every layer behind it
// regardless of that layer's own alpha, which is exactly what happened on
// the first pass here (the lattice was correct and present in the actual
// HTML the whole time, just fully covered).
//
// background-color stays the BRAND_NAVY solid fallback for a client that
// ignores background-image entirely (Outlook desktop) — never a visual
// regression, just a flatter look there.
// CSS stacks background-image layers with the first one on top, closest to
// the viewer — the depth gradient is fully opaque across its whole area
// (no transparency anywhere in its three hex stops), so it has to be last,
// underneath the two diamond-lattice layers, or it hides them completely
// regardless of their own alpha. (Got this backwards on the first pass —
// the alpha bump above did nothing because the layer was never visible in
// the first place, not because 0.09 was still too faint.)
const HEADER_BACKGROUND = [
  "repeating-linear-gradient(45deg, transparent, transparent 20px, rgba(255,255,255,0.04) 20px, rgba(255,255,255,0.04) 22px)",
  "repeating-linear-gradient(-45deg, transparent, transparent 20px, rgba(255,255,255,0.04) 20px, rgba(255,255,255,0.04) 22px)",
  `linear-gradient(135deg, #2b3d73 0%, ${BRAND_NAVY} 55%, #07184b 100%)`,
].join(", ");

function renderEmailShell(bodyHtml: string): string {
  return `<!DOCTYPE html>
<html lang="fr">
  <body style="margin:0;padding:0;background-color:#eef0f5;font-family:Arial, Helvetica, sans-serif;">
    <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background-color:#eef0f5;padding:40px 0;">
      <tr>
        <td align="center">
          <table role="presentation" width="480" cellpadding="0" cellspacing="0" style="background-color:#ffffff;border-radius:6px;overflow:hidden;">
            <tr>
              <td style="background-color:${BRAND_YELLOW};height:6px;line-height:6px;font-size:0;">&nbsp;</td>
            </tr>
            <tr>
              <td style="background-color:${BRAND_NAVY};background-image:${HEADER_BACKGROUND};padding:28px 24px;text-align:center;">
                <img src="cid:${LOGO_CID}" width="130" height="130" alt="La Poste Tunisienne" style="display:block;margin:0 auto 10px;" />
                <span style="color:#ffffff;font-size:19px;font-weight:bold;letter-spacing:1.5px;">POSTE INSIGHT</span>
              </td>
            </tr>
            <tr>
              <td style="padding:36px 28px;color:#1f1f1f;font-size:15px;line-height:1.6;">
                ${bodyHtml}
              </td>
            </tr>
            <tr>
              <td style="padding:20px 28px;background-color:#f7f7f9;border-top:1px solid #ececec;color:#8c8c8c;font-size:12px;text-align:center;line-height:1.6;">
                Ceci est un message automatique, merci de ne pas y répondre.<br />
                La Poste Tunisienne — Poste Insight
              </td>
            </tr>
          </table>
        </td>
      </tr>
    </table>
  </body>
</html>`;
}

// A styled CTA button plus the raw link as a fallback line underneath — a
// client that blocks the button styling or the image still leaves the
// recipient a working link to click or copy.
function renderRevealButton(revealUrl: string, buttonLabel: string): string {
  return `<p style="text-align:center;margin:28px 0;">
                  <a href="${revealUrl}" style="background-color:${BRAND_YELLOW};color:${BRAND_NAVY};text-decoration:none;font-weight:bold;font-size:15px;letter-spacing:0.3px;padding:14px 32px;border-radius:5px;display:inline-block;">${buttonLabel}</a>
                </p>
                <p style="font-size:13px;color:#595959;">Si le bouton ne fonctionne pas, copiez ce lien dans votre navigateur :<br /><a href="${revealUrl}" style="color:${BRAND_NAVY};">${revealUrl}</a></p>`;
}

export function accountCreatedTemplate(input: { fullName: string; revealUrl: string }): {
  subject: string;
  text: string;
  html: string;
} {
  const subject = "Votre compte Poste Insight a été créé";
  return {
    subject,
    text: [
      `Bonjour ${input.fullName},`,
      "",
      "Un compte Poste Insight a été créé pour vous. Cliquez sur le lien ci-dessous pour définir votre mot de passe :",
      "",
      input.revealUrl,
      "",
      "Ce lien est à usage unique et expire prochainement.",
      "",
      "L'équipe Poste Insight",
    ].join("\n"),
    html: renderEmailShell(`<p>Bonjour ${input.fullName},</p>
                <p>Un compte Poste Insight a été créé pour vous. Cliquez sur le bouton ci-dessous pour définir votre mot de passe :</p>
                ${renderRevealButton(input.revealUrl, "Définir mon mot de passe")}
                <p style="font-size:13px;color:#595959;">Ce lien est à usage unique et expire prochainement.</p>
                <p>L'équipe Poste Insight</p>`),
  };
}

export function passwordResetTemplate(input: { fullName: string; revealUrl: string }): {
  subject: string;
  text: string;
  html: string;
} {
  const subject = "Votre mot de passe Poste Insight a été réinitialisé";
  return {
    subject,
    text: [
      `Bonjour ${input.fullName},`,
      "",
      "Un administrateur a demandé la réinitialisation de votre mot de passe Poste Insight. Cliquez sur le lien ci-dessous pour obtenir votre nouveau mot de passe :",
      "",
      input.revealUrl,
      "",
      "Ce lien est à usage unique et expire prochainement.",
      "",
      "L'équipe Poste Insight",
    ].join("\n"),
    html: renderEmailShell(`<p>Bonjour ${input.fullName},</p>
                <p>Un administrateur a demandé la réinitialisation de votre mot de passe Poste Insight. Cliquez sur le bouton ci-dessous pour obtenir votre nouveau mot de passe :</p>
                ${renderRevealButton(input.revealUrl, "Obtenir mon nouveau mot de passe")}
                <p style="font-size:13px;color:#595959;">Ce lien est à usage unique et expire prochainement.</p>
                <p>L'équipe Poste Insight</p>`),
  };
}
