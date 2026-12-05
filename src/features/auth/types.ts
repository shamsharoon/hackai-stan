import { z } from "zod";

// The signed-in user, as the rest of the app sees them.
export type Viewer = {
  id: string;
  email: string;
};

export const emailSchema = z.string().trim().toLowerCase().pipe(z.email());

export const requestMagicLinkSchema = z.object({ email: emailSchema });

// "log" means no email service is connected and the link went to the server log.
export type MagicLinkDelivery = "email" | "log";
