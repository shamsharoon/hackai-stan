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
    onPathFound: () => {
      onSearchAgain(search.query, search.goal);
    },
  });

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

export function NoPathPanel(props: {
  map: MapSummary;
  people: MapPerson[];
  search: SearchResult | null;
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
