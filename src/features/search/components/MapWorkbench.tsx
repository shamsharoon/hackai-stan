"use client";

import { useMutation } from "@tanstack/react-query";
import { useRouter } from "next/navigation";
import {
  useEffect,
  useEffectEvent,
  useMemo,
  useReducer,
  useRef,
  useState,
} from "react";

import { EmptyState } from "@/components/empty-state";
import { SectionLabel } from "@/components/section-label";
import { SMALL_NETWORK_THRESHOLD } from "@/config/choices";
import { countKnown } from "@/features/grow/network";
import { NetworkMap } from "@/features/map-view/NetworkMap";
import type { Goal, MapPerson, MapSummary } from "@/features/maps/types";
import { AskDraft } from "@/features/search/components/AskDraft";
import { NoPathPanel } from "@/features/search/components/NoPathPanel";
import { PathList } from "@/features/search/components/PathList";
import { PersonDetail } from "@/features/search/components/PersonDetail";
import { SearchBar } from "@/features/search/components/SearchBar";
import { exampleSearches } from "@/features/search/examples";
import { toSearchPageQuery } from "@/features/search/goals";
import { toHighlight } from "@/features/search/highlight";
import {
  activePath,
  resultReducer,
  type ResultState,
} from "@/features/search/resultState";
import { scrollPathIntoView } from "@/features/search/scrollToPath";
import { cn } from "@/lib/utils";
import { useTRPC } from "@/trpc/react";

function findPerson(people: MapPerson[], personId: string | null) {
  if (personId === null) {
    return null;
  }
  for (const person of people) {
    if (person.id === personId) {
      return person;
    }
  }
  return null;
}

function pathsLabel(result: ResultState): string {
  const count = result.search.paths.length;
  const noun = count === 1 ? "path" : "paths";
  return `${String(count)} ${noun} to ${result.search.target.name}`;
}

function ResultPanel(props: {
  result: ResultState;
  polishing: boolean;
  onPickPath: (personId: string) => void;
  onEditAsk: (
    personId: string,
    field: "subject" | "body",
    value: string,
  ) => void;
}) {
  const { result, polishing, onPickPath, onEditAsk } = props;
  const path = activePath(result);
  const draft = path === null ? undefined : result.drafts[path.personId];
  const ask = path === null ? undefined : result.asks[path.personId];
  const isTopPath = path?.personId === result.search.paths[0]?.personId;

  return (
    <div
      data-testid="search-result"
      data-search-id={result.search.searchId}
      data-outcome={result.search.outcome}
      className="flex min-h-0 flex-1 flex-col gap-4"
    >
      <div className="flex min-h-28 flex-col gap-1">
        <div className="flex shrink-0 items-center gap-3">
          <SectionLabel className="min-w-0 flex-1">
            <span data-testid="result-summary">{pathsLabel(result)}</span>
          </SectionLabel>
          <span
            data-testid="result-time"
            className="tabular text-muted-foreground text-[12px]"
          >
            {result.tookMs} ms
          </span>
        </div>
        <div className="min-h-0 xl:overflow-y-auto">
          <PathList
            paths={result.search.paths}
            activePersonId={result.activePersonId}
            onPick={onPickPath}
          />
        </div>
      </div>

      {path === null || draft === undefined || ask === undefined ? null : (
        <AskDraft
          draft={draft}
          ask={ask}
          polishing={polishing && isTopPath}
          onEdit={(field, value) => {
            onEditAsk(path.personId, field, value);
          }}
        />
      )}
    </div>
  );
}

export function MapWorkbench(props: {
  map: MapSummary;
  people: MapPerson[];
  modelConnected: boolean;
  initialQuery: string;
  initialGoal: Goal;
  progress: React.ReactNode;
}) {
  const { map, people, modelConnected, initialQuery, initialGoal } = props;
  const trpc = useTRPC();
  const runSearch = useMutation(trpc.search.run.mutationOptions());
  const polish = useMutation(trpc.search.polish.mutationOptions());

  const [query, setQuery] = useState(initialQuery);
  const [goal, setGoal] = useState(initialGoal);
  const [result, dispatch] = useReducer(resultReducer, null);
  const [selectedPersonId, setSelectedPersonId] = useState<string | null>(null);

  const mapPaneRef = useRef<HTMLDivElement>(null);
  const panelRef = useRef<HTMLElement>(null);

  const isMapping = map.status === "MAPPING";
  const examples = useMemo(() => exampleSearches(people, goal), [people, goal]);

  const activePersonId = result?.activePersonId ?? null;
  const paths = result?.search.paths;
  const highlight = useMemo(
    () => toHighlight(paths ?? [], activePersonId),
    [paths, activePersonId],
  );

  const router = useRouter();
  const pathPersonIsMissing =
    activePersonId !== null && findPerson(people, activePersonId) === null;
  useEffect(() => {
    if (pathPersonIsMissing) {
      router.refresh();
    }
  }, [pathPersonIsMissing, router]);

  function search(nextQuery: string, nextGoal: Goal) {
    const trimmed = nextQuery.trim();
    if (trimmed === "") {
      return;
    }

    const startedAt = performance.now();
    setSelectedPersonId(null);
    runSearch.mutate(
      { mapId: map.id, query: trimmed, goal: nextGoal },
      {
        onSuccess: (found) => {
          const tookMs = Math.round(performance.now() - startedAt);
          dispatch({ type: "searched", result: found, tookMs });
          window.history.replaceState(
            null,
            "",
            toSearchPageQuery(trimmed, nextGoal),
          );

          const searchId = found.search.searchId;
          if (!modelConnected || found.search.draft === null) {
            return;
          }
          polish.mutate(
            { searchId },
            {
              onSuccess: (polished) => {
                if (polished.status === "polished") {
                  const draft = polished.draft;
                  dispatch({ type: "askPolished", searchId, draft });
                }
              },
            },
          );
        },
      },
    );
  }

  const searchFromUrl = useEffectEvent(() => {
    search(initialQuery, initialGoal);
  });
  const ranInitialSearch = useRef(false);
  useEffect(() => {
    if (ranInitialSearch.current || isMapping) {
      return;
    }
    ranInitialSearch.current = true;
    searchFromUrl();
  }, [isMapping]);

  const searchId = result?.search.searchId ?? null;
  useEffect(() => {
    const pane = mapPaneRef.current;
    if (pane === null || activePersonId === null) {
      return;
    }
    scrollPathIntoView(pane, activePersonId);
  }, [activePersonId, searchId]);

  useEffect(() => {
    if (selectedPersonId === null) {
      return;
    }
    panelRef.current?.scrollIntoView({ block: "nearest", behavior: "smooth" });
  }, [selectedPersonId]);

  const selectedPerson = findPerson(people, selectedPersonId);
  const isSmallNetwork = countKnown(people) < SMALL_NETWORK_THRESHOLD;

  let panel: React.ReactNode;
  if (isMapping) {
    panel = props.progress;
  } else if (selectedPerson !== null) {
    panel = (
      <PersonDetail
        person={selectedPerson}
        via={findPerson(people, selectedPerson.viaPersonId)}
        onClose={() => {
          setSelectedPersonId(null);
        }}
      />
    );
  } else if (result !== null && result.search.outcome === "none") {
    panel = (
      <NoPathPanel
        key={result.search.searchId}
        map={map}
        people={people}
        search={result.search}
        onSearchAgain={search}
      />
    );
  } else if (result !== null) {
    panel = (
      <ResultPanel
        result={result}
        polishing={polish.isPending}
        onPickPath={(personId) => {
          dispatch({ type: "pathPicked", personId });
        }}
        onEditAsk={(personId, field, value) => {
          dispatch({ type: "askEdited", personId, field, value });
        }}
      />
    );
  } else if (map.status === "FAILED") {
    panel = (
      <div data-testid="map-failed">
        <EmptyState
          title="Mapping stopped"
          description={
            map.failureReason ?? "The people found so far are still here."
          }
        />
      </div>
    );
  } else if (isSmallNetwork) {
    panel = (
      <NoPathPanel
        map={map}
        people={people}
        search={null}
        onSearchAgain={search}
      />
    );
  } else {
    panel = null;
  }
  const hasPanel = panel !== null;

  return (
    <div
      data-testid="map-workbench"
      data-search-id={searchId ?? ""}
      className="flex min-h-0 flex-1 flex-col gap-5"
    >
      {isMapping ? null : (
        <SearchBar
          query={query}
          goal={goal}
          examples={examples}
          searching={runSearch.isPending}
          errorMessage={runSearch.error?.message ?? null}
          onQueryChange={setQuery}
          onGoalChange={(nextGoal) => {
            setGoal(nextGoal);
            search(query, nextGoal);
          }}
          onSubmit={() => {
            search(query, goal);
          }}
          onPickExample={(example) => {
            setQuery(example);
            search(example, goal);
          }}
        />
      )}

      <div className="relative xl:min-h-[22.5rem] xl:flex-1">
        <div
          className={cn(
            "flex flex-col gap-8 xl:absolute xl:inset-0 xl:grid xl:grid-rows-[minmax(0,1fr)] xl:gap-0",
            hasPanel ? "xl:grid-cols-[minmax(0,1fr)_400px]" : "xl:grid-cols-1",
          )}
        >
          {hasPanel ? (
            <aside
              ref={panelRef}
              data-testid="map-panel"
              className="border-border animate-in fade-in-0 flex min-h-0 scroll-mt-4 flex-col duration-200 xl:order-2 xl:overflow-y-auto xl:border-l xl:pl-6"
            >
              {panel}
            </aside>
          ) : null}
          <div
            ref={mapPaneRef}
            data-testid="map-pane"
            className={cn(
              "min-w-0 xl:order-1 xl:overflow-y-auto",
              hasPanel && "xl:pr-6",
            )}
          >
            <NetworkMap
              people={people}
              highlight={highlight}
              onSelectPerson={setSelectedPersonId}
            />
          </div>
        </div>
      </div>
    </div>
  );
}
