import { z } from "zod";

// The OpenAI-compatible chat-completion response envelope — the one wire shape shared by every
// provider this client talks to. .transform() flattens straight to the one thing every caller
// actually wants (the first choice's text content). This validates the LLM API's own wire shape
// only — a caller-imposed output contract is that caller's own concern, validated at the call
// site, not here.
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
