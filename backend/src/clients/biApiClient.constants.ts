// Endpoint paths from API-CONTRACT.md — never inline a path string into a
// fetch call, here or anywhere else (see conventions.md's Centralized
// values table).
//
// The path value itself is the coworker's fixed, literal vocabulary
// (`/bureaus`, never renamed — see API-CONTRACT.md's Terminology note), but
// the object *key* follows our own naming (Naming section: our code always
// maps this to "office").
export const BI_API_ENDPOINTS = {
  OFFICES: "/bureaus",
  KPIS: "/kpis",
  PREDICTIONS: "/predictions",
  ANOMALIES: "/anomalies",
} as const;
