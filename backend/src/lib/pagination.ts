export const DEFAULT_PAGE_SIZE = 20;
export const MAX_PAGE_SIZE = 100;

export interface PaginationParams {
  page?: number;
  pageSize?: number;
}

export interface ResolvedPagination {
  page: number;
  pageSize: number;
  skip: number;
  take: number;
}

// Every paginated list endpoint (Users, Anomalies, ...) resolves page/
// pageSize the same way — a positive page defaulting to 1, a positive
// pageSize defaulting to DEFAULT_PAGE_SIZE and capped at MAX_PAGE_SIZE —
// rather than each service re-deriving the same ternary.
export function resolvePagination(params: PaginationParams): ResolvedPagination {
  const page = params.page && params.page > 0 ? params.page : 1;
  const pageSize = Math.min(params.pageSize && params.pageSize > 0 ? params.pageSize : DEFAULT_PAGE_SIZE, MAX_PAGE_SIZE);
  return { page, pageSize, skip: (page - 1) * pageSize, take: pageSize };
}
