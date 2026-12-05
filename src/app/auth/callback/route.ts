import { redirect } from "next/navigation";

import { completeSignIn } from "@/features/auth/completeSignIn";
import { startSession } from "@/features/auth/session";
import { getLandingPath } from "@/features/maps/landing";

// The magic link lands here. A good token becomes a session, anything else goes
// back to the sign-in page with a reason.
export async function GET(request: Request): Promise<Response> {
  const token = new URL(request.url).searchParams.get("token");
  if (token === null) {
    redirect("/?error=link");
  }

  const signedIn = await completeSignIn(token);
  if (signedIn.err) {
    if (signedIn.val.code === "UNAUTHORIZED") {
      redirect("/?error=link");
    }
    redirect("/?error=server");
  }

  await startSession(signedIn.val);

  const landing = await getLandingPath(signedIn.val.viewer.id);
  if (landing.err) {
    redirect("/maps/new");
  }

  redirect(landing.val);
}
