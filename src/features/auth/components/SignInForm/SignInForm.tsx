"use client";

import { useMutation } from "@tanstack/react-query";
import { useState } from "react";

import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { useTRPC } from "@/trpc/react";

export function SignInForm() {
  const [email, setEmail] = useState("");
  const trpc = useTRPC();
  const request = useMutation(trpc.auth.requestMagicLink.mutationOptions());

  if (request.isSuccess) {
    return (
      <div data-testid="signin-sent" className="flex flex-col gap-1">
        <p className="text-sm font-medium">Check your email</p>
        <p className="text-[13px] text-muted-foreground">
          {request.data.delivery === "email"
            ? `We sent a sign-in link to ${request.variables.email}.`
            : "No email service is connected, so the link is in the server log."}
        </p>
      </div>
    );
  }

  return (
    <form
      className="flex flex-col gap-3"
      onSubmit={(event) => {
        event.preventDefault();
        request.mutate({ email });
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
        value={email}
        onChange={(event) => {
          setEmail(event.target.value);
        }}
      />
      <Button
        data-testid="signin-submit"
        type="submit"
        size="lg"
        disabled={request.isPending}
      >
        Email me a sign-in link
      </Button>
      {request.isError ? (
        <p data-testid="signin-error" className="text-[13px] text-destructive">
          {request.error.message}
        </p>
      ) : null}
    </form>
  );
}
