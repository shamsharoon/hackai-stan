import type { Interactions } from "@/features/maps/types";

function countPhrase(count: number, one: string, many: string): string {
  if (count === 1) {
    return one;
  }
  return many.replace("{count}", String(count));
}

// "Bought your program, commented 6 times, liked 14 posts". Null when the
// person did nothing.
export function describeInteractions(interactions: Interactions): string | null {
  const parts: string[] = [];

  if (interactions.bought.length > 0) {
    parts.push("bought your program");
  }
  if (interactions.comments !== null && interactions.comments.count > 0) {
    parts.push(
      countPhrase(
        interactions.comments.count,
        "commented once",
        "commented {count} times",
      ),
    );
  }
  if (interactions.likes !== null && interactions.likes.count > 0) {
    parts.push(
      countPhrase(interactions.likes.count, "liked 1 post", "liked {count} posts"),
    );
  }

  const sentence = parts.join(", ");
  if (sentence === "") {
    return null;
  }
  return sentence.charAt(0).toUpperCase() + sentence.slice(1);
}
