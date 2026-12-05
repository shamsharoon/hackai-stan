import { z } from "zod";

// The signed-in user, as the rest of the app sees them. The id is the Supabase
// user id, which is what Map.ownerId and McpKey.userId hold.
export type Viewer = {
  id: string;
  email: string;
};

export const emailSchema = z.string().trim().toLowerCase().pipe(z.email());

// "log" means the dev path ran: no email was sent and the link is in the server log.
export type SignInDelivery = "email" | "log";

// What the sign-in action hands back to the form. Plain values only, because a
// server action result crosses to the browser.
export type RequestSignInResult =
  { ok: true; delivery: SignInDelivery } | { ok: false; message: string };
