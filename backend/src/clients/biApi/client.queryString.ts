// First real second/third caller of query-string building (getKpis,
// getAnomalies) — getOffices() never needed one, so this earns its own file
// only now (conventions.md: "helper functions get their own file... once a
// second real caller needs the same logic").
export function buildQueryString(params: Record<string, string | undefined>): string {
  const searchParams = new URLSearchParams();
  for (const [key, value] of Object.entries(params)) {
    if (value !== undefined) {
      searchParams.set(key, value);
    }
  }
  const query = searchParams.toString();
  return query ? `?${query}` : "";
}
