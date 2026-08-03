import { BI_API_ENDPOINTS } from "./client.constants";
import { fetchFromBiApi } from "./client.http";
import { officesResponseSchema, type Office } from "./client.schemas";

export async function getOffices(): Promise<Office[]> {
  const data = await fetchFromBiApi(BI_API_ENDPOINTS.OFFICES);
  return officesResponseSchema.parse(data);
}
