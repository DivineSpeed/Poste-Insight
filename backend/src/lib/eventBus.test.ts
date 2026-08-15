import { Prisma } from "@prisma/client";
import { describe, expect, it, vi } from "vitest";
import { publish, subscribe } from "./eventBus";

const sampleAnomaly = {
  id: "anomaly-1",
  officeId: "office-1",
  occurredAt: new Date(),
  anomalyScore: new Prisma.Decimal(0.9),
  details: {},
  description: null,
  severity: null,
  patternInsight: null,
  analysisStatus: "PENDING",
  createdAt: new Date(),
} as const;

describe("publish/subscribe", () => {
  it("delivers a published event to a subscribed handler", () => {
    const handler = vi.fn();
    subscribe("anomaly.flagged", handler);

    publish("anomaly.flagged", sampleAnomaly);

    expect(handler).toHaveBeenCalledWith(sampleAnomaly);
  });

  it("delivers to every subscriber, not just the first", () => {
    const first = vi.fn();
    const second = vi.fn();
    subscribe("anomaly.flagged", first);
    subscribe("anomaly.flagged", second);

    publish("anomaly.flagged", sampleAnomaly);

    expect(first).toHaveBeenCalledWith(sampleAnomaly);
    expect(second).toHaveBeenCalledWith(sampleAnomaly);
  });

  it("stops delivering once the returned unsubscribe function is called", () => {
    const handler = vi.fn();
    const unsubscribe = subscribe("anomaly.flagged", handler);
    unsubscribe();

    publish("anomaly.flagged", sampleAnomaly);

    expect(handler).not.toHaveBeenCalled();
  });

  it("keeps password_reset.requested and notification.created independent of anomaly.flagged and each other", () => {
    const passwordResetHandler = vi.fn();
    const notificationHandler = vi.fn();
    subscribe("password_reset.requested", passwordResetHandler);
    subscribe("notification.created", notificationHandler);

    publish("password_reset.requested", { id: "user-1", email: "a@example.com", fullName: "A" });

    expect(passwordResetHandler).toHaveBeenCalledWith({ id: "user-1", email: "a@example.com", fullName: "A" });
    expect(notificationHandler).not.toHaveBeenCalled();
  });
});
