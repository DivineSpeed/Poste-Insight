export interface RetryOptions {
  retries?: number;
  delayMs?: number;
  onRetry?: (attempt: number, retries: number, error: unknown) => void;
}

// Retry-with-backoff for a startup operation that can lose a transient race
// against a dependency not being ready yet (e.g. Postgres mid-init on a
// cold `docker compose up`) — see adminBootstrap.service.ts and
// index.ts's Office sync call for the two current callers, and
// changelog.md for why this exists. docker-compose.yml's Postgres
// healthcheck covers the fresh-`up` ordering case; this covers what that
// can't — Postgres restarting or blipping while the backend is already
// running, or the backend container being restarted alone.
export async function withRetry<T>(fn: () => Promise<T>, options: RetryOptions = {}): Promise<T> {
  const { retries = 10, delayMs = 2000, onRetry } = options;

  for (let attempt = 1; attempt <= retries; attempt++) {
    try {
      return await fn();
    } catch (error) {
      if (attempt === retries) {
        throw error;
      }
      onRetry?.(attempt, retries, error);
      await new Promise((resolve) => setTimeout(resolve, delayMs));
    }
  }

  // Unreachable when retries >= 1 (the only sensible input) — satisfies
  // TypeScript's control-flow analysis, which can't prove the loop above
  // always returns or throws for an arbitrary `retries`.
  throw new Error("withRetry: retries must be >= 1");
}
