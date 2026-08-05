import { OFFICE_ROUTES } from "./offices.api.constants";
import { apiRequest } from "./http";

export interface Office {
  id: string;
  name: string;
  region: string | null;
}

export async function listOffices(): Promise<Office[]> {
  const { offices } = await apiRequest<{ offices: Office[] }>(OFFICE_ROUTES.LIST);
  return offices;
}
