import { useQuery } from "@tanstack/react-query";
import { useMemo } from "react";
import { useTranslation } from "react-i18next";
import * as officesApi from "../api/offices.api";
import type { Office } from "../api/offices.api";

export const OFFICES_QUERY_KEY = ["offices", "list"];

// Offices barely ever change (see office.service.ts's own sync-once
// reasoning) — a plain list query, no filters/pagination needed at the
// API layer even at real (1000+ office) scale.
export function useOfficesList() {
  return useQuery({
    queryKey: OFFICES_QUERY_KEY,
    queryFn: officesApi.listOffices,
  });
}

export interface OfficeRegionGroup {
  region: string | null;
  label: string;
  offices: Office[];
}

// Region-grouping for the office picker is computed here, client-side, over
// the flat list above — not a second backend endpoint shaped around one
// picker's UI (see conventions.md/changelog.md). Trivial even at 1000+ rows.
// `region: null` (an office not yet categorized — API-CONTRACT.md's
// documented nullable case) gets its own explicit "Uncategorized" bucket,
// sorted last, rather than being silently dropped.
export function useOfficesGroupedByRegion(): { data: OfficeRegionGroup[]; isLoading: boolean } {
  const { t } = useTranslation();
  const { data: offices, isLoading } = useOfficesList();

  const data = useMemo(() => {
    if (!offices) {
      return [];
    }
    const groups = new Map<string | null, Office[]>();
    for (const office of offices) {
      const bucket = groups.get(office.region) ?? [];
      bucket.push(office);
      groups.set(office.region, bucket);
    }

    const named = [...groups.entries()]
      .filter((entry): entry is [string, Office[]] => entry[0] !== null)
      .sort(([a], [b]) => a.localeCompare(b))
      .map(([region, regionOffices]) => ({ region, label: region, offices: regionOffices }));

    const uncategorized = groups.get(null);
    return uncategorized ? [...named, { region: null, label: t("offices.uncategorized"), offices: uncategorized }] : named;
  }, [offices, t]);

  return { data, isLoading };
}

// id -> name lookup, shared by anywhere a row/detail view needs to display
// an office by its id (UsersListPage's table, UserDetailDrawer's profile
// view) instead of each building its own Map over the same list query.
export function useOfficeNameById(): Map<string, string> {
  const { data: offices } = useOfficesList();
  return useMemo(() => new Map((offices ?? []).map((office) => [office.id, office.name])), [offices]);
}
