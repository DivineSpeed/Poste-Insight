import { getBucketStart, type Granularity } from "./periodBucket";

export interface KpiRow {
  period_start: string;
  bureau_id: string;
  clients_count: number;
  ops_count: number;
  revenue: number;
  avg_wait_time_min: number | null;
  avg_processing_time_min: number | null;
  parcel_volume: number;
  avg_parcel_delay_days: number | null;
  delayed_parcel_count: number;
  active_agents_count: number;
  complaints_count: number | null;
}

function average(values: number[]): number | null {
  if (values.length === 0) {
    return null;
  }
  return Math.round((values.reduce((sum, v) => sum + v, 0) / values.length) * 100) / 100;
}

// Groups the generator's daily rows up to the requested bucket
// (monthly/yearly). Counts/revenue sum across the bucket; time-style
// averages (wait/processing/parcel-delay) average only their non-null days,
// staying null if every day in the bucket was null (preserves the
// zero-activity-day / untracked-office null rules through aggregation
// instead of treating null as 0).
export function aggregateKpiRows(rows: KpiRow[], granularity: Granularity): KpiRow[] {
  if (granularity === "daily") {
    return rows;
  }

  const buckets = new Map<string, KpiRow[]>();
  for (const row of rows) {
    const bucketStart = getBucketStart(row.period_start, granularity);
    const key = `${row.bureau_id}|${bucketStart}`;
    const bucketRows = buckets.get(key) ?? [];
    bucketRows.push(row);
    buckets.set(key, bucketRows);
  }

  const aggregated: KpiRow[] = [];
  for (const [key, bucketRows] of buckets) {
    const [bureauId] = key.split("|");
    const bucketStart = getBucketStart(bucketRows[0].period_start, granularity);
    const complaintsValues = bucketRows.map((r) => r.complaints_count).filter((v): v is number => v !== null);

    aggregated.push({
      period_start: bucketStart,
      bureau_id: bureauId,
      clients_count: bucketRows.reduce((sum, r) => sum + r.clients_count, 0),
      ops_count: bucketRows.reduce((sum, r) => sum + r.ops_count, 0),
      revenue: Math.round(bucketRows.reduce((sum, r) => sum + r.revenue, 0) * 100) / 100,
      avg_wait_time_min: average(bucketRows.map((r) => r.avg_wait_time_min).filter((v): v is number => v !== null)),
      avg_processing_time_min: average(bucketRows.map((r) => r.avg_processing_time_min).filter((v): v is number => v !== null)),
      parcel_volume: bucketRows.reduce((sum, r) => sum + r.parcel_volume, 0),
      avg_parcel_delay_days: average(bucketRows.map((r) => r.avg_parcel_delay_days).filter((v): v is number => v !== null)),
      delayed_parcel_count: bucketRows.reduce((sum, r) => sum + r.delayed_parcel_count, 0),
      active_agents_count: Math.round(average(bucketRows.map((r) => r.active_agents_count)) ?? 0),
      complaints_count: complaintsValues.length > 0 ? complaintsValues.reduce((sum, v) => sum + v, 0) : null,
    });
  }

  return aggregated;
}
