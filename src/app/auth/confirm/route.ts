import { redirect } from "next/navigation";
import { z } from "zod";

import { createSupabaseServerClient } from "@/features/auth/supabase/server";
import { getLandingPath } from "@/features/maps/landing";

const otpTypeSchema = z.enum([
  "signup",
  "invite",
  "magiclink",
  "recovery",
  "email_change",
  "email",
]);

// A sign-in link lands here in one of two forms:
//   ?token_hash=...&type=...  the dev link, and an email template that links here
//   ?code=...                 Supabase's default email template
// A good link becomes a session cookie. Anything else goes back to the sign-in
// page with a reason.
export async function GET(request: Request): Promise<Response> {
  const params = new URL(request.url).searchParams;
  const supabase = await createSupabaseServerClient();

  const tokenHash = params.get("token_hash");
  const code = params.get("code");
  let userId: string | null = null;

  if (tokenHash !== null) {
    const type = otpTypeSchema.safeParse(params.get("type"));
    if (!type.success) {
      redirect("/?error=link");
    }
    const { data, error } = await supabase.auth.verifyOtp({
      token_hash: tokenHash,
      type: type.data,
    });
    if (error === null && data.user !== null) {
      userId = data.user.id;
    }
  } else if (code !== null) {
    const { data, error } = await supabase.auth.exchangeCodeForSession(code);
    if (error === null) {
      userId = data.user.id;
    }
  }

  if (userId === null) {
    redirect("/?error=link");
  }

  const landing = await getLandingPath(userId);
  if (landing.err) {
    console.error("[sign-in] could not pick a landing page", landing.val.cause);
    redirect("/maps/new");
  }

  redirect(landing.val);
}
