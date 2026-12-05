import { vi } from "vitest";
import { z } from "zod";

const chatRequestSchema = z.object({
  messages: z.array(z.object({ role: z.string(), content: z.string() })),
});

export type SentPrompt = { system: string; user: string };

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

export function sentAskBody(sent: SentPrompt): string {
  return sent.user.slice(sent.user.indexOf("\nHi ") + 1);
}
