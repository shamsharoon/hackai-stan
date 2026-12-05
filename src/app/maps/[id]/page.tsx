import { notFound } from "next/navigation";

import { AppShell } from "@/components/shell/AppShell";
import { requireViewer } from "@/features/auth/viewer";
import { NetworkMap } from "@/features/map-view/NetworkMap";
import { DB_UTILS } from "@/features/maps/db/dbUtils";

// Thin on purpose. The search worker turns this into the workbench: the map
// stays dominant and a results panel sits beside it.
export default async function MapPage(props: {
  params: Promise<{ id: string }>;
}) {
  const viewer = await requireViewer();
  const { id } = await props.params;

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
      <div className="flex items-baseline justify-between gap-4">
        <h1
          data-testid="map-name"
          className="text-2xl font-medium tracking-tight"
        >
          {map.name}
        </h1>
        <p
          data-testid="map-status"
          data-status={map.status}
          className="text-muted-foreground text-[13px] tabular-nums"
        >
          {map.status.toLowerCase()} · {people.length} people
        </p>
      </div>
      <NetworkMap people={people} highlight={null} />
    </AppShell>
  );
}
