import { describe, expect, it } from "vitest";

import { findRewriteProblem } from "@/features/search/rewriteCheck";

// What anthropic/claude-sonnet-4.5 on OpenRouter answered on 2026-12-05 for an
// ask to Priya Raman signed by Sam: both names came back as a placeholder.
const OBSERVED_REWRITE = {
  subject: "Quick question about Notion partnerships",
  body: [
    "Hi [PERSON_NAME],",
    "I hope things are going well at Notion. I've been thinking about your move there since I saw the update.",
    "Would you be open to introducing me to whoever handles partnerships or sponsorships there?",
    "Thanks,\n[PERSON_NAME]",
  ].join("\n\n"),
};

describe("checking the model's rewrite of an ask", () => {
  it("turns away the rewrite the model really gave, with a blank for the name", () => {
    expect(findRewriteProblem(OBSERVED_REWRITE, "Priya Raman")).not.toBeNull();
  });

  it("turns away a rewrite that no longer names the person it is to", () => {
    const rewrite = {
      subject: "Quick question about Notion",
      body: "Hi there,\n\nCould you introduce me to someone at Notion?\n\nThanks,\nSam",
    };

    expect(findRewriteProblem(rewrite, "Priya Raman")).not.toBeNull();
  });

  it("lets through a finished message to the same person", () => {
    const rewrite = {
      subject: "A quick favour, about Notion",
      body: "Hi Priya,\n\nCould you introduce me to whoever handles partnerships at Notion?\n\nThanks,\nSam",
    };

    expect(findRewriteProblem(rewrite, "Priya Raman")).toBeNull();
  });
});
