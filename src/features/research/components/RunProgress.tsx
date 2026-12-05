"use client";

import { useQuery } from "@tanstack/react-query";
import { useEffect, useState } from "react";

import { Spinner } from "@/components/ui/spinner";
import type { RunProgress } from "@/features/research/types";
import { useTRPC } from "@/trpc/react";

// Live progress for one research run that a search started: a second hop or a
// Grow run. Both panels show the same thing, so it lives here once.

const POLL_MS = 2_000;

// The run as it stands now. It reads the same progress query as the mapping
// screen, so each poll also moves the research forward on the server. Polling
// stops when the run ends and pauses while the tab is hidden. A null runId
// asks for nothing.
export function useRunProgress(mapId: string, runId: string | null) {
  const trpc = useTRPC();
  const query = useQuery(
    trpc.research.progress.queryOptions(
      { mapId },
      {
        enabled: runId !== null,
        staleTime: 0,
        refetchInterval: (latest) => {
          const run = latest.state.data?.runs.find(
            (candidate) => candidate.id === runId,
          );
          // A run that is not in the answer yet was started a moment ago.
          return run === undefined || run.status === "RUNNING"
            ? POLL_MS
            : false;
        },
        refetchIntervalInBackground: false,
      },
    ),
  );

  const run = query.data?.runs.find((candidate) => candidate.id === runId);
  return { run, autumnError: query.data?.autumnError ?? null };
}

// Seconds since `since`, ticking once a second. Null until the first tick, so
// the server and the browser render the same.
function useSecondsSince(since: Date): number | null {
  const [now, setNow] = useState<number | null>(null);
  useEffect(() => {
    const timer = setInterval(() => {
      setNow(Date.now());
    }, 1_000);
    return () => {
      clearInterval(timer);
    };
  }, []);

  if (now === null) {
    return null;
  }
  return Math.max(0, Math.floor((now - since.getTime()) / 1000));
}

function formatClock(seconds: number | null): string {
  if (seconds === null) {
    return "";
  }
  const rest = String(seconds % 60).padStart(2, "0");
  return `${String(Math.floor(seconds / 60))}:${rest}`;
}

export function formatCredits(credits: number): string {
  const rounded = Math.round(credits);
  return `${rounded.toLocaleString("en-US")} ${rounded === 1 ? "credit" : "credits"}`;
}

// Real Autumn only names its stage while it works, in one word.
const STAGE_LINES: Record<string, string> = {
  queued: "Waiting for Autumn to start",
  planning: "Planning where to look",
  researching: "Reading public pages",
};

function describeStage(
  run: RunProgress,
  autumnError: string | null,
  fallback: string,
): string {
  if (autumnError !== null) {
    return `${autumnError.replace(/\.$/, "")}. Trying again.`;
  }
  const message = run.message?.trim() ?? "";
  if (message === "") {
    return fallback;
  }
  if (!message.includes(" ")) {
    return STAGE_LINES[message.toLowerCase()] ?? fallback;
  }
  return message;
}

const ROW_CLASS =
  "border-border flex min-h-9 items-center justify-between gap-4 border-b text-sm last:border-b-0";

// What a running run is doing, how long it has been at it and what it has
// cost so far. Autumn's numbers can stand still for a while, and the clock
// shows the screen is alive.
export function RunProgressBlock(props: {
  title: string;
  run: RunProgress;
  autumnError: string | null;
  // Shown when Autumn says nothing about what it is doing.
  fallbackStage: string;
  // How long a run like this usually takes, and when it is stopped.
  usualSeconds: number;
  timeoutMs: number;
  // Shown between what the run is doing and its numbers.
  children?: React.ReactNode;
}) {
  const { title, run, autumnError, fallbackStage, usualSeconds } = props;
  const seconds = useSecondsSince(run.createdAt);
  const isSlow = seconds !== null && seconds > usualSeconds * 1.5;
  const stopMinutes = String(Math.round(props.timeoutMs / 60_000));

  return (
    <div className="flex flex-col gap-2">
      <div className="flex flex-col gap-1">
        <p className="flex items-center gap-2 text-sm font-medium">
          <Spinner className="size-3.5 motion-reduce:animate-none" />
          {title}
        </p>
        <p
          data-testid="run-stage"
          aria-live="polite"
          className="text-muted-foreground truncate text-[13px]"
        >
          {describeStage(run, autumnError, fallbackStage)}
        </p>
      </div>

      {props.children}

      <dl className="flex flex-col">
        <div className={ROW_CLASS}>
          <dt className="text-muted-foreground">Time</dt>
          <dd data-testid="run-time" className="font-medium tabular-nums">
            {formatClock(seconds)}
          </dd>
        </div>
        <div className={ROW_CLASS}>
          <dt className="text-muted-foreground">Credits used</dt>
          <dd data-testid="run-credits" className="font-medium tabular-nums">
            {Math.round(run.creditsUsed).toLocaleString("en-US")}
          </dd>
        </div>
      </dl>

      <p data-testid="run-hint" className="text-muted-foreground text-[12px]">
        {isSlow
          ? `Taking longer than usual. It stops by itself after ${stopMinutes} minutes.`
          : `Usually about ${describeDuration(usualSeconds)}.`}
      </p>
    </div>
  );
}

function describeDuration(seconds: number): string {
  if (seconds < 90) {
    return "a minute";
  }
  return `${String(Math.round(seconds / 60))} minutes`;
}
