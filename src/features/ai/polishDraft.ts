import { Err, Ok, type Result } from "ts-results";
import { z } from "zod";

import { chatJson, ModelError } from "@/features/ai/openrouter";
import type { Goal } from "@/features/maps/types";
import type { Draft, Path } from "@/features/search/schema";
import type { NotConnectedError } from "@/server/errors";

const POLISH_TIMEOUT_MS = 12_000;
const MAX_WORDS = 110;

const polishedDraftSchema = z.object({
  subject: z.string(),
  body: z.string(),
});
export type PolishedDraft = z.infer<typeof polishedDraftSchema>;

export type PolishDraftInput = {
  // The template ask from searchPeople.
  draft: Draft;
  // The path the ask is for.
  path: Path;
  goal: Goal;
  creatorName: string;
};

const GOAL_AIMS: Record<Goal, string> = {
  PROMOTE: "get a bigger creator to share their product",
  PARTNER: "land a brand partnership or sponsorship",
  RETAIL: "get a shop to stock their physical product",
};

const SYSTEM_PROMPT = [
  "You rewrite a short message from a creator to someone they already know, asking for an introduction.",
  "Make it warmer and more specific, in the voice of a real person writing to a friendly contact.",
  "Rules:",
  "- Use only the facts given. Do not add names, numbers, products, dates, job titles or claims that are not there.",
  "- Keep every person and company name exactly as written.",
  "- Keep the same ask, to the same person, signed with the same name.",
  `- The body is under ${String(MAX_WORDS)} words, in plain text with blank lines between paragraphs.`,
  "- No long dashes, no emoji, no exclamation marks, no hype.",
  'Reply with JSON only: {"subject": string, "body": string}.',
].join("\n");

function describeFacts(input: PolishDraftInput): string {
  const { draft, path, goal, creatorName } = input;
  const facts = [
    `From: ${creatorName}`,
    `To: ${draft.toName}`,
    `How they are tied: ${path.why}`,
    `The creator wants to: ${GOAL_AIMS[goal]}`,
  ];
  if (path.viaPersonName !== null) {
    facts.push(
      `${draft.toName} knows ${path.personName}, and the ask is an introduction to ${path.personName}.`,
    );
  }

  return [
    "Facts:",
    ...facts,
    "",
    `Subject: ${draft.subject}`,
    "",
    draft.body,
  ].join("\n");
}

// The name the ask is about. A rewrite that loses it is asking for something else.
function nameToKeep(path: Path): string | null {
  if (path.hop === 2) {
    return path.personName;
  }
  return path.entityName;
}

function withoutLongDashes(text: string): string {
  return text.replace(/\s*[–—]\s*/g, ", ");
}

function countWords(text: string): number {
  return text.trim().split(/\s+/).length;
}

// Rewrites the template ask in a warmer voice with the same facts. The caller
// keeps the template when this fails.
export async function polishDraft(
  input: PolishDraftInput,
): Promise<Result<PolishedDraft, NotConnectedError | ModelError>> {
  const answer = await chatJson({
    system: SYSTEM_PROMPT,
    user: describeFacts(input),
    schemaName: "draft",
    schema: polishedDraftSchema,
    maxTokens: 600,
    timeoutMs: POLISH_TIMEOUT_MS,
  });
  if (answer.err) {
    return Err(answer.val);
  }

  const polished: PolishedDraft = {
    subject: withoutLongDashes(answer.val.subject).trim(),
    body: withoutLongDashes(answer.val.body).trim(),
  };

  if (polished.subject === "" || polished.body === "") {
    return Err(new ModelError(polished, "The rewrite came back empty."));
  }
  if (countWords(polished.body) > MAX_WORDS) {
    return Err(new ModelError(polished, "The rewrite came back too long."));
  }
  const kept = nameToKeep(input.path);
  if (kept !== null && !polished.body.includes(kept)) {
    return Err(
      new ModelError(polished, "The rewrite dropped who the ask is about."),
    );
  }

  return Ok(polished);
}
