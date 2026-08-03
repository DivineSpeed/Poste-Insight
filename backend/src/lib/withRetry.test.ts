import { describe, expect, it, vi } from "vitest";
import { withRetry } from "./withRetry";

describe("withRetry", () => {
  it("returns the result on the first successful attempt", async () => {
    const fn = vi.fn().mockResolvedValue("ok");

    const result = await withRetry(fn, { delayMs: 1 });

    expect(result).toBe("ok");
    expect(fn).toHaveBeenCalledTimes(1);
  });

  it("retries after a failure and returns once it succeeds", async () => {
    const fn = vi
      .fn()
      .mockRejectedValueOnce(new Error("not ready"))
      .mockRejectedValueOnce(new Error("still not ready"))
      .mockResolvedValueOnce("ok");

    const result = await withRetry(fn, { retries: 5, delayMs: 1 });

    expect(result).toBe("ok");
    expect(fn).toHaveBeenCalledTimes(3);
  });

  it("throws the last error once retries are exhausted", async () => {
    const fn = vi.fn().mockRejectedValue(new Error("never ready"));

    await expect(withRetry(fn, { retries: 3, delayMs: 1 })).rejects.toThrow("never ready");
    expect(fn).toHaveBeenCalledTimes(3);
  });

  it("calls onRetry with the attempt number for each failed attempt", async () => {
    const fn = vi
      .fn()
      .mockRejectedValueOnce(new Error("fail once"))
      .mockResolvedValueOnce("ok");
    const onRetry = vi.fn();

    await withRetry(fn, { retries: 5, delayMs: 1, onRetry });

    expect(onRetry).toHaveBeenCalledTimes(1);
    expect(onRetry).toHaveBeenCalledWith(1, 5, expect.any(Error));
  });
});
