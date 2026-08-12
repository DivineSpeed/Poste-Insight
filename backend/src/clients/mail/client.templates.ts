// User-facing copy, so it follows the project's French-only scope
// (implementation-plan.md's i18n row) even though it's backend-generated —
// these are emails sent to real office managers/admins, not internal
// strings, and the frontend's react-i18next layer doesn't reach here.

export function accountCreatedTemplate(input: { fullName: string; revealUrl: string }): {
  subject: string;
  text: string;
} {
  return {
    subject: "Votre compte Poste Insight a été créé",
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
  };
}

export function passwordResetTemplate(input: { fullName: string; revealUrl: string }): {
  subject: string;
  text: string;
} {
  return {
    subject: "Votre mot de passe Poste Insight a été réinitialisé",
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
  };
}
