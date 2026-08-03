// Applied at every write and lookup point (login, user creation,
// password-reset lookup, the bootstrap Admin seed) so two different
// casings of the same address never end up treated as different accounts.
export function normalizeEmail(email: string): string {
  return email.trim().toLowerCase();
}
