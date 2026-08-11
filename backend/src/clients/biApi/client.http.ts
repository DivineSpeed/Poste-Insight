import { env } from "../../config/env";

// Distinguishes "the BI/ML API itself is the problem" (unreachable, or
// responded with an error status) from an unrelated failure elsewhere in a
// caller's own request (e.g. a DB error mid-upsert) — US-17's manual
// trigger (dataRefresh.service.ts) catches specifically this type to decide
// BI_API_UNREACHABLE vs letting anything else fall through to the generic
// INTERNAL_ERROR path (conventions.md's Error handling section).
export class BiApiUnreachableError extends Error {}

// Shared low-level transport for every BI/ML API call — auth header, status
// check, raw JSON parse. Doesn't know about response shapes; the public
// client functions (client.ts) validate what comes back against their own
// schema.
export async function fetchFromBiApi(path: string): Promise<unknown> {
  let response: Response;
  try {
    response = await fetch(`${env.BI_API_BASE_URL}${path}`, {
      headers: { "X-API-Key": env.BI_API_KEY },
    });
  } catch (error) {
    throw new BiApiUnreachableError(`GET ${path} failed: network error`, { cause: error });
  }

  if (!response.ok) {
    throw new BiApiUnreachableError(`GET ${path} failed: ${response.status} ${response.statusText}`);
  }

  return response.json();
}
