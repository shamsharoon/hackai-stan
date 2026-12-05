import { Err, Ok, type Result } from "ts-results";

import { chatJson, ModelError } from "@/features/ai/openrouter";
import type { Goal } from "@/features/maps/types";
import { targetSchema, type Target } from "@/features/search/schema";
import type { NotConnectedError } from "@/server/errors";

// The search waits on this, so it gives up quickly and the plain guess stands.
const EXTRACT_TIMEOUT_MS = 4_000;

const GOAL_HINTS: Record<Goal, string> = {
  PROMOTE:
    "They want a bigger creator to share their product, so the target is most likely a person.",
  PARTNER:
    "They want a brand to sponsor or partner with them, so the target is most likely a company.",
  RETAIL:
    "They want a shop to stock their product, so the target is most likely a company.",
};

const SYSTEM_PROMPT = [
  "You read one question from a creator who wants a warm introduction.",
  "Name the one company, shop or person they want to reach.",
  'Reply with JSON only: {"kind": "company" | "person", "name": string}.',
  'Use the usual short name with no extra words: "RBC", not "someone at RBC".',
  "Fix obvious typos in well-known names. Never add a name the question does not point to.",
].join("\n");

// Reads a query that names nothing on the map: "that big Canadian bank" or a
// misspelled company. Search works without it.
export async function extractTarget(
  query: string,
  goal: Goal,
): Promise<Result<Target, NotConnectedError | ModelError>> {
  const target = await chatJson({
    system: `${SYSTEM_PROMPT}\n${GOAL_HINTS[goal]}`,
    user: query,
    schemaName: "target",
    schema: targetSchema,
    maxTokens: 100,
    timeoutMs: EXTRACT_TIMEOUT_MS,
  });
  if (target.err) {
    return Err(target.val);
  }

  const name = target.val.name.trim();
  if (name === "") {
    return Err(new ModelError(target.val, "The model named no target."));
  }
  // The OpenRouter account swaps a person's name in the question for
  // "[PERSON_NAME]" before the model reads it, and the model gives the blank
  // back, with or without its brackets. The question's own words have the
  // name, so the plain guess stands.
  if (/[[\]_]/.test(name)) {
    return Err(new ModelError(target.val, "The model was not shown the name."));
  }

  return Ok({ kind: target.val.kind, name });
}
