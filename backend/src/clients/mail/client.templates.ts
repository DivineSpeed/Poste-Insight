// User-facing copy, so it follows the project's French-only scope
// (implementation-plan.md's i18n row) even though it's backend-generated —
// these are emails sent to real office managers/admins, not internal
// strings, and the frontend's react-i18next layer doesn't reach here.

export function accountCreatedTemplate(input: {
  fullName: string;
  email: string;
  password: string;
}): { subject: string; text: string } {
  return {
    subject: "Votre compte Poste Insight a été créé",
    text: [
      `Bonjour ${input.fullName},`,
      "",
      "Un compte Poste Insight a été créé pour vous. Voici vos identifiants de connexion :",
      "",
      `Email : ${input.email}`,
      `Mot de passe temporaire : ${input.password}`,
      "",
      "Merci de vous connecter et de conserver ce mot de passe en lieu sûr.",
      "",
      "L'équipe Poste Insight",
    ].join("\n"),
  };
}

export function passwordResetTemplate(input: { fullName: string; password: string }): {
  subject: string;
  text: string;
} {
  return {
    subject: "Votre mot de passe Poste Insight a été réinitialisé",
    text: [
      `Bonjour ${input.fullName},`,
      "",
      "Votre mot de passe Poste Insight a été réinitialisé par un administrateur.",
      "",
      `Nouveau mot de passe temporaire : ${input.password}`,
      "",
      "Merci de vous connecter et de conserver ce mot de passe en lieu sûr.",
      "",
      "L'équipe Poste Insight",
    ].join("\n"),
  };
}
