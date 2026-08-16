// Endpoint path — the OpenAI-compatible chat-completions shape every provider this client swaps
// between (Ollama, Mistral, ...) serves at their own `/v1` root. Never inline a path string into
// a fetch call.
export const LLM_ENDPOINTS = {
  CHAT_COMPLETIONS: "/chat/completions",
} as const;
