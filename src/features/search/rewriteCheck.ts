// Decides whether the model's rewrite of an ask can go on screen. The page
// shows the ask ready to send, so a rewrite that is no longer a finished
// message to the same person is dropped and the template stays.

// "[PERSON_NAME]", "[Your name]": a blank the model left for someone to fill.
const PLACEHOLDER = /\[[^\]\n]*\]/;

export type Rewrite = { subject: string; body: string };

// Why a rewrite cannot be shown as it is, or null when it can.
export function findRewriteProblem(
  rewrite: Rewrite,
  toName: string,
): string | null {
  if (PLACEHOLDER.test(rewrite.subject) || PLACEHOLDER.test(rewrite.body)) {
    return "The rewrite left a blank to fill in.";
  }
  const firstName = toName.trim().split(/\s+/)[0] ?? "";
  if (firstName !== "" && !rewrite.body.includes(firstName)) {
    return "The rewrite dropped the name of the person it is to.";
  }
  return null;
}
