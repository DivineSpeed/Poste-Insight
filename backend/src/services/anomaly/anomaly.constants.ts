// modules.md module H: anomaly_score pre-filter, "e.g. below ~0.5, discard
// entirely — never shown, never analyzed" — an illustrative "e.g.", not a
// documented tunable, so a plain constant, not an env var. (The rolling
// refresh window lives in config/env.ts's ANOMALY_ROLLING_WINDOW_DAYS
// instead — deliberately env-configurable, for the same reason
// KPI_BACKFILL_DAYS/KPI_ROLLING_WINDOW_DAYS are.)
export const ANOMALY_SCORE_CUTOFF = 0.5;

// The rolling window module I's pattern-insight looks back over for a given
// office's prior anomalies (anomalyAnalysis.prompts.ts, anomalyAnalysis.
// service.ts) — matches modules.md's "rolling 30-day window" for pattern
// detection. A plain constant, not env-configurable, same reasoning as
// ANOMALY_SCORE_CUTOFF above (an illustrative figure, not a documented
// tunable).
export const PATTERN_HISTORY_WINDOW_DAYS = 30;
