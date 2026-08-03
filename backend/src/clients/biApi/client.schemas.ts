import { z } from "zod";

// The id here IS the Office primary key (see conventions.md's Naming
// section: Office.id and Anomaly.id are the BI/ML side's own external ids,
// not locally generated).
export const officeSchema = z.object({
  id: z.string(),
  name: z.string(),
  region: z.string().nullable(),
});

export const officesResponseSchema = z.array(officeSchema);

export type Office = z.infer<typeof officeSchema>;
