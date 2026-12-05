"use client";

import { useMutation, useQueryClient } from "@tanstack/react-query";
import { useRouter } from "next/navigation";

import { Button } from "@/components/ui/button";
import { useTRPC } from "@/trpc/react";

export function SignOutButton() {
  const trpc = useTRPC();
  const router = useRouter();
  const queryClient = useQueryClient();

  const signOut = useMutation(
    trpc.auth.signOut.mutationOptions({
      onSuccess() {
        // Nothing cached for the old session may show for the next one.
        queryClient.clear();
        router.replace("/");
        router.refresh();
      },
    }),
  );

  return (
    <Button
      data-testid="sign-out"
      variant="outline"
      size="sm"
      disabled={signOut.isPending}
      onClick={() => {
        signOut.mutate();
      }}
    >
      Sign out
    </Button>
  );
}
