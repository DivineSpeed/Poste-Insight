import { describe, expect, it } from "vitest";
import { resolvePagination } from "./pagination";

describe("resolvePagination", () => {
  it("defaults page to 1 and pageSize to 20 when neither is given", () => {
    expect(resolvePagination({})).toEqual({ page: 1, pageSize: 20, skip: 0, take: 20 });
  });

  it("computes skip from page and pageSize", () => {
    expect(resolvePagination({ page: 3, pageSize: 10 })).toEqual({ page: 3, pageSize: 10, skip: 20, take: 10 });
  });

  it("caps pageSize at 100 even when a larger value is requested", () => {
    expect(resolvePagination({ pageSize: 500 })).toMatchObject({ pageSize: 100, take: 100 });
  });

  it("falls back to the default for a non-positive page or pageSize", () => {
    expect(resolvePagination({ page: 0, pageSize: -5 })).toEqual({ page: 1, pageSize: 20, skip: 0, take: 20 });
  });
});
