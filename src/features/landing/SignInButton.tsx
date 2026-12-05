"use client";

import type { MouseEvent } from "react";

import { FancyLink } from "@/components/fancy-link";
import { SaasButton } from "@/components/saas-landing";

// The sign-in form lives in the hero, inside the element with this id.
export const SIGN_IN_ID = "sign-in";

// Scrolls to the sign-in form and puts the cursor in the email field.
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
  // After a link was sent the form is gone, so there may be no field to focus.
  box.querySelector("input")?.focus({ preventScroll: true });
}

// The quiet one in the header.
export function SignInLink() {
  return (
    <FancyLink href={`#${SIGN_IN_ID}`} className="text-sm" onClick={goToSignIn}>
      Sign in
    </FancyLink>
  );
}

// The big one that closes the page.
export function SignInButton() {
  return (
    <SaasButton href={`#${SIGN_IN_ID}`} arrow onClick={goToSignIn}>
      Sign in
    </SaasButton>
  );
}
