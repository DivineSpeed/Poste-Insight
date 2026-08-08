import { LLM_ENDPOINTS } from "./client.constants";
import { postChatCompletion } from "./client.http";
import { chatCompletionResponseSchema } from "./client.schemas";

export interface ChatMessage {
  role: "system" | "user";
  content: string;
}

export interface GenerateChatCompletionOptions {
  messages: ChatMessage[];
  /** Requests the provider's structured-JSON output mode — the caller is
   * still responsible for parsing/validating the returned string against
   * its own expected shape (see anomalyAnalysis.service.ts). */
  jsonResponse?: boolean;
}

// The one function every LLM caller in this codebase goes through — module
// I's anomaly analysis today, forecast/KPI insight generation later
// (Sprint 3). Provider-swappable via LLM_API_BASE_URL alone (config/env.ts),
// never a second client per provider.
export async function generateChatCompletion(options: GenerateChatCompletionOptions): Promise<string> {
  const data = await postChatCompletion(LLM_ENDPOINTS.CHAT_COMPLETIONS, {
    messages: options.messages,
    ...(options.jsonResponse ? { response_format: { type: "json_object" as const } } : {}),
  });
  const { content } = chatCompletionResponseSchema.parse(data);
  return content;
}
