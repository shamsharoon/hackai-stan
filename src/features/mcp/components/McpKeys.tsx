"use client";

import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useState } from "react";

import { CopyButton } from "@/components/copy-button";
import { SettingsRow } from "@/components/settings-row";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import { Button } from "@/components/ui/button";
import type { McpKeySummary, NewMcpKey } from "@/features/mcp/types";
import { useTRPC } from "@/trpc/react";

const dayFormat = new Intl.DateTimeFormat("en", {
  month: "short",
  day: "numeric",
});

// The server and the browser can sit in different time zones, so the day may
// differ by one between the first paint and the browser's own render.
function Day(props: { date: Date }) {
  return (
    <time dateTime={props.date.toISOString()} suppressHydrationWarning>
      {dayFormat.format(props.date)}
    </time>
  );
}

function KeyRow(props: { summary: McpKeySummary; onRevoke: () => void }) {
  const { summary } = props;
  const revoked = summary.revokedAt !== null;

  return (
    <SettingsRow
      data-testid="mcp-key-row"
      data-key-id={summary.id}
      data-revoked={revoked}
      label={
        <code
          className={
            revoked
              ? "text-muted-foreground font-mono text-[13px] font-normal"
              : "font-mono text-[13px]"
          }
        >
          {summary.prefix}…
        </code>
      }
      description={
        <>
          Created <Day date={summary.createdAt} />
        </>
      }
    >
      {summary.revokedAt === null ? (
        <Button
          data-testid="mcp-key-revoke"
          variant="ghost"
          size="sm"
          className="-mr-2.5"
          onClick={props.onRevoke}
        >
          Revoke
        </Button>
      ) : (
        <span className="text-muted-foreground text-[13px]">
          Revoked <Day date={summary.revokedAt} />
        </span>
      )}
    </SettingsRow>
  );
}

// Create, list and revoke MCP keys. A new key is shown once, right under the
// button that made it. After a reload only its first characters are left.
export function McpKeys(props: { initialKeys: McpKeySummary[] }) {
  const trpc = useTRPC();
  const queryClient = useQueryClient();

  const [newKey, setNewKey] = useState<NewMcpKey | null>(null);
  const [keyToRevoke, setKeyToRevoke] = useState<McpKeySummary | null>(null);

  const keys = useQuery(
    trpc.mcpKeys.list.queryOptions(undefined, {
      initialData: props.initialKeys,
    }),
  );

  function refreshKeys() {
    return queryClient.invalidateQueries({
      queryKey: trpc.mcpKeys.list.queryKey(),
    });
  }

  const createKey = useMutation(
    trpc.mcpKeys.create.mutationOptions({
      async onSuccess(created) {
        setNewKey(created);
        await refreshKeys();
      },
    }),
  );

  const revokeKey = useMutation(
    trpc.mcpKeys.revoke.mutationOptions({
      async onSuccess(revoked) {
        if (newKey !== null && newKey.summary.id === revoked.id) {
          setNewKey(null);
        }
        setKeyToRevoke(null);
        await refreshKeys();
      },
    }),
  );

  function confirmRevoke() {
    if (keyToRevoke === null) {
      return;
    }
    revokeKey.mutate({ keyId: keyToRevoke.id });
  }

  function closeRevokeDialog(open: boolean) {
    if (!open) {
      setKeyToRevoke(null);
    }
  }

  return (
    <div data-testid="mcp-keys">
      <SettingsRow
        label="Let an assistant search your map"
        description={
          createKey.isError ? "Could not create a key. Try again." : undefined
        }
      >
        <Button
          data-testid="mcp-key-create"
          size="sm"
          disabled={createKey.isPending}
          onClick={() => createKey.mutate()}
        >
          Create key
        </Button>
      </SettingsRow>

      {newKey !== null ? (
        <div className="border-border animate-in fade-in-0 slide-in-from-bottom-1 ease-soft flex flex-col gap-1 border-b py-3 duration-200">
          <code
            data-testid="mcp-key-new"
            className="font-mono text-[12px] break-all sm:text-[13px]"
          >
            {newKey.key}
          </code>
          <div className="flex items-center justify-between gap-4">
            <p className="text-muted-foreground text-[13px]">
              Copy it now. It will not be shown again.
            </p>
            <CopyButton
              data-testid="mcp-key-copy"
              value={newKey.key}
              className="-mr-2.5"
            />
          </div>
        </div>
      ) : null}

      {keys.data.length === 0 ? (
        <p
          data-testid="mcp-keys-empty"
          className="text-muted-foreground py-3 text-[13px]"
        >
          No keys yet.
        </p>
      ) : (
        keys.data.map((summary) => (
          <KeyRow
            key={summary.id}
            summary={summary}
            onRevoke={() => setKeyToRevoke(summary)}
          />
        ))
      )}

      <AlertDialog open={keyToRevoke !== null} onOpenChange={closeRevokeDialog}>
        <AlertDialogContent size="sm">
          <AlertDialogHeader>
            <AlertDialogTitle>Revoke this key?</AlertDialogTitle>
            <AlertDialogDescription>
              {revokeKey.isError
                ? "Could not revoke it. Try again."
                : "Any assistant using it stops working."}
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancel</AlertDialogCancel>
            <AlertDialogAction
              data-testid="mcp-key-revoke-confirm"
              variant="destructive"
              disabled={revokeKey.isPending}
              onClick={confirmRevoke}
            >
              Revoke
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}
