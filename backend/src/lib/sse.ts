import type { Response } from "express";

const HEARTBEAT_INTERVAL_MS = 30_000;

export interface SseConnection {
  send(event: string, data: unknown): void;
  close(): void;
}

// Generic SSE connection handling — sets the required headers, formats
// events, and keeps the connection alive with a periodic heartbeat comment
// (an SSE connection can otherwise idle-timeout through a browser/proxy
// during a quiet period with no real events). Domain-specific concerns
// (which event-bus topic to subscribe to, per-user filtering) belong to the
// caller (e.g. anomaly.controller.ts's subscribeToLiveUpdates) — this stays
// reusable for any future SSE endpoint (module F's Notification delivery,
// Sprint 3's US-16) rather than being anomaly-specific, even though today's
// only caller is Anomaly Alerts.
export function openSseConnection(res: Response): SseConnection {
  res.writeHead(200, {
    "Content-Type": "text/event-stream",
    "Cache-Control": "no-cache",
    Connection: "keep-alive",
  });
  res.flushHeaders();

  const heartbeat = setInterval(() => {
    res.write(": heartbeat\n\n");
  }, HEARTBEAT_INTERVAL_MS);

  return {
    send(event, data) {
      res.write(`event: ${event}\ndata: ${JSON.stringify(data)}\n\n`);
    },
    close() {
      clearInterval(heartbeat);
      res.end();
    },
  };
}
