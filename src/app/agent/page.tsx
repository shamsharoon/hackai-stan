import type { Metadata } from "next";

import { AppShell } from "@/components/shell/AppShell";
import { modelStatus } from "@/config/connections";
import { AgentChat } from "@/features/agent/components/AgentChat";
import { requireViewer } from "@/features/auth/viewer";

export const metadata: Metadata = { title: "Ask" };

export default async function AgentPage() {
  await requireViewer();
  const model = modelStatus();

  if (model === "not_connected") {
    return (
      <AppShell>
        <section className="flex flex-col gap-2">
          <h1 className="text-2xl font-medium tracking-tight">Ask</h1>
          <p
            data-testid="agent-model-status"
            data-status={model}
            className="text-muted-foreground text-[13px]"
          >
            Model not connected. Add an OpenRouter key to ask questions here.
          </p>
        </section>
      </AppShell>
    );
  }

  return (
    <AppShell>
      <AgentChat />
    </AppShell>
  );
}
