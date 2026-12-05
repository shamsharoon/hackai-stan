"use client";

import type { MouseEvent } from "react";

import { FancyLink } from "@/components/fancy-link";
import { SaasButton } from "@/components/saas-landing";

export const SIGN_IN_ID = "sign-in";

function goToSignIn(event: MouseEvent<HTMLAnchorElement>) {
  const box = document.getElementById(SIGN_IN_ID);
  if (box === null) {
    return;
  }
  event.preventDefault();
  const prefersReducedMotion = window.matchMedia(
    "(prefers-reduced-motion: reduce)",
  ).matches;
  box.scrollIntoView({
    behavior: prefersReducedMotion ? "auto" : "smooth",
    block: "center",
  });
  box.querySelector("input")?.focus({ preventScroll: true });
}

export function SignInLink() {
  return (
    <FancyLink href={`#${SIGN_IN_ID}`} className="text-sm" onClick={goToSignIn}>
      Sign in
    </FancyLink>
  );
}

export function SignInButton() {
  return (
    <SaasButton href={`#${SIGN_IN_ID}`} arrow onClick={goToSignIn}>
      Sign in
    </SaasButton>
  );
}
