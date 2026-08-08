import { z } from "zod";

// The OpenAI-compatible chat-completion response envelope — the one wire
// shape shared by every provider this client talks to (see client.http.ts).
// .transform() flattens straight to the one thing every caller actually
// wants (the first choice's text content); nothing downstream needs the
// full choices[]/usage/... envelope. This validates the LLM API's own wire
// shape only — a caller-imposed output contract (e.g. anomaly analysis
// asking the model to return a specific JSON shape via a prompt) is that
// caller's own concern, validated at the call site, not here.
export const chatCompletionResponseSchema = z
  .object({
    choices: z
      .array(
        z.object({
          message: z.object({
            content: z.string(),
          }),
        }),
      )
      .min(1),
  })
  .transform((data) => ({ content: data.choices[0].message.content }));
