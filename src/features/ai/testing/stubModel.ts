import { vi } from "vitest";
import { z } from "zod";

const chatRequestSchema = z.object({
  messages: z.array(z.object({ role: z.string(), content: z.string() })),
});

// What our code sent to OpenRouter in one call.
export type SentPrompt = { system: string; user: string };

// Stands in for OpenRouter. `answer` plays the model: it gets the prompt our
// code sent and returns the JSON the model would answer with. Returns every
// prompt sent, so a test can read what left the app.
export function stubModel(answer: (sent: SentPrompt) => unknown): SentPrompt[] {
  const prompts: SentPrompt[] = [];

  const fetchFn: typeof fetch = (_input, init) => {
    const bodyText = typeof init?.body === "string" ? init.body : "";
    const request = chatRequestSchema.parse(JSON.parse(bodyText));
    const sent: SentPrompt = {
      system: request.messages[0]?.content ?? "",
      user: request.messages[1]?.content ?? "",
    };
    prompts.push(sent);

    const reply = {
      choices: [{ message: { content: JSON.stringify(answer(sent)) } }],
    };
    return Promise.resolve(new Response(JSON.stringify(reply)));
  };
  vi.stubGlobal("fetch", fetchFn);

  return prompts;
}

// The ask our code sent, as the model reads it. It is the last thing in the
// prompt, from its greeting on.
export function sentAskBody(sent: SentPrompt): string {
  return sent.user.slice(sent.user.indexOf("\nHi ") + 1);
}
