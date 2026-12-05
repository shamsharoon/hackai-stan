"use client";

import { useRouter } from "next/navigation";
import { useEffect } from "react";

import { SectionLabel } from "@/components/section-label";
import { Spinner } from "@/components/ui/spinner";
import { useMapProgress } from "@/features/maps/components/useMapProgress";
import type { MapSummary } from "@/features/maps/types";
import type { MapProgress as Progress } from "@/features/research/types";

const ROW_CLASS =
  "border-border flex min-h-9 items-center justify-between gap-4 border-b text-sm last:border-b-0";

// What Autumn is doing right now, in a few words. Autumn's own message is
// often one word ("researching") or empty, so there is always a fallback.
function describeActivity(progress: Progress | undefined): string {
  if (progress === undefined) {
    return "Starting";
  }
  if (progress.autumnError !== null) {
    return `${progress.autumnError.replace(/\.$/, "")}. Trying again.`;
  }

  const running = progress.runs.find((run) => run.status === "RUNNING");
  const message = running?.message ?? null;
  if (message === null || message === "") {
    return "Searching public sources";
  }
  return message.charAt(0).toUpperCase() + message.slice(1);
}

function Stat(props: { label: string; value: number; testId: string }) {
  return (
    <div className={ROW_CLASS}>
      <dt className="text-muted-foreground">{props.label}</dt>
      <dd data-testid={props.testId} className="font-medium tabular-nums">
        {Math.round(props.value).toLocaleString("en-US")}
      </dd>
    </div>
  );
}

// Live progress while a map is being researched. The map page shows this in
// place of the search panel while map.status is MAPPING. When the map turns
// READY it refreshes the page, so the map and search appear.
export function MapProgress(props: { map: MapSummary }) {
  const router = useRouter();
  const query = useMapProgress(props.map.id);
  const progress = query.data;
  const status = progress?.status ?? props.map.status;

  useEffect(() => {
    if (status !== "MAPPING") {
      router.refresh();
    }
  }, [status, router]);

  const research = progress?.runs.find((run) => run.kind === "MAP_RESEARCH");
  const newestPeople = progress?.newestPeople ?? [];

  return (
    <section
      data-testid="map-progress"
      data-status={status}
      aria-live="polite"
      className="flex w-full max-w-md flex-col gap-3"
    >
      <SectionLabel>Mapping</SectionLabel>
      <div className="flex flex-col gap-1">
        <p className="flex items-center gap-2 text-sm font-medium">
          <Spinner className="size-3.5 motion-reduce:animate-none" />
          Researching your network
        </p>
        <p
          data-testid="progress-message"
          className="text-muted-foreground truncate text-[13px]"
        >
          {describeActivity(progress)}
        </p>
      </div>

      <dl className="flex flex-col">
        <Stat
          label="On the map"
          value={progress?.peopleCount ?? props.map.peopleCount}
          testId="progress-people"
        />
        <Stat
          label="Researched so far"
          value={research?.rowsSaved ?? 0}
          testId="progress-researched"
        />
        <Stat
          label="Credits used"
          value={progress?.creditsUsed ?? props.map.creditsUsed}
          testId="progress-credits"
        />
      </dl>

      {newestPeople.length > 0 ? (
        <ul
          data-testid="progress-newest"
          className="text-muted-foreground flex flex-wrap gap-x-3 gap-y-1 text-[13px]"
        >
          {newestPeople.map((person) => (
            <li
              key={person.id}
              className="animate-in fade-in-0 slide-in-from-bottom-1 duration-200 motion-reduce:animate-none"
            >
              {person.name}
            </li>
          ))}
        </ul>
      ) : null}

      <p className="text-muted-foreground text-[13px]">
        Step 1 of 2. Past jobs are added once the map opens.
      </p>
    </section>
  );
}
