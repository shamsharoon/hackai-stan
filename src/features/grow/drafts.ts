import { firstName } from "@/features/grow/network";
import type { Suggestion } from "@/features/maps/types";

// The first words to a person research found. A template per kind of reply,
// in plain code, so it works with no model key. The creator edits it before
// sending: nothing here has read the post it answers.

export type SuggestionDraftInput = {
  name: string;
  suggestion: Pick<Suggestion, "action" | "draftKind">;
  // What the creator sells. Null when the map does not say.
  product: string | null;
};

const QUESTION = "What is one thing you would tell someone just starting out?";

// A topic that starts with one of these is about the person, not a subject:
// "her last issue" cannot be said back to her.
const PRONOUN_START = /^(her|his|their|its|this|that)\b/i;

// "Reply to his post about what brands look for in creators" names what the
// post is about. Null when the action does not say.
function topicOf(action: string): string | null {
  const match = /\babout (.+?)[.!]?$/i.exec(action.trim());
  const topic = match?.[1];
  if (topic === undefined || PRONOUN_START.test(topic)) {
    return null;
  }
  return topic;
}

function whoIAm(product: string | null): string {
  if (product === null) {
    return "I am building a small audience of my own.";
  }
  return `I make ${product} for a small audience.`;
}

const DRAFTS: Record<
  Suggestion["draftKind"],
  (first: string, topic: string | null, product: string | null) => string
> = {
  comment: (first, topic, product) => {
    const reaction =
      topic === null
        ? `${first}, this one stuck with me.`
        : `${first}, your point about ${topic} is one I keep coming back to.`;
    return `${reaction} ${whoIAm(product)} ${QUESTION}`;
  },
  email: (first, topic, product) => {
    const reaction =
      topic === null
        ? "I have been following your work and wanted to say hello."
        : `I just read your piece about ${topic} and it stayed with me.`;
    return [
      `Hi ${first},`,
      `${reaction} ${whoIAm(product)}`,
      `${QUESTION} A one-line reply would mean a lot.`,
      "Thanks!",
    ].join("\n\n");
  },
};

export function writeSuggestionDraft(input: SuggestionDraftInput): string {
  const write = DRAFTS[input.suggestion.draftKind];
  return write(
    firstName(input.name),
    topicOf(input.suggestion.action),
    input.product,
  );
}
