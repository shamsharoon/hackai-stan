import type { Metadata } from "next";

import { SectionLabel } from "@/components/section-label";
import { SettingsRow } from "@/components/settings-row";
import { AppShell } from "@/components/shell/AppShell";
import { claudeStatus } from "@/features/ai/status";
import { SignOutButton } from "@/features/auth/components/SignOutButton/SignOutButton";
import { requireViewer } from "@/features/auth/session";
import { emailStatus } from "@/features/email/sendEmail";
import { autumnStatus } from "@/features/research/autumn/client";

export const metadata: Metadata = { title: "Settings" };

type ConnectionStatus = "connected" | "fake" | "not_connected";

const STATUS_LABELS: Record<ConnectionStatus, string> = {
  connected: "connected",
  fake: "test mode",
  not_connected: "not connected",
};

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
            ? "text-[13px] text-muted-foreground"
            : "text-[13px] font-medium"
        }
      >
        {STATUS_LABELS[props.status]}
      </span>
    </SettingsRow>
  );
}

export default async function SettingsPage() {
  const viewer = await requireViewer();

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
            id="claude"
            label="Claude"
            description="Reads questions and writes the ask"
            status={claudeStatus()}
          />
          <ConnectionRow
            id="resend"
            label="Resend"
            description="Sends email"
            status={emailStatus()}
          />
        </div>
      </section>

      <section className="flex flex-col gap-2">
        <SectionLabel>MCP keys</SectionLabel>
        <div data-testid="mcp-keys" className="text-[13px] text-muted-foreground">
          No keys yet.
        </div>
      </section>

      <section className="flex flex-col gap-2">
        <SectionLabel>Account</SectionLabel>
        <SettingsRow label={<span data-testid="viewer-email">{viewer.email}</span>}>
          <SignOutButton />
        </SettingsRow>
      </section>
    </AppShell>
  );
}
