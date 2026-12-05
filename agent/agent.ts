import { createOpenRouter } from "@openrouter/ai-sdk-provider";
import { defineAgent } from "eve";

import { DEFAULT_OPENROUTER_MODEL } from "@/config/choices";
import { env } from "@/env";

// With no key the app still builds and starts. The model call is what fails,
// and the chat page says the model is not connected before anyone gets there.
const openrouter = createOpenRouter({ apiKey: env.OPENROUTER_API_KEY ?? "" });

export default defineAgent({
  model: openrouter(env.OPENROUTER_MODEL ?? DEFAULT_OPENROUTER_MODEL),
  // eve cannot look up an OpenRouter model's size, so it is told a safe one.
  modelContextWindowTokens: 128_000,
  // The agent's only tool is find_connection. No shell, files or web.
  defaultTools: false,
  tool: false,
  // ts-results ships a UMD build that the agent bundler cannot follow.
  build: { externalDependencies: ["ts-results"] },
});
