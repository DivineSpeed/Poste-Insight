// Endpoint path — the OpenAI-compatible chat-completions shape every
// provider this client is meant to swap between (Ollama, Mistral, ...)
// serves at their own `/v1` root (see config/env.ts's LLM_API_BASE_URL
// comment). Never inline a path string into a fetch call (see
// conventions.md's Centralized values table).
export const LLM_ENDPOINTS = {
  CHAT_COMPLETIONS: "/chat/completions",
} as const;
