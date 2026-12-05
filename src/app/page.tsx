import { redirect } from "next/navigation";

import { APP_NAME, APP_TAGLINE } from "@/config/choices";
import { SignInForm } from "@/features/auth/components/SignInForm";
import { getViewer } from "@/features/auth/viewer";
import { getLandingPath } from "@/features/maps/landing";

export default async function SignInPage(props: {
  searchParams: Promise<{ error?: string }>;
}) {
  const viewer = await getViewer();
  if (viewer !== null) {
    const landing = await getLandingPath(viewer.id);
    redirect(landing.ok ? landing.val : "/maps/new");
  }

  const { error } = await props.searchParams;

  return (
    <main
      data-testid="signin-page"
      className="mx-auto flex min-h-svh w-full max-w-[380px] flex-col justify-center gap-8 px-4 pb-24"
    >
      <div className="flex flex-col gap-3">
        <h1 className="font-serif text-5xl leading-none">{APP_NAME}</h1>
        <p className="text-muted-foreground">{APP_TAGLINE}</p>
      </div>
      {error === "link" ? (
        <p data-testid="signin-link-error" className="text-destructive text-sm">
          That sign-in link has expired or was already used. Ask for a new one.
        </p>
      ) : null}
      <SignInForm />
    </main>
  );
}
