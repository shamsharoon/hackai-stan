import { notFound } from "next/navigation";

import { AppShell } from "@/components/shell/AppShell";
import { modelStatus } from "@/config/connections";
import { requireViewer } from "@/features/auth/viewer";
import { MapActions } from "@/features/maps/components/MapActions";
import { MapProgress } from "@/features/maps/components/MapProgress";
import { DB_UTILS } from "@/features/maps/db/dbUtils";
import { MapWorkbench } from "@/features/search/components/MapWorkbench";
import { readSearchPageParams } from "@/features/search/pageParams";

function countLabel(count: number, one: string, many: string): string {
  const rounded = Math.round(count * 10) / 10;
  return `${String(rounded)} ${rounded === 1 ? one : many}`;
}

// The saved map is read from the database on every request, so a refresh or a
// new sign-in shows the same map.
export default async function MapPage(props: {
  params: Promise<{ id: string }>;
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const viewer = await requireViewer();
  const { id } = await props.params;
  const pageParams = readSearchPageParams(await props.searchParams);

  const result = await DB_UTILS.getMapForViewer(id, viewer.id);
  if (result.err) {
    if (result.val.code === "NOT_FOUND") {
      notFound();
    }
    throw result.val;
  }
  const { map, people } = result.val;

  return (
    <AppShell wide>
      <div className="flex flex-1 flex-col gap-5">
        <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-2">
          <div className="flex min-w-0 flex-wrap items-baseline gap-x-3 gap-y-1">
            <h1
              data-testid="map-name"
              className="truncate text-xl font-medium tracking-tight"
            >
              {map.name}
            </h1>
            <p
              data-testid="map-status"
              data-status={map.status}
              className="text-muted-foreground text-[13px] tabular-nums"
            >
              <span data-testid="map-people-count">
                {countLabel(people.length, "person", "people")}
              </span>
              {" · "}
              <span data-testid="map-credits">
                {countLabel(map.creditsUsed, "credit", "credits")} used
              </span>
            </p>
          </div>
          <MapActions map={map} />
        </div>

        <MapWorkbench
          map={map}
          people={people}
          modelConnected={modelStatus() === "connected"}
          initialQuery={pageParams.q}
          initialGoal={pageParams.goal}
          progress={<MapProgress map={map} />}
        />
      </div>
    </AppShell>
  );
}
