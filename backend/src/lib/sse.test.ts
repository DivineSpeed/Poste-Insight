import type { Response } from "express";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { openSseConnection } from "./sse";

// Returns the mock fns alongside the cast Response — asserting directly on
// these (rather than via `res.write`, typed against Express's own Response
// interface) avoids @typescript-eslint/unbound-method, which otherwise
// flags a bare method reference pulled off a typed interface as an
// unintentional-`this`-scoping risk.
function createMockResponse() {
  const mocks = {
    writeHead: vi.fn(),
    flushHeaders: vi.fn(),
    write: vi.fn(),
    end: vi.fn(),
  };
  return { res: mocks as unknown as Response, mocks };
}

beforeEach(() => {
  vi.useFakeTimers();
});

afterEach(() => {
  vi.useRealTimers();
});

describe("openSseConnection", () => {
  it("sets the SSE headers and flushes them immediately", () => {
    const { res, mocks } = createMockResponse();

    openSseConnection(res);

    expect(mocks.writeHead).toHaveBeenCalledWith(200, {
      "Content-Type": "text/event-stream",
      "Cache-Control": "no-cache",
      Connection: "keep-alive",
    });
    expect(mocks.flushHeaders).toHaveBeenCalled();
  });

  it("send() writes a formatted SSE event", () => {
    const { res, mocks } = createMockResponse();
    const connection = openSseConnection(res);

    connection.send("anomaly.flagged", { id: "anomaly-1" });

    expect(mocks.write).toHaveBeenCalledWith('event: anomaly.flagged\ndata: {"id":"anomaly-1"}\n\n');
  });

  it("writes a periodic heartbeat comment while open", () => {
    const { res, mocks } = createMockResponse();
    openSseConnection(res);

    vi.advanceTimersByTime(30_000);

    expect(mocks.write).toHaveBeenCalledWith(": heartbeat\n\n");
  });

  it("close() ends the response and stops the heartbeat", () => {
    const { res, mocks } = createMockResponse();
    const connection = openSseConnection(res);

    connection.close();
    vi.advanceTimersByTime(60_000);

    expect(mocks.end).toHaveBeenCalled();
    expect(mocks.write).not.toHaveBeenCalledWith(": heartbeat\n\n");
  });
});
