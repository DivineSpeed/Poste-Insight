// Endpoint paths from API-CONTRACT.md — never inline a path string into a fetch call.
//
// The path value itself is the coworker's fixed, literal vocabulary (`/bureaus`, never renamed),
// but the object *key* follows our own naming (our code always maps this to "office").
export const BI_API_ENDPOINTS = {
  OFFICES: "/bureaus",
  KPIS: "/kpis",
  PREDICTIONS: "/predictions",
  ANOMALIES: "/anomalies",
} as const;
