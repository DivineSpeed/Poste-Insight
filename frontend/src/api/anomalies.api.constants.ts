export const ANOMALIES_ROUTES = {
  LIST: "/anomalies",
  DETAIL: (id: string) => `/anomalies/${id}`,
  STREAM: "/anomalies/stream",
} as const;
