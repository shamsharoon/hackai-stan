"use client";

import { useMutation } from "@tanstack/react-query";
import { useEffect, useRef } from "react";

import { Spinner } from "@/components/ui/spinner";
import {
  SECOND_HOP_TIMEOUT_MS,
  SECOND_HOP_USUAL_SECONDS,
} from "@/config/choices";
import { describeSmallNetwork } from "@/features/grow/network";
import {
  formatCredits,
  RunProgressBlock,
  useRunProgress,
} from "@/features/research/components/RunProgress";
import type { SecondHopPick } from "@/features/search/secondHopPicks";
import type {
  SecondHopSkipReason,
  SecondHopState,
} from "@/features/search/startSecondHop";
import { useTRPC } from "@/trpc/react";

// What the panel shows for a second hop: where the server says it stands,
// plus the two moments only the browser knows about.
export type SecondHopView =
  SecondHopState | { state: "starting" } | { state: "error"; message: string };

// True once the second hop is over without a path, so Grow your network
// takes over.
export function endedWithoutPath(view: SecondHopView): boolean {
  return (
    view.state === "skipped" ||
    view.state === "empty" ||
    view.state === "failed" ||
    view.state === "error"
  );
}

// Starts the second hop for a search when the panel opens, follows its run,
// and asks once more when the run ends: that answer says whether the map has
// a path now. Every call is safe to repeat, so a second tab or a refresh
// follows the same run. `onPathFound` is called once.
export function useSecondHop(input: {
  mapId: string;
  searchId: string;
  onPathFound: () => void;
}): { view: SecondHopView; autumnError: string | null } {
  const { mapId, searchId, onPathFound } = input;
  const trpc = useTRPC();
  const hop = useMutation(trpc.search.secondHop.mutationOptions());
  const ask = hop.mutate;

  const asked = useRef(false);
  useEffect(() => {
    if (asked.current) {
      return;
    }
    asked.current = true;
    ask({ searchId });
  }, [ask, searchId]);

  const answer = hop.data;
  const startedRun = answer?.state === "running" ? answer.run : null;
  const live = useRunProgress(mapId, startedRun?.id ?? null);
  const run = live.run ?? startedRun;

  const runEnded = run !== null && run.status !== "RUNNING";
  const askedAfterEnd = useRef(false);
  useEffect(() => {
    if (!runEnded || askedAfterEnd.current) {
      return;
    }
    askedAfterEnd.current = true;
    ask({ searchId });
  }, [runEnded, ask, searchId]);

  const isFound = answer?.state === "found";
  const told = useRef(false);
  useEffect(() => {
    if (!isFound || told.current) {
      return;
    }
    told.current = true;
    onPathFound();
  }, [isFound, onPathFound]);

  let view: SecondHopView = { state: "starting" };
  if (hop.isError) {
    view = { state: "error", message: hop.error.message };
  } else if (answer?.state === "running" && run !== null) {
    view = { ...answer, run };
  } else if (answer !== undefined) {
    view = answer;
  }
  return { view, autumnError: live.autumnError };
}

const NOTE_CLASS = "text-muted-foreground text-[13px]";

function describeSkip(reason: SecondHopSkipReason, knownCount: number): string {
  if (reason === "not_connected") {
    return "Autumn not connected, so no second hop can run.";
  }
  if (reason === "demo_map") {
    return "This is the shared demo map, so no live research runs on it.";
  }
  return describeSmallNetwork(knownCount);
}

// The one line that says how a second hop ended, or why none ran.
function describeEnd(
  view: SecondHopView,
  targetName: string,
  knownCount: number,
): string {
  if (view.state === "skipped") {
    return describeSkip(view.reason, knownCount);
  }
  if (view.state === "empty") {
    return `Looked one step further. No one they know is at ${targetName}. ${formatCredits(view.creditsUsed)} used.`;
  }
  if (view.state === "failed") {
    return `The second hop stopped. ${view.reason} ${formatCredits(view.creditsUsed)} used.`;
  }
  if (view.state === "error") {
    return `The second hop did not start. ${view.message}`;
  }
  return "Found a path through someone they know.";
}

function PickRow(props: {
  pick: SecondHopPick;
  position: number;
  // True while Autumn says it is looking at this person.
  active: boolean;
}) {
  const { pick, position, active } = props;
  return (
    <li
      data-testid="second-hop-pick"
      data-active={String(active)}
      className="border-border flex items-start gap-3 border-b py-2 last:border-b-0"
    >
      <span
        aria-hidden="true"
        className="tabular bg-foreground/[0.08] text-foreground/70 mt-px flex size-5 shrink-0 items-center justify-center rounded-full text-[11px] font-medium"
      >
        {position}
      </span>
      <div className="flex min-w-0 flex-1 flex-col">
        <span className="truncate text-sm font-medium">{pick.name}</span>
        <span className="text-muted-foreground truncate text-[12px]">
          {pick.reason}
        </span>
      </div>
      {active ? (
        <span className="text-muted-foreground shrink-0 text-[12px]">
          Looking now
        </span>
      ) : null}
    </li>
  );
}

// The second hop as the panel shows it: progress while it runs, then one line.
export function SecondHopStatus(props: {
  view: SecondHopView;
  autumnError: string | null;
  targetName: string;
  // How many people the creator has on the map, for the small-network line.
  knownCount: number;
}) {
  const { view, autumnError, targetName, knownCount } = props;

  if (view.state === "starting") {
    return (
      <p
        data-testid="second-hop"
        data-state="starting"
        className={`${NOTE_CLASS} flex items-center gap-2`}
      >
        <Spinner className="size-3 motion-reduce:animate-none" />
        Picking who to ask
      </p>
    );
  }

  if (view.state === "running") {
    const message = view.run.message ?? "";
    return (
      <div data-testid="second-hop" data-state="running">
        <RunProgressBlock
          title="Looking one step further"
          run={view.run}
          autumnError={autumnError}
          fallbackStage={`Looking for who they know at ${targetName}`}
          usualSeconds={SECOND_HOP_USUAL_SECONDS}
          timeoutMs={SECOND_HOP_TIMEOUT_MS}
        >
          <ol data-testid="second-hop-picks" className="flex flex-col">
            {view.picks.map((pick, index) => (
              <PickRow
                key={pick.personId}
                pick={pick}
                position={index + 1}
                active={message.includes(pick.name)}
              />
            ))}
          </ol>
        </RunProgressBlock>
      </div>
    );
  }

  return (
    <p
      data-testid="second-hop"
      data-state={view.state}
      data-skip-reason={view.state === "skipped" ? view.reason : undefined}
      className={NOTE_CLASS}
    >
      {describeEnd(view, targetName, knownCount)}
    </p>
  );
}
