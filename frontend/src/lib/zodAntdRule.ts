import type { ZodIssue, ZodObject, ZodRawShape } from "zod";

type Translate = (key: string) => string;

// Generated schemas (frontend/src/api/schemas/*.generated.ts) are copied
// verbatim from the backend and never hand-edited, so Zod's own
// issue.message is always English ("Invalid email") — not usable directly
// in a French-only app. Maps by issue *code* to an i18n key instead, and
// only covers the validators actually used in these schemas (.email(),
// .min()) — not a generic Zod-error-translation system. See
// conventions.md's Ant Design form conventions section.
export function zodIssueMessage(issue: ZodIssue, t: Translate): string {
  switch (issue.code) {
    case "invalid_string":
      return issue.validation === "email" ? t("validation.email") : t("validation.invalid");
    case "too_small":
      return issue.type === "string" && issue.minimum === 1
        ? t("validation.required")
        : t("validation.tooShort");
    case "invalid_type":
      return t("validation.required");
    default:
      return t("validation.invalid");
  }
}

// One Form.Item `rules` entry that validates a single field against its
// slice of a generated Zod object schema. Per-field (not whole-object-on-
// submit) so it integrates with AntD's own validation triggers (blur,
// submit) the normal way. Pair with a plain { required: true } rule for
// AntD's required-asterisk UI — this validator is still what actually
// determines pass/fail, the asterisk is a separate AntD-native affordance.
export function zodFieldRule<Shape extends ZodRawShape>(
  schema: ZodObject<Shape>,
  fieldName: keyof Shape & string,
  t: Translate,
) {
  return {
    // Explicit Promise.resolve()/reject(), matching AntD's own documented
    // validator contract exactly — a synchronous throw / implicit
    // `undefined` return left fields stuck in "is-validating" forever
    // (rc-field-form's internal runner didn't treat it as resolved), caught
    // by LoginPage.test.tsx actually rendering and interacting with a real
    // AntD Form, not by typecheck/lint.
    validator: (_: unknown, value: unknown) => {
      const result = schema.shape[fieldName].safeParse(value);
      return result.success
        ? Promise.resolve()
        : Promise.reject(new Error(zodIssueMessage(result.error.issues[0], t)));
    },
  };
}
