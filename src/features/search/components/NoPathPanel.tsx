import { EmptyState } from "@/components/empty-state";
import type { MapSummary } from "@/features/maps/types";
import type { SearchResult } from "@/features/search/schema";

// Shown in place of the paths when a search finds none, and before any search
// on a map too small to have many. A stub for now: the live second hop and
// Grow your network take over this component.
export function NoPathPanel(props: {
  map: MapSummary;
  // Null when the map is small and nothing has been searched yet.
  search: SearchResult | null;
}) {
  const { map, search } = props;

  if (search === null) {
    return (
      <div data-testid="no-path" data-reason="small-network">
        <EmptyState
          title="A small network so far"
          description={`This map has ${String(map.peopleCount)} people. More people means more warm paths.`}
        />
      </div>
    );
  }

  return (
    <div data-testid="no-path" data-reason="no-path">
      <EmptyState
        title="No warm path yet"
        description={`No one on this map is tied to ${search.target.name} yet.`}
      />
    </div>
  );
}
