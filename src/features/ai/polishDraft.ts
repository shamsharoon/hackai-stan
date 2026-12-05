import { Err, Ok, type Result } from "ts-results";
import { z } from "zod";

import { hideNames, showNames, type NameToken } from "@/features/ai/nameTokens";
import { chatJson, ModelError } from "@/features/ai/openrouter";
import {
  findRewriteProblem,
  GOAL_WORDS,
  type Message,
} from "@/features/ai/rewriteCheck";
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
  "Rewrite a creator's short message to someone they know, asking for an introduction.",
  "Make it warmer, the way a person writes to a friendly contact. Change how it is said, never what it says.",
  "- Names are tokens such as {{TO_FIRST}}. Copy each one exactly. Never write a name yourself.",
  "- Reword each sentence of the message in your own words. Drop none and add none: no wishes or hopes, no new facts, names, numbers, dates or claims. The ask stays a direct question.",
  "- Copy product names and numbers exactly. A past job stays in the past tense.",
  `- Body under ${String(MAX_WORDS)} words, plain text, blank lines between paragraphs.`,
  "- No emoji, no exclamation marks, no hype.",
  'Reply with JSON only: {"subject": string, "body": string}.',
].join("\n");

function firstName(name: string): string {
  return name.trim().split(/\s+/)[0] ?? name;
}

// Every name in the ask, with the token the model sees instead.
// A company's name gets one too: the target can be a creator, whose name the
// account would blank out like any other person's.
function nameTokensFor(input: PolishDraftInput): NameToken[] {
  const { draft, path, creatorName } = input;
  const tokens: NameToken[] = [
    { token: "{{TO}}", name: draft.toName },
    { token: "{{TO_FIRST}}", name: firstName(draft.toName) },
    { token: "{{ME}}", name: creatorName },
  ];
  if (path.viaPersonName !== null) {
    // On a 2-hop path the ask goes to the person in between, and this is the
    // person they know.
    tokens.push({ token: "{{CONTACT}}", name: path.personName });
  }
  if (path.entityName !== null) {
    tokens.push({ token: "{{TARGET}}", name: path.entityName });
  }
  return tokens;
}

// What the model reads: the goal, then the template ask. The ask is the only
// source of facts, so the rewrite has nothing else to draw on.
function describeAsk(input: PolishDraftInput): string {
  const { draft, goal } = input;
  return [
    `Goal: ${GOAL_AIMS[goal]}. Keep the word "${GOAL_WORDS[goal].word}".`,
    "",
    `Subject: ${draft.subject}`,
    "",
    draft.body,
  ].join("\n");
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
  const tokens = nameTokensFor(input);
  const prompt = hideNames(describeAsk(input), tokens);

  const answer = await chatJson({
    system: SYSTEM_PROMPT,
    user: prompt,
    schemaName: "draft",
    schema: polishedDraftSchema,
    maxTokens: 600,
    timeoutMs: POLISH_TIMEOUT_MS,
  });
  if (answer.err) {
    return Err(answer.val);
  }

  const rewrite: Message = {
    subject: withoutLongDashes(answer.val.subject).trim(),
    body: withoutLongDashes(answer.val.body).trim(),
  };
  const problem = findRewriteProblem(rewrite, {
    prompt,
    body: hideNames(input.draft.body, tokens),
    goal: input.goal,
  });
  if (problem !== null) {
    return Err(new ModelError(rewrite, problem));
  }

  const polished: PolishedDraft = {
    subject: showNames(rewrite.subject, tokens),
    body: showNames(rewrite.body, tokens),
  };
  // Counted with the names back in: a token is one word, a name can be two.
  if (countWords(polished.body) > MAX_WORDS) {
    return Err(new ModelError(polished, "The rewrite came back too long."));
  }

  return Ok(polished);
}
