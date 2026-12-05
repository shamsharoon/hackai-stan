"use client";

import { useMutation, useQuery } from "@tanstack/react-query";
import { useRouter } from "next/navigation";
import { useEffect, useRef } from "react";

import { SectionLabel } from "@/components/section-label";
import { Spinner } from "@/components/ui/spinner";
import { GROW_TIMEOUT_MS, GROW_USUAL_SECONDS } from "@/config/choices";
import { SuggestionCard } from "@/features/grow/components/SuggestionCard";
import type { GrowSuggestions } from "@/features/grow/types";
import type { MapSummary } from "@/features/maps/types";
import {
  formatCredits,
  RunProgressBlock,
  useRunProgress,
} from "@/features/research/components/RunProgress";
import type { RunProgress } from "@/features/research/types";
import type { SearchResult } from "@/features/search/schema";
import { useTRPC } from "@/trpc/react";

const NOTE_CLASS = "text-muted-foreground text-[13px]";

// One line on how the research went, once it is over. Null when there is
// nothing to add to the cards.
function describeResearch(
  run: RunProgress | null,
  startError: string | null,
  found: GrowSuggestions,
  targetName: string,
): string | null {
  if (startError !== null) {
    return `${startError.replace(/\.$/, "")}. These are from your own map.`;
  }
  if (run === null) {
    return null;
  }
  const cost = `${formatCredits(run.creditsUsed)} used.`;
  if (run.status === "FAILED") {
    return `${run.error ?? "The research stopped."} ${cost} These are from your own map.`;
  }
  if (found.source === "map") {
    return `No new people found near ${targetName}. ${cost} These are from your own map.`;
  }
  return `New people close to ${targetName}. ${cost}`;
}

// Who to talk to next. With a search and Autumn connected it starts one Grow
// run for the search's target and shows its progress, then the new people.
// Otherwise, and whenever research finds no one, it suggests from the map.
export function GrowNetwork(props: {
  map: MapSummary;
  // Null on a small map nobody has searched yet. Nothing is researched then.
  search: SearchResult | null;
  // Why the panel is showing, when nothing above it already says so.
  intro?: string;
}) {
  const { map, search } = props;
  const router = useRouter();
  const trpc = useTRPC();
  const searchId = search?.searchId ?? null;

  const start = useMutation(trpc.grow.start.mutationOptions());
  const startGrow = start.mutate;
  const asked = useRef(false);
  useEffect(() => {
    if (searchId === null || asked.current) {
      return;
    }
    asked.current = true;
    startGrow({ searchId });
  }, [searchId, startGrow]);

  const startedRun = start.data?.state === "started" ? start.data.run : null;
  const live = useRunProgress(map.id, startedRun?.id ?? null);
  const run = live.run ?? startedRun;
  const isStarting = searchId !== null && (start.isIdle || start.isPending);
  const isResearching = isStarting || run?.status === "RUNNING";

  const suggestions = useQuery(
    trpc.grow.suggestions.queryOptions(
      { mapId: map.id, searchId },
      { enabled: !isResearching, staleTime: 0 },
    ),
  );

  // The people to meet are saved when the run ends. Reading the page again
  // puts them on the map.
  const runEnded = run !== null && run.status !== "RUNNING";
  useEffect(() => {
    if (runEnded) {
      router.refresh();
    }
  }, [runEnded, router]);

  const found = suggestions.data;
  let note: string | null = null;
  if (found !== undefined && search !== null) {
    note = describeResearch(
      run,
      start.error?.message ?? null,
      found,
      search.target.name,
    );
  }

  // The run has numbers to show once it exists. Until then, and while the
  // cards load, one quiet line.
  let progress: React.ReactNode = null;
  if (isResearching && run !== null && search !== null) {
    progress = (
      <RunProgressBlock
        title="Finding who to talk to next"
        run={run}
        autumnError={live.autumnError}
        fallbackStage={`Looking for people close to ${search.target.name}`}
        usualSeconds={GROW_USUAL_SECONDS}
        timeoutMs={GROW_TIMEOUT_MS}
      />
    );
  } else if (isResearching || suggestions.isPending) {
    progress = (
      <p className={`${NOTE_CLASS} flex items-center gap-2`}>
        <Spinner className="size-3 motion-reduce:animate-none" />
        Finding who to talk to next
      </p>
    );
  }

  let cards: React.ReactNode = null;
  if (found !== undefined && found.suggestions.length === 0) {
    cards = (
      <p data-testid="grow-empty" className={NOTE_CLASS}>
        No one to suggest yet. Add your audience or a public link to this map.
      </p>
    );
  } else if (found !== undefined) {
    cards = (
      <ul data-testid="grow-suggestions" className="flex flex-col">
        {found.suggestions.map((suggestion) => (
          <SuggestionCard key={suggestion.id} suggestion={suggestion} />
        ))}
      </ul>
    );
  }

  return (
    <section
      data-testid="grow-network"
      data-state={isResearching ? "researching" : "ready"}
      data-source={found?.source ?? ""}
      className="flex flex-col gap-3"
    >
      <SectionLabel as="h3">Grow your network</SectionLabel>
      {props.intro === undefined ? null : (
        <p data-testid="grow-intro" className={NOTE_CLASS}>
          {props.intro}
        </p>
      )}

      {progress}

      {suggestions.isError ? (
        <p data-testid="grow-error" className={NOTE_CLASS}>
          {suggestions.error.message}
        </p>
      ) : null}
      {note === null ? null : (
        <p data-testid="grow-note" className={NOTE_CLASS}>
          {note}
        </p>
      )}

      {cards}
    </section>
  );
}
