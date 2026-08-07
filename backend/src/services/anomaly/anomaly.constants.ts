// modules.md module H: anomaly_score pre-filter, "e.g. below ~0.5, discard
// entirely — never shown, never analyzed" — an illustrative "e.g.", not a
// documented tunable, so a plain constant, not an env var. (The rolling
// refresh window lives in config/env.ts's ANOMALY_ROLLING_WINDOW_DAYS
// instead — deliberately env-configurable, for the same reason
// KPI_BACKFILL_DAYS/KPI_ROLLING_WINDOW_DAYS are.)
export const ANOMALY_SCORE_CUTOFF = 0.5;
