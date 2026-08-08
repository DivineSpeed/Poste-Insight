// jsdom doesn't implement EventSource at all — a real gap, shared here
// since a second real caller now needs it (useSse.test.ts,
// AnomaliesListPage.test.tsx) — same "extract once a second caller needs
// it" rule as everywhere else in this codebase, not living in
// setupTests.ts since not every test needs it, only ones touching SSE.
export class MockEventSource {
  static instances: MockEventSource[] = [];
  readonly url: string;
  readonly withCredentials: boolean;
  private readonly listeners = new Map<string, ((event: MessageEvent<string>) => void)[]>();
  closed = false;

  constructor(url: string, options?: EventSourceInit) {
    this.url = url;
    this.withCredentials = options?.withCredentials ?? false;
    MockEventSource.instances.push(this);
  }

  addEventListener(type: string, listener: (event: MessageEvent<string>) => void): void {
    const list = this.listeners.get(type) ?? [];
    list.push(listener);
    this.listeners.set(type, list);
  }

  removeEventListener(type: string, listener: (event: MessageEvent<string>) => void): void {
    const list = this.listeners.get(type) ?? [];
    this.listeners.set(
      type,
      list.filter((existing) => existing !== listener),
    );
  }

  close(): void {
    this.closed = true;
  }

  emit(type: string, data: unknown): void {
    const list = this.listeners.get(type) ?? [];
    for (const listener of list) {
      listener({ data: JSON.stringify(data) } as MessageEvent<string>);
    }
  }
}
