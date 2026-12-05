import { redirect } from "next/navigation";

import { APP_NAME, APP_TAGLINE } from "@/config/choices";
import { SignInForm } from "@/features/auth/components/SignInForm/SignInForm";
import { getViewer } from "@/features/auth/session";
import { getLandingPath } from "@/features/maps/landing";

const ERROR_MESSAGES: Record<string, string> = {
  link: "That sign-in link has expired or was already used. Ask for a new one.",
  server: "Sign-in failed on our side. Try again.",
};

export default async function SignInPage(props: {
  searchParams: Promise<{ error?: string }>;
}) {
  const viewer = await getViewer();
  if (viewer.ok && viewer.val !== null) {
    const landing = await getLandingPath(viewer.val.id);
    redirect(landing.ok ? landing.val : "/maps/new");
  }

  const { error } = await props.searchParams;
  const errorMessage = error === undefined ? undefined : ERROR_MESSAGES[error];

  return (
    <main
      data-testid="signin-page"
      className="mx-auto flex min-h-svh w-full max-w-[380px] flex-col justify-center gap-8 px-4 pb-24"
    >
      <div className="flex flex-col gap-3">
        <h1 className="font-serif text-5xl leading-none">{APP_NAME}</h1>
        <p className="text-muted-foreground">{APP_TAGLINE}</p>
      </div>
      {errorMessage === undefined ? null : (
        <p data-testid="signin-link-error" className="text-sm text-destructive">
          {errorMessage}
        </p>
      )}
      <SignInForm />
    </main>
  );
}
