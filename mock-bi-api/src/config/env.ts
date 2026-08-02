import "dotenv/config";
import { z } from "zod";

const envSchema = z.object({
  PORT: z.coerce.number().default(4100),
  // Shared with the backend's BI_API_KEY (docker-compose.yml passes the same
  // value to both) — this is "our side" simulating both ends of the API
  // boundary described in API-CONTRACT.md.
  BI_API_KEY: z.string().min(1),
});

export const env = envSchema.parse(process.env);
