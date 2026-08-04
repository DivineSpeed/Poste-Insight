import type { ErrorCode } from "../api/errorCodes.generated";

type Translate = (key: string) => string;

// Every ErrorCode has a matching fr.json errors.<CODE> entry, so this is a
// plain lookup — no fallback logic needed. See conventions.md.
export function getErrorMessage(code: ErrorCode, t: Translate): string {
  return t(`errors.${code}`);
}
