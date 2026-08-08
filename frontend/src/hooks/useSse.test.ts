import { renderHook } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { MockEventSource } from "../test/mockEventSource";
import { useSse } from "./useSse";

beforeEach(() => {
  MockEventSource.instances = [];
  vi.stubGlobal("EventSource", MockEventSource);
});

afterEach(() => {
  vi.unstubAllGlobals();
});

describe("useSse", () => {
  it("opens an EventSource with withCredentials and the given path", () => {
    renderHook(() => useSse("/anomalies/stream", "anomaly.flagged", vi.fn()));

    expect(MockEventSource.instances).toHaveLength(1);
    expect(MockEventSource.instances[0].withCredentials).toBe(true);
    expect(MockEventSource.instances[0].url).toContain("/anomalies/stream");
  });

  it("calls onMessage with the parsed event data", () => {
    const onMessage = vi.fn();
    renderHook(() => useSse("/anomalies/stream", "anomaly.flagged", onMessage));

    MockEventSource.instances[0].emit("anomaly.flagged", { id: "anm-1" });

    expect(onMessage).toHaveBeenCalledWith({ id: "anm-1" });
  });

  it("ignores events under a different event name", () => {
    const onMessage = vi.fn();
    renderHook(() => useSse("/anomalies/stream", "anomaly.flagged", onMessage));

    MockEventSource.instances[0].emit("some.other.event", { id: "anm-1" });

    expect(onMessage).not.toHaveBeenCalled();
  });

  it("always calls the latest onMessage, even without re-subscribing", () => {
    const first = vi.fn();
    const second = vi.fn();
    const { rerender } = renderHook(({ onMessage }) => useSse("/anomalies/stream", "anomaly.flagged", onMessage), {
      initialProps: { onMessage: first },
    });

    rerender({ onMessage: second });
    MockEventSource.instances[0].emit("anomaly.flagged", { id: "anm-1" });

    expect(MockEventSource.instances).toHaveLength(1);
    expect(first).not.toHaveBeenCalled();
    expect(second).toHaveBeenCalledWith({ id: "anm-1" });
  });

  it("closes the connection on unmount", () => {
    const { unmount } = renderHook(() => useSse("/anomalies/stream", "anomaly.flagged", vi.fn()));

    unmount();

    expect(MockEventSource.instances[0].closed).toBe(true);
  });
});
