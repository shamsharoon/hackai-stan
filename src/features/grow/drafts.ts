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

// The action is written to the creator: "Comment on his Fast Link post with
// how press-to-navigate would help a small creator site". What it names
// sits after the verb and before the advice on what to say.
const AFTER_VERB = /^(?:comment on|reply to|respond to|react to)\s+(.+)$/i;
const AFTER_ABOUT = /\babout\s+(.+)$/i;
const ADVICE = /\s+with\s+.*$/i;
const THEIRS = /^(?:his|her|their)\s+/i;

// What the reply is about, said to the person: "your Fast Link post". Null
// when the action does not name it.
function subjectOf(action: string, first: string): string | null {
  const text = action.trim().replace(/[.!]$/, "");
  const named = AFTER_VERB.exec(text)?.[1] ?? AFTER_ABOUT.exec(text)?.[1];
  if (named === undefined) {
    return null;
  }

  const subject = named.replace(ADVICE, "").replace(/’/g, "'").trim();
  if (subject === "") {
    return null;
  }
  // The action talks about them. The draft talks to them.
  const byName = `${first}'s `.toLowerCase();
  if (subject.toLowerCase().startsWith(byName)) {
    return `your ${subject.slice(byName.length)}`;
  }
  return subject.replace(THEIRS, "your ");
}

function whoIAm(product: string | null): string {
  if (product === null) {
    return "I am building a small audience of my own.";
  }
  return `I make ${product} for a small audience.`;
}

const DRAFTS: Record<
  Suggestion["draftKind"],
  (first: string, subject: string | null, product: string | null) => string
> = {
  comment: (first, subject, product) => {
    const reaction =
      subject === null
        ? `${first}, this one stuck with me.`
        : `${first}, ${subject} stuck with me.`;
    return `${reaction} ${whoIAm(product)} ${QUESTION}`;
  },
  email: (first, subject, product) => {
    const reaction =
      subject === null
        ? "I have been following your work and wanted to say hello."
        : `I just read ${subject} and it stayed with me.`;
    return [
      `Hi ${first},`,
      `${reaction} ${whoIAm(product)}`,
      `${QUESTION} A one-line reply would mean a lot.`,
      "Thanks!",
    ].join("\n\n");
  },
};

export function writeSuggestionDraft(input: SuggestionDraftInput): string {
  const first = firstName(input.name);
  const write = DRAFTS[input.suggestion.draftKind];
  return write(first, subjectOf(input.suggestion.action, first), input.product);
}
