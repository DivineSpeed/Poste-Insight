import { useEffect, useRef } from "react";
import { getApiUrl } from "../api/http";

// Generic SSE subscription — module F's live-delivery mechanism (Anomaly
// Alerts today, Sprint 3's Notification bell later), mirroring the same
// "build the transport generic, let the caller own the event-specific
// handling" split backend's lib/sse.ts already applies. withCredentials:
// true is required since frontend/backend run on different ports
// (VITE_API_BASE_URL is cross-origin, not same-origin) — without it the
// JWT cookie wouldn't be sent, unlike apiRequest's fetch calls which set
// credentials: "include" explicitly for the same reason.
//
// onMessage is kept in a ref rather than the effect's dependency array —
// a caller passing a fresh inline callback every render would otherwise
// tear down and recreate the EventSource connection on every render too.
// The ref itself is updated in its own effect (not during render, which
// react-hooks/refs correctly flags as unsafe) — a no-dependency-array
// effect that runs after every render, same as React's own docs recommend
// for "always call the latest callback" patterns.
export function useSse<T>(path: string, eventName: string, onMessage: (data: T) => void): void {
  const onMessageRef = useRef(onMessage);
  useEffect(() => {
    onMessageRef.current = onMessage;
  });

  useEffect(() => {
    const source = new EventSource(getApiUrl(path), { withCredentials: true });

    const handleEvent = (event: MessageEvent<string>) => {
      onMessageRef.current(JSON.parse(event.data) as T);
    };
    source.addEventListener(eventName, handleEvent);

    return () => {
      source.removeEventListener(eventName, handleEvent);
      source.close();
    };
  }, [path, eventName]);
}
