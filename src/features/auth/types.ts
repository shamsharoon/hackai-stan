import { z } from "zod";

export type Viewer = {
  id: string;
  email: string;
};

export const emailSchema = z.string().trim().toLowerCase().pipe(z.email());

export type SignInDelivery = "email" | "log";

export type RequestSignInResult =
  { ok: true; delivery: SignInDelivery } | { ok: false; message: string };
