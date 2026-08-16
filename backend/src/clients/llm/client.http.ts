import { env } from "../../config/env";

export interface ChatCompletionRequestBody {
  messages: { role: "system" | "user"; content: string }[];
  response_format?: { type: "json_object" };
}

// Shared low-level transport for every LLM call — model injection, auth header, status check,
// raw JSON parse. Doesn't know about response shapes; the public client function validates what
// comes back. LLM_API_KEY is optional — Ollama's local OpenAI-compatible endpoint doesn't require
// one, so the header is only sent when a real key is configured.
export async function postChatCompletion(path: string, body: ChatCompletionRequestBody): Promise<unknown> {
  const response = await fetch(`${env.LLM_API_BASE_URL}${path}`, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      ...(env.LLM_API_KEY ? { Authorization: `Bearer ${env.LLM_API_KEY}` } : {}),
    },
    body: JSON.stringify({ model: env.LLM_MODEL, ...body }),
  });

  if (!response.ok) {
    throw new Error(`POST ${path} failed: ${response.status} ${response.statusText}`);
  }

  return response.json();
}
