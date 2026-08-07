export type Granularity = "daily" | "monthly" | "yearly";

// Maps a YYYY-MM-DD date onto the start of its containing bucket, for
// aggregating the generator's daily-granularity static data up to
// monthly/yearly on request (module J: "daily is the base generated
// granularity... monthly/yearly views served by aggregating... at request
// time").
export function getBucketStart(dateStr: string, granularity: Granularity): string {
  if (granularity === "daily") {
    return dateStr;
  }
  const [year, month] = dateStr.split("-");
  return granularity === "monthly" ? `${year}-${month}-01` : `${year}-01-01`;
}
