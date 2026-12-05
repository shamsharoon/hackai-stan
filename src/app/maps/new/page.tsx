import type { Metadata } from "next";
import Link from "next/link";

import { FancyLink } from "@/components/fancy-link";
import { SectionLabel } from "@/components/section-label";
import { AppShell } from "@/components/shell/AppShell";
import { autumnStatus, type ConnectionStatus } from "@/config/connections";
import { requireViewer } from "@/features/auth/viewer";
import { AutumnBalance } from "@/features/maps/components/AutumnBalance";
import { NewMapForm } from "@/features/maps/components/NewMapForm";
import { DB_UTILS, DEMO_MAP_ID } from "@/features/maps/db/dbUtils";
import type { MapSummary } from "@/features/maps/types";

export const metadata: Metadata = { title: "Map your network" };

const AUTUMN_STATUS_LINES: Record<ConnectionStatus, string> = {
  connected: "Autumn connected",
  fake: "Autumn test mode",
  not_connected: "Autumn not connected",
};

function describeMap(map: MapSummary): string {
  if (map.status === "MAPPING") {
    return "Mapping";
  }
  if (map.status === "FAILED") {
    return "Failed";
  }

  const people = `${String(map.peopleCount)} people`;
  if (map.isDemo) {
    return people;
  }
  return `${people} · ${Math.round(map.creditsUsed).toLocaleString("en-US")} credits`;
}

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
          <p className="text-muted-foreground text-[13px]">
            <span data-testid="autumn-status" data-status={autumn}>
              {AUTUMN_STATUS_LINES[autumn]}
            </span>
            {autumn === "not_connected" ? (
              <>
                {" · "}
                <FancyLink
                  data-testid="open-demo-map"
                  href={`/maps/${DEMO_MAP_ID}`}
                >
                  Open the demo map
                </FancyLink>
              </>
            ) : (
              <AutumnBalance />
            )}
          </p>
        </div>
        <NewMapForm autumn={autumn} />
      </section>

      <section className="flex flex-col gap-3">
        <SectionLabel>Maps</SectionLabel>
        <ul data-testid="map-list" className="flex flex-col">
          {maps.val.map((map) => (
            <li key={map.id} className="border-border border-b last:border-b-0">
              <Link
                href={`/maps/${map.id}`}
                data-testid="map-link"
                data-map-id={map.id}
                data-demo={String(map.isDemo)}
                data-status={map.status}
                className="hover:bg-foreground/[0.04] focus-visible:ring-ring/50 -mx-2 flex min-h-11 items-center justify-between gap-4 rounded-md px-2 transition-colors duration-150 focus-visible:ring-3 focus-visible:outline-none"
              >
                <span className="min-w-0 truncate text-sm font-medium">
                  {map.name}
                </span>
                <span
                  data-testid="map-link-summary"
                  className="text-muted-foreground shrink-0 text-[13px] tabular-nums"
                >
                  {describeMap(map)}
                </span>
              </Link>
            </li>
          ))}
        </ul>
      </section>
    </AppShell>
  );
}
