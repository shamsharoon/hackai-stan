import { requestMagicLinkProcedure } from "@/features/auth/procedures/requestMagicLink";
import { signOutProcedure } from "@/features/auth/procedures/signOut";
import { createTRPCRouter } from "@/server/api/trpc";

export const authRouter = createTRPCRouter({
  requestMagicLink: requestMagicLinkProcedure,
  signOut: signOutProcedure,
});
