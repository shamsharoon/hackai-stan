"use client";

import { useState, useTransition } from "react";

import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { requestSignInAction } from "@/features/auth/actions";
import type { RequestSignInResult } from "@/features/auth/types";

export function SignInForm() {
  const [email, setEmail] = useState("");
  const [result, setResult] = useState<RequestSignInResult | null>(null);
  const [isPending, startTransition] = useTransition();

  if (result !== null && result.ok) {
    return (
      <div
        data-testid="signin-sent"
        data-delivery={result.delivery}
        className="flex flex-col gap-1"
      >
        <p className="text-sm font-medium">Check your email</p>
        <p className="text-muted-foreground text-[13px]">
          {result.delivery === "email"
            ? `We sent a sign-in link to ${email}.`
            : "Dev mode: the sign-in link is in the server log."}
        </p>
      </div>
    );
  }

  return (
    <form
      className="flex flex-col gap-3"
      onSubmit={(event) => {
        event.preventDefault();
        startTransition(async () => {
          setResult(await requestSignInAction(email));
        });
      }}
    >
      <Input
        data-testid="signin-email"
        type="email"
        name="email"
        aria-label="Email"
        placeholder="you@example.com"
        autoComplete="email"
        required
        className="h-10"
        value={email}
        onChange={(event) => {
          setEmail(event.target.value);
        }}
      />
      <Button
        data-testid="signin-submit"
        type="submit"
        size="lg"
        className="h-10"
        disabled={isPending}
      >
        {isPending ? "Sending" : "Email me a sign-in link"}
      </Button>
      {result !== null && !result.ok ? (
        <p data-testid="signin-error" className="text-destructive text-[13px]">
          {result.message}
        </p>
      ) : null}
    </form>
  );
}
