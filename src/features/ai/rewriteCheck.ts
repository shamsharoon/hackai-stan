import { findTokens } from "@/features/ai/nameTokens";
import type { Goal } from "@/features/maps/types";

export type Message = { subject: string; body: string };

export type SentAsk = {
  prompt: string;
  body: string;
  goal: Goal;
};

export const GOAL_WORDS: Record<Goal, { word: string; stem: string }> = {
  PROMOTE: { word: "share", stem: "shar" },
  PARTNER: { word: "partnership", stem: "partner" },
  RETAIL: { word: "stock", stem: "stock" },
};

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
  if (!rewrite.body.includes("?")) {
    return "The rewrite no longer asks a question.";
  }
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
