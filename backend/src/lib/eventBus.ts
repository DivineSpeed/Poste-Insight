import { EventEmitter } from "node:events";
import type { Anomaly, Notification } from "@prisma/client";

// The subset of User a password_reset.requested Notification's message actually needs — not the
// full Prisma User (no reason to carry passwordHash/sessionVersion through the bus).
export interface PasswordResetRequestedPayload {
  id: string;
  email: string;
  fullName: string;
}

// Every event this app can publish, and the payload shape each one carries — a new event type is
// just one more entry here. Always go through publish()/subscribe() below, never the raw
// EventEmitter directly, so the implementation stays swappable (e.g. broker-backed) later.
export interface AppEventMap {
  "anomaly.flagged": Anomaly;
  "password_reset.requested": PasswordResetRequestedPayload;
  // Published once a Notification row is actually persisted — the one signal the SSE
  // notification stream subscribes to, separate from the raw anomaly.flagged/
  // password_reset.requested events that trigger it.
  "notification.created": Notification;
}

const emitter = new EventEmitter();
// Multiple SSE connections subscribe concurrently — EventEmitter's default cap (10) is a
// leak-detection heuristic, raised generously here rather than warning under normal load.
emitter.setMaxListeners(100);

export function publish<TEvent extends keyof AppEventMap>(event: TEvent, payload: AppEventMap[TEvent]): void {
  emitter.emit(event, payload);
}

// Returns an unsubscribe function — every caller is expected to call it, or the listener leaks
// for the life of the process.
export function subscribe<TEvent extends keyof AppEventMap>(
  event: TEvent,
  handler: (payload: AppEventMap[TEvent]) => void,
): () => void {
  emitter.on(event, handler);
  return () => emitter.off(event, handler);
}
