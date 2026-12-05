import { describe, expect, it } from "vitest";

import { writeSuggestionDraft } from "@/features/grow/drafts";

function comment(name: string, action: string, product: string | null = null) {
  return writeSuggestionDraft({
    name,
    suggestion: { action, draftKind: "comment" },
    product,
  });
}

describe("the drafted comment", () => {
  // The three actions a real Grow run for Vercel returned on 2026-12-05.
  it("names the post the action points at, said to the person", () => {
    expect(
      comment(
        "Esteban Suarez",
        "Comment on his Fast Link post with how press-to-navigate would help a small creator site",
      ),
    ).toContain("Esteban, your Fast Link post stuck with me.");
    expect(
      comment(
        "Amy E",
        "Comment on this week's Vercel community recap with one shipping note from your own project",
      ),
    ).toContain("Amy, this week's Vercel community recap stuck with me.");
    expect(
      comment(
        "Maya Avendaño",
        "Comment on her internet-room redesign with one concrete layout or Next.js choice you liked",
      ),
    ).toContain("Maya, your internet-room redesign stuck with me.");
  });

  it("turns the person's own name into your", () => {
    expect(
      comment("Maya Okafor", "Comment on Maya's latest episode"),
    ).toContain("Maya, your latest episode stuck with me.");
  });

  it("says what the creator makes when the map knows it", () => {
    const draft = comment(
      "Maya Okafor",
      "Say hello to Maya",
      "Creator Program",
    );

    expect(draft).toContain("Maya, this one stuck with me.");
    expect(draft).toContain("I make Creator Program");
  });
});

describe("the drafted email", () => {
  it("opens with a greeting and names what was read", () => {
    const draft = writeSuggestionDraft({
      name: "Amara Singh",
      suggestion: {
        action: "Email her a short note about her last issue",
        draftKind: "email",
      },
      product: null,
    });

    expect(draft.startsWith("Hi Amara,\n\n")).toBe(true);
    expect(draft).toContain("I just read your last issue");
  });
});
