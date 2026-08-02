import { env } from "../config/env";

// Shared low-level transport for every BI/ML API call — auth header, status
// check, raw JSON parse. Doesn't know about response shapes; the public
// client functions (biApiClient.ts) validate what comes back against their
// own schema.
export async function fetchFromBiApi(path: string): Promise<unknown> {
  const response = await fetch(`${env.BI_API_BASE_URL}${path}`, {
    headers: { "X-API-Key": env.BI_API_KEY },
  });

  if (!response.ok) {
    throw new Error(`GET ${path} failed: ${response.status} ${response.statusText}`);
  }

  return response.json();
}
