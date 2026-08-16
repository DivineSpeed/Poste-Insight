import type { Response } from "express";

const HEARTBEAT_INTERVAL_MS = 30_000;

export interface SseConnection {
  send(event: string, data: unknown): void;
  close(): void;
}

// Generic SSE connection handling — sets headers, formats events, and keeps the connection alive
// via a periodic heartbeat comment (an idle SSE connection can otherwise time out through a
// browser/proxy). Domain-specific concerns (which event-bus topic, per-user filtering) stay with
// the caller, keeping this reusable for any SSE endpoint rather than anomaly-specific.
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
