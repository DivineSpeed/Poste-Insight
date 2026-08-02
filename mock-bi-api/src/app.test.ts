import request from "supertest";
import { describe, expect, it } from "vitest";
import { createApp } from "./app";

const app = createApp();

describe("GET /bureaus", () => {
  it("rejects a request with no X-API-Key", async () => {
    const response = await request(app).get("/bureaus");
    expect(response.status).toBe(401);
  });

  it("rejects a request with the wrong X-API-Key", async () => {
    const response = await request(app).get("/bureaus").set("X-API-Key", "wrong-key");
    expect(response.status).toBe(401);
  });

  it("returns all 100 offices with a valid X-API-Key", async () => {
    const response = await request(app).get("/bureaus").set("X-API-Key", process.env.BI_API_KEY ?? "");

    expect(response.status).toBe(200);
    expect(response.body).toHaveLength(100);
    expect(response.body[0]).toMatchObject({ id: expect.any(String), name: expect.any(String) });
  });
});

describe("GET /health", () => {
  it("doesn't require an API key", async () => {
    const response = await request(app).get("/health");

    expect(response.status).toBe(200);
    expect(response.body).toEqual({ status: "ok" });
  });
});
