import { EventEmitter } from "node:events";
import type { Anomaly } from "@prisma/client";

// Every event type this app can publish, and the payload shape each one
// carries — module F: "extensibility (new event types/consumers added
// without touching existing producers)." A new event type (e.g. Sprint 3's
// password_reset.requested) is one more entry here, not a redesign. Never
// the raw EventEmitter used directly by a producer/consumer — always
// through publish()/subscribe() below, so the implementation stays
// swappable (a door left open to a broker-backed implementation later if
// this ever runs multiple backend instances, not a need today).
export interface AppEventMap {
  "anomaly.flagged": Anomaly;
}

const emitter = new EventEmitter();
// Multiple SSE connections subscribe to the same event concurrently —
// EventEmitter's default cap (10) is a leak-detection heuristic, not a real
// limit; raised generously rather than silently warning under normal load.
emitter.setMaxListeners(100);

export function publish<TEvent extends keyof AppEventMap>(event: TEvent, payload: AppEventMap[TEvent]): void {
  emitter.emit(event, payload);
}

// Returns an unsubscribe function — every caller (e.g. an SSE connection
// closing) is expected to call it, or the listener leaks for the life of
// the process.
export function subscribe<TEvent extends keyof AppEventMap>(
  event: TEvent,
  handler: (payload: AppEventMap[TEvent]) => void,
): () => void {
  emitter.on(event, handler);
  return () => emitter.off(event, handler);
}
