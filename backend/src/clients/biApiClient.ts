import { BI_API_ENDPOINTS } from "./biApiClient.constants";
import { fetchFromBiApi } from "./biApiClient.http";
import { officesResponseSchema, type Office } from "./biApiClient.schemas";

export async function getOffices(): Promise<Office[]> {
  const data = await fetchFromBiApi(BI_API_ENDPOINTS.OFFICES);
  return officesResponseSchema.parse(data);
}
