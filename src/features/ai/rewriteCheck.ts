import { findTokens } from "@/features/ai/nameTokens";
import type { Goal } from "@/features/maps/types";

// Decides whether the model's rewrite of an ask can go on screen. The page
// shows the ask ready to send, so a rewrite that lost a fact, gained one, or
// is no longer a finished message is dropped and the template stays.
// Both texts are read the way the model saw them, with tokens for names.

export type Message = { subject: string; body: string };

// What the model was sent.
export type SentAsk = {
  // The whole prompt: the goal, then the template ask.
  prompt: string;
  // The template ask's body.
  body: string;
  goal: Goal;
};

// The word that says what each goal's ask is for. The prompt tells the model
// to keep it, so a rewrite with no form of it ("share", "sharing") has drifted
// off the goal.
export const GOAL_WORDS: Record<Goal, { word: string; stem: string }> = {
  PROMOTE: { word: "share", stem: "shar" },
  PARTNER: { word: "partnership", stem: "partner" },
  RETAIL: { word: "stock", stem: "stock" },
};

// "Program." and "(Program's" both read as "program".
function plainWord(piece: string): string {
  const trimmed = piece.replace(/^[^\p{L}\p{N}{]+|[^\p{L}\p{N}}]+$/gu, "");
  return trimmed.replace(/['’]s$/, "").toLowerCase();
}

function wordsOf(text: string): Set<string> {
  const words = new Set<string>();
  for (const piece of text.split(/\s+/)) {
    words.add(plainWord(piece));
  }
  return words;
}

// The words that carry a fact code can check: a number, or a capitalised word
// that does not start a sentence, such as a product's name. Names are tokens
// by now and are checked on their own.
function specificsOf(text: string): string[] {
  const specifics: string[] = [];
  for (const line of text.split("\n")) {
    let startsSentence = true;
    for (const piece of line.split(/\s+/)) {
      const word = piece.replace(/^[^\p{L}\p{N}{]+/u, "");
      if (word === "") {
        continue;
      }
      const isToken = word.startsWith("{{");
      const isNumber = /\d/.test(word);
      const isSelf = word === "I" || /^I['’]/.test(word);
      const isCapitalised = /^\p{Lu}/u.test(word);
      if (
        !isToken &&
        (isNumber || (isCapitalised && !startsSentence && !isSelf))
      ) {
        specifics.push(plainWord(word));
      }
      startsSentence = /[.?!:]["')]?$/.test(piece);
    }
  }
  return specifics;
}

// Why a rewrite cannot be shown, or null when it can.
export function findRewriteProblem(
  rewrite: Message,
  sent: SentAsk,
): string | null {
  if (rewrite.subject === "" || rewrite.body === "") {
    return "The rewrite came back empty.";
  }

  for (const token of findTokens(sent.body)) {
    if (!rewrite.body.includes(token)) {
      return `The rewrite dropped ${token}.`;
    }
  }

  // "[PERSON_NAME]", "[Your name]", or a token the model made up or bent:
  // with the tokens we sent taken out, no bracket or brace should be left.
  let withoutTokens = `${rewrite.subject}\n${rewrite.body}`;
  for (const token of findTokens(sent.prompt)) {
    withoutTokens = withoutTokens.replaceAll(token, "");
  }
  if (/[[\]{}]/.test(withoutTokens)) {
    return "The rewrite left a blank to fill in.";
  }

  const lowerBody = rewrite.body.toLowerCase();
  if (!lowerBody.includes(GOAL_WORDS[sent.goal].stem)) {
    return "The rewrite lost what the ask is for.";
  }
  // The model has turned the ask into "I'd like to connect with whoever...".
  if (!rewrite.body.includes("?")) {
    return "The rewrite no longer asks a question.";
  }
  // Its commonest addition, in place of the thank-you: "I hope you're
  // enjoying the program."
  if (lowerBody.includes("hope") && !sent.body.toLowerCase().includes("hope")) {
    return "The rewrite added a wish the ask did not have.";
  }

  const rewriteWords = wordsOf(rewrite.body);
  for (const specific of specificsOf(sent.body)) {
    if (!rewriteWords.has(specific)) {
      return `The rewrite dropped a fact: "${specific}".`;
    }
  }
  const sentWords = wordsOf(sent.prompt);
  for (const specific of specificsOf(rewrite.body)) {
    if (!sentWords.has(specific)) {
      return `The rewrite added a fact: "${specific}".`;
    }
  }

  return null;
}
