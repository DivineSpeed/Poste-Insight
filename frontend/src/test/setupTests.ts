import { cleanup } from "@testing-library/react";
import { afterEach } from "vitest";
import "@testing-library/jest-dom/vitest";

// vitest.config.ts doesn't set test.globals, so @testing-library/react's
// automatic afterEach(cleanup) (which checks for a *global* afterEach)
// never registers — real gap, only surfaced now that a test file
// (LoginPage.test.tsx) calls render() more than once and needs DOM/form
// state actually reset between cases.
afterEach(() => {
  cleanup();
});

// jsdom doesn't implement window.matchMedia — Ant Design's grid/responsive
// system (Row/Col, used internally by Form.Item) calls it on mount. Real
// gap, hit the first time a real AntD Form was rendered in a test
// (LoginPage.test.tsx), not specific to that one component — belongs in
// shared setup so every future component test benefits.
if (typeof window !== "undefined" && !window.matchMedia) {
  window.matchMedia = (query: string): MediaQueryList =>
    ({
      matches: false,
      media: query,
      onchange: null,
      addListener: () => undefined,
      removeListener: () => undefined,
      addEventListener: () => undefined,
      removeEventListener: () => undefined,
      dispatchEvent: () => false,
    }) as MediaQueryList;
}

// jsdom doesn't implement pseudo-element computed styles
// (getComputedStyle(el, "::-webkit-scrollbar")) — AntD's Table, via
// rc-util's getScrollBarSize, calls it on mount to measure scrollbar
// width. Real gap, hit the first time a real AntD Table was rendered in a
// test (UsersListPage.test.tsx) — same "fix once in shared setup" pattern
// as the matchMedia gap above, rather than letting it print console noise
// for every future table test. Dropping the pseudo-element argument falls
// back to a real (jsdom-supported) computed style, which is all
// getScrollBarSize actually needs a non-throwing return value for.
if (typeof window !== "undefined") {
  const originalGetComputedStyle = window.getComputedStyle.bind(window);
  window.getComputedStyle = (elt: Element) => originalGetComputedStyle(elt);
}
