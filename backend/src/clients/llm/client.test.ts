import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { env } from "../../config/env";
import { generateChatCompletion } from "./client";

// Unlike biApi's client (mock-bi-api is always up, part of the default
// `docker compose up`) or mail's client (Mailpit likewise always up), the
// LLM backend is genuinely not always available in this stack — `ollama`
// sits behind the opt-in `local-llm` Compose profile specifically because
// its image/model pull is heavy, and a hosted provider needs a real paid/
// free-tier API key not present in a test environment. So this is the one
// client test in the codebase that mocks `fetch` rather than hitting a real
// running dependency — see conventions.md's Testing section.
const fetchMock = vi.fn();

beforeEach(() => {
  vi.stubGlobal("fetch", fetchMock);
});

afterEach(() => {
  vi.unstubAllGlobals();
  fetchMock.mockReset();
});

function mockOkResponse(content: string) {
  fetchMock.mockResolvedValueOnce({
    ok: true,
    json: () => Promise.resolve({ choices: [{ message: { content } }] }),
  });
}

describe("generateChatCompletion", () => {
  it("posts the OpenAI-compatible chat-completions shape and returns the first choice's content", async () => {
    mockOkResponse("hello from the model");

    const result = await generateChatCompletion({ messages: [{ role: "user", content: "hi" }] });

    expect(result).toBe("hello from the model");
    expect(fetchMock).toHaveBeenCalledWith(
      `${env.LLM_API_BASE_URL}/chat/completions`,
      expect.objectContaining({
        method: "POST",
        body: JSON.stringify({ model: env.LLM_MODEL, messages: [{ role: "user", content: "hi" }] }),
      }),
    );
  });

  it("sets response_format when jsonResponse is requested", async () => {
    mockOkResponse('{"ok":true}');

    await generateChatCompletion({ messages: [{ role: "user", content: "hi" }], jsonResponse: true });

    const [, requestInit] = fetchMock.mock.calls[0] as [string, RequestInit];
    const body = JSON.parse(requestInit.body as string) as { response_format?: { type: string } };
    expect(body.response_format).toEqual({ type: "json_object" });
  });

  it("throws on a non-OK response", async () => {
    fetchMock.mockResolvedValueOnce({ ok: false, status: 500, statusText: "Internal Server Error" });

    await expect(generateChatCompletion({ messages: [{ role: "user", content: "hi" }] })).rejects.toThrow(/failed: 500/);
  });

  it("throws when the response doesn't match the expected envelope", async () => {
    fetchMock.mockResolvedValueOnce({ ok: true, json: () => Promise.resolve({ choices: [] }) });

    await expect(generateChatCompletion({ messages: [{ role: "user", content: "hi" }] })).rejects.toThrow();
  });
});
