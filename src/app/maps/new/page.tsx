import type { Metadata } from "next";
import Link from "next/link";

import { SectionLabel } from "@/components/section-label";
import { AppShell } from "@/components/shell/AppShell";
import { requireViewer } from "@/features/auth/session";
import { NewMapForm } from "@/features/maps/components/NewMapForm/NewMapForm";
import { DB_UTILS } from "@/features/maps/db/dbUtils";
import {
  autumnStatus,
  type AutumnStatus,
} from "@/features/research/autumn/client";

export const metadata: Metadata = { title: "Map your network" };

const AUTUMN_STATUS_LINES: Record<AutumnStatus, string> = {
  connected: "Autumn connected",
  fake: "Autumn test mode",
  not_connected: "Autumn not connected",
};

export default async function NewMapPage() {
  const viewer = await requireViewer();
  const autumn = autumnStatus();

  const maps = await DB_UTILS.listMapsForViewer(viewer.id);
  if (maps.err) {
    throw maps.val;
  }

  return (
    <AppShell>
      <section className="flex flex-col gap-6">
        <div className="flex flex-col gap-2">
          <h1 className="text-2xl font-medium tracking-tight">
            Map your network
          </h1>
          <p
            data-testid="autumn-status"
            data-status={autumn}
            className="text-[13px] text-muted-foreground"
          >
            {AUTUMN_STATUS_LINES[autumn]}
          </p>
        </div>
        <NewMapForm autumn={autumn} />
      </section>

      <section className="flex flex-col gap-3">
        <SectionLabel>Maps</SectionLabel>
        <ul data-testid="map-list" className="flex flex-col">
          {maps.val.map((map) => (
            <li key={map.id} className="border-b border-border last:border-b-0">
              <Link
                href={`/maps/${map.id}`}
                data-testid="map-link"
                data-map-id={map.id}
                data-demo={String(map.isDemo)}
                className="-mx-2 flex min-h-11 items-center justify-between gap-4 rounded-md px-2 transition-colors duration-150 hover:bg-foreground/[0.04] focus-visible:ring-3 focus-visible:ring-ring/50 focus-visible:outline-none"
              >
                <span className="text-sm font-medium">{map.name}</span>
                <span className="tabular text-[13px] text-muted-foreground">
                  {map.status === "READY"
                    ? `${String(map.peopleCount)} people`
                    : map.status.toLowerCase()}
                </span>
              </Link>
            </li>
          ))}
        </ul>
      </section>
    </AppShell>
  );
}
