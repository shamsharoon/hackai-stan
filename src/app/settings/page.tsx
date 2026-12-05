import type { Metadata } from "next";

import { SectionLabel } from "@/components/section-label";
import { SettingsRow } from "@/components/settings-row";
import { AppShell } from "@/components/shell/AppShell";
import {
  autumnStatus,
  CONNECTION_LABELS,
  modelStatus,
  supabaseStatus,
  type ConnectionStatus,
} from "@/config/connections";
import { SignOutButton } from "@/features/auth/components/SignOutButton";
import { requireViewer } from "@/features/auth/viewer";
import { appUrl } from "@/features/mcp/appUrl";
import { McpKeys } from "@/features/mcp/components/McpKeys";
import { McpSetupSnippet } from "@/features/mcp/components/McpSetupSnippet";
import { DB_UTILS } from "@/features/mcp/db/dbUtils";

export const metadata: Metadata = { title: "Settings" };

function ConnectionRow(props: {
  id: string;
  label: string;
  description: string;
  status: ConnectionStatus;
}) {
  return (
    <SettingsRow label={props.label} description={props.description}>
      <span
        data-testid={`connection-${props.id}`}
        data-status={props.status}
        className={
          props.status === "not_connected"
            ? "text-muted-foreground text-[13px]"
            : "text-[13px] font-medium"
        }
      >
        {CONNECTION_LABELS[props.status]}
      </span>
    </SettingsRow>
  );
}

export default async function SettingsPage() {
  const viewer = await requireViewer();

  const keys = await DB_UTILS.listKeysForUser(viewer.id);
  if (keys.err) {
    console.error("[settings] could not list MCP keys", keys.val.cause);
  }

  return (
    <AppShell>
      <h1 className="text-2xl font-medium tracking-tight">Settings</h1>

      <section className="flex flex-col gap-2">
        <SectionLabel>Connections</SectionLabel>
        <div>
          <ConnectionRow
            id="autumn"
            label="Autumn"
            description="Maps your network"
            status={autumnStatus()}
          />
          <ConnectionRow
            id="model"
            label="OpenRouter"
            description="Reads questions and writes the ask"
            status={modelStatus()}
          />
          <ConnectionRow
            id="supabase"
            label="Supabase"
            description="Sign-in and storage"
            status={supabaseStatus()}
          />
        </div>
      </section>

      <section className="flex flex-col gap-2">
        <SectionLabel>MCP keys</SectionLabel>
        <div>
          {keys.ok ? (
            <McpKeys initialKeys={keys.val} />
          ) : (
            <p
              data-testid="mcp-keys-error"
              className="text-destructive py-3 text-[13px]"
            >
              Could not load your keys. Reload to try again.
            </p>
          )}
          <McpSetupSnippet appUrl={await appUrl()} />
        </div>
      </section>

      <section className="flex flex-col gap-2">
        <SectionLabel>Account</SectionLabel>
        <SettingsRow
          label={<span data-testid="viewer-email">{viewer.email}</span>}
        >
          <SignOutButton />
        </SettingsRow>
      </section>
    </AppShell>
  );
}
