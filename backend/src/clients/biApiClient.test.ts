import { describe, expect, it } from "vitest";
import { getOffices } from "./biApiClient";
import { fetchFromBiApi } from "./biApiClient.http";

// Runs against the real mock-bi-api service (reachable on the Docker
// network as configured by BI_API_BASE_URL) rather than a mocked fetch —
// proves the client actually speaks the real contract, headers included.
describe("getOffices", () => {
  it("fetches and validates the real /bureaus response from mock-bi-api", async () => {
    const offices = await getOffices();

    expect(offices).toHaveLength(100);
    expect(offices[0]).toMatchObject({
      id: expect.any(String),
      name: expect.any(String),
    });
    expect(offices.some((office) => office.region === null)).toBe(true);
  });
});

describe("fetchFromBiApi", () => {
  it("throws on a non-OK response", async () => {
    await expect(fetchFromBiApi("/this-path-does-not-exist")).rejects.toThrow(/failed: 404/);
  });
});
