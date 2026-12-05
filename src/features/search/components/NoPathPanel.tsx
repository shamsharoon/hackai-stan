"use client";

import { useRouter } from "next/navigation";
import { useEffect } from "react";

import { SectionLabel } from "@/components/section-label";
import { GrowNetwork } from "@/features/grow/components/GrowNetwork";
import { countKnown, describeSmallNetwork } from "@/features/grow/network";
import type { Goal, MapPerson, MapSummary } from "@/features/maps/types";
import {
  endedWithoutPath,
  SecondHopStatus,
  useSecondHop,
} from "@/features/search/components/SecondHop";
import type { SearchResult } from "@/features/search/schema";

type SearchAgain = (query: string, goal: Goal) => void;

// A search nobody on the map can answer. It looks one step further, live, and
// when that finds no one it hands over to Grow your network.
function NoPathForSearch(props: {
  map: MapSummary;
  search: SearchResult;
  knownCount: number;
  onSearchAgain: SearchAgain;
}) {
  const { map, search, knownCount, onSearchAgain } = props;
  const hop = useSecondHop({
    mapId: map.id,
    searchId: search.searchId,
    // The new person is saved, so the same search now finds the path.
    onPathFound: () => {
      onSearchAgain(search.query, search.goal);
    },
  });

  // A hop that found no one still cost credits. Reading the page again shows
  // them in the map's total.
  const router = useRouter();
  const spentWithoutPath =
    hop.view.state === "empty" || hop.view.state === "failed";
  useEffect(() => {
    if (spentWithoutPath) {
      router.refresh();
    }
  }, [spentWithoutPath, router]);

  return (
    <div
      data-testid="no-path"
      data-reason="no-path"
      className="flex flex-col gap-5"
    >
      <div className="flex flex-col gap-3">
        <SectionLabel>No path to {search.target.name} yet</SectionLabel>
        <SecondHopStatus
          view={hop.view}
          autumnError={hop.autumnError}
          targetName={search.target.name}
          knownCount={knownCount}
        />
      </div>
      {endedWithoutPath(hop.view) ? (
        <GrowNetwork map={map} search={search} />
      ) : null}
    </div>
  );
}

// Shown in place of the paths when a search finds none, and before any search
// on a map too small to have many.
export function NoPathPanel(props: {
  map: MapSummary;
  people: MapPerson[];
  // Null when the map is small and nothing has been searched yet.
  search: SearchResult | null;
  // Called when a second hop put a path on the map, to show it.
  onSearchAgain: SearchAgain;
}) {
  const { map, people, search, onSearchAgain } = props;
  const knownCount = countKnown(people);

  if (search === null) {
    return (
      <div data-testid="no-path" data-reason="small-network">
        <GrowNetwork
          map={map}
          search={null}
          intro={describeSmallNetwork(knownCount)}
        />
      </div>
    );
  }

  return (
    <NoPathForSearch
      map={map}
      search={search}
      knownCount={knownCount}
      onSearchAgain={onSearchAgain}
    />
  );
}
