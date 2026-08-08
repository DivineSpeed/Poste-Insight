import type { Anomaly } from "@prisma/client";
import { beforeEach, describe, expect, it, vi } from "vitest";
import * as llmClient from "../../clients/llm/client";
import { subscribe } from "../../lib/eventBus";
import { prisma } from "../../lib/prisma";
import { resetDatabase } from "../../test/resetDatabase";
import { syncOfficesFromBiApi } from "../office/office.service";
import { upsertAnomalies } from "./anomaly.service";
import { analyzeAnomaly } from "./anomalyAnalysis.service";

// Same reasoning as clients/llm/client.test.ts: no always-on LLM backend
// exists in this stack (ollama is opt-in), so the client is mocked here
// too — this test is about analyzeAnomaly's own logic (prompt content,
// schema validation of the model's response, DB update, event publish),
// not about actually reaching a model.
vi.mock("../../clients/llm/client", async () => {
  const actual = await vi.importActual<typeof llmClient>("../../clients/llm/client");
  return { ...actual, generateChatCompletion: vi.fn() };
});

async function getAnomaly(id: string): Promise<Anomaly> {
  return prisma.anomaly.findUniqueOrThrow({ where: { id } });
}

beforeEach(async () => {
  await resetDatabase();
  await syncOfficesFromBiApi();
  vi.mocked(llmClient.generateChatCompletion).mockReset();
});

describe("analyzeAnomaly", () => {
  it("fills description/severity/patternInsight, marks COMPLETED, and publishes anomaly.flagged", async () => {
    await upsertAnomalies([
      { id: "anm-1", occurredAt: "2026-01-05", officeId: "bureau-001", anomalyScore: 0.7, details: { amount: 500 } },
    ]);
    vi.mocked(llmClient.generateChatCompletion).mockResolvedValue(
      JSON.stringify({ description: "Retrait inhabituel", severity: "HIGH", patternInsight: null }),
    );

    const published = vi.fn();
    subscribe("anomaly.flagged", published);

    await analyzeAnomaly(await getAnomaly("anm-1"));

    const updated = await getAnomaly("anm-1");
    expect(updated.description).toBe("Retrait inhabituel");
    expect(updated.severity).toBe("HIGH");
    expect(updated.patternInsight).toBeNull();
    expect(updated.analysisStatus).toBe("COMPLETED");
    expect(published).toHaveBeenCalledWith(expect.objectContaining({ id: "anm-1", severity: "HIGH" }));
  });

  it("leaves the row PENDING and does not publish when the LLM call fails", async () => {
    await upsertAnomalies([{ id: "anm-2", occurredAt: "2026-01-05", officeId: "bureau-001", anomalyScore: 0.7, details: {} }]);
    vi.mocked(llmClient.generateChatCompletion).mockRejectedValue(new Error("network error"));

    const published = vi.fn();
    subscribe("anomaly.flagged", published);

    await analyzeAnomaly(await getAnomaly("anm-2"));

    const untouched = await getAnomaly("anm-2");
    expect(untouched.analysisStatus).toBe("PENDING");
    expect(untouched.description).toBeNull();
    expect(published).not.toHaveBeenCalled();
  });

  it("leaves the row PENDING when the model's response doesn't match the expected JSON contract", async () => {
    await upsertAnomalies([{ id: "anm-3", occurredAt: "2026-01-05", officeId: "bureau-001", anomalyScore: 0.7, details: {} }]);
    vi.mocked(llmClient.generateChatCompletion).mockResolvedValue(JSON.stringify({ not: "the expected shape" }));

    await analyzeAnomaly(await getAnomaly("anm-3"));

    const untouched = await getAnomaly("anm-3");
    expect(untouched.analysisStatus).toBe("PENDING");
  });

  it("never includes anomalyScore in the prompt sent to the model", async () => {
    await upsertAnomalies([
      { id: "anm-4", occurredAt: "2026-01-05", officeId: "bureau-001", anomalyScore: 0.87654, details: {} },
    ]);
    vi.mocked(llmClient.generateChatCompletion).mockResolvedValue(
      JSON.stringify({ description: "x", severity: "LOW", patternInsight: null }),
    );

    await analyzeAnomaly(await getAnomaly("anm-4"));

    const [{ messages }] = vi.mocked(llmClient.generateChatCompletion).mock.calls[0];
    const promptText = messages.map((message) => message.content).join("\n");
    expect(promptText).not.toContain("0.87654");
    expect(promptText).not.toContain("anomalyScore");
  });

  it("includes only completed anomalies from the same office within the last 30 days as pattern history", async () => {
    await upsertAnomalies([
      { id: "anm-target", occurredAt: "2026-01-31", officeId: "bureau-001", anomalyScore: 0.7, details: {} },
      { id: "anm-in-window", occurredAt: "2026-01-10", officeId: "bureau-001", anomalyScore: 0.7, details: { note: "in-window" } },
      { id: "anm-too-old", occurredAt: "2025-11-01", officeId: "bureau-001", anomalyScore: 0.7, details: { note: "too-old" } },
      { id: "anm-other-office", occurredAt: "2026-01-15", officeId: "bureau-002", anomalyScore: 0.7, details: { note: "other-office" } },
      { id: "anm-still-pending", occurredAt: "2026-01-20", officeId: "bureau-001", anomalyScore: 0.7, details: { note: "still-pending" } },
    ]);
    await prisma.anomaly.updateMany({
      where: { id: { in: ["anm-in-window", "anm-too-old", "anm-other-office"] } },
      data: { analysisStatus: "COMPLETED" },
    });
    vi.mocked(llmClient.generateChatCompletion).mockResolvedValue(
      JSON.stringify({ description: "x", severity: "LOW", patternInsight: null }),
    );

    await analyzeAnomaly(await getAnomaly("anm-target"));

    const [{ messages }] = vi.mocked(llmClient.generateChatCompletion).mock.calls[0];
    const promptText = messages.map((message) => message.content).join("\n");
    expect(promptText).toContain("in-window");
    expect(promptText).not.toContain("too-old");
    expect(promptText).not.toContain("other-office");
    expect(promptText).not.toContain("still-pending");
  });
});
