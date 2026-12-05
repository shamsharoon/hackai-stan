"use client";

import { useMutation } from "@tanstack/react-query";
import { useRouter } from "next/navigation";
import { useEffect, useRef } from "react";

import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
  AlertDialogTrigger,
} from "@/components/ui/alert-dialog";
import { Button } from "@/components/ui/button";
import { Spinner } from "@/components/ui/spinner";
import { useMapProgress } from "@/features/maps/components/useMapProgress";
import type { MapSummary } from "@/features/maps/types";
import type { RunProgress } from "@/features/research/types";
import { useTRPC } from "@/trpc/react";

const NOTE_CLASS = "text-muted-foreground text-[13px]";

// A quiet line for a map that is open while something is still going on behind
// it: "Adding past jobs" while that pass runs, then gone. It keeps the pass
// moving, and refreshes the page once at the end so the new past-job lines
// show. It also says so when research stopped early.
export function MapRunNote(props: { map: MapSummary }) {
  const router = useRouter();
  const progress = useMapProgress(props.map.id);

  let pastJobs: RunProgress | undefined;
  for (const run of progress.data?.runs ?? []) {
    if (run.kind === "PAST_JOBS") {
      pastJobs = run;
    }
  }
  const isAdding =
    props.map.status === "READY" && pastJobs?.status === "RUNNING";

  const wasAdding = useRef(false);
  useEffect(() => {
    if (wasAdding.current && !isAdding) {
      router.refresh();
    }
    wasAdding.current = isAdding;
  }, [isAdding, router]);

  if (isAdding) {
    return (
      <p
        data-testid="past-jobs-indicator"
        className={`${NOTE_CLASS} flex items-center gap-1.5`}
      >
        <Spinner className="size-3 motion-reduce:animate-none" />
        Adding past jobs
      </p>
    );
  }
  if (props.map.failureReason !== null) {
    return (
      <p data-testid="map-failure" className={NOTE_CLASS}>
        {props.map.status === "FAILED"
          ? "Mapping failed."
          : "Research stopped early."}{" "}
        {props.map.failureReason}
      </p>
    );
  }
  if (pastJobs?.status === "FAILED") {
    return (
      <p data-testid="past-jobs-failed" className={NOTE_CLASS}>
        Past jobs were not added. {pastJobs.error}
      </p>
    );
  }
  return null;
}

function DeleteMapButton(props: { map: MapSummary }) {
  const router = useRouter();
  const trpc = useTRPC();
  const deleteMap = useMutation(
    trpc.maps.delete.mutationOptions({
      onSuccess: () => {
        router.push("/maps/new");
        router.refresh();
      },
    }),
  );
  const isDeleting = deleteMap.isPending || deleteMap.isSuccess;

  return (
    <AlertDialog>
      <AlertDialogTrigger
        render={<Button data-testid="delete-map" variant="ghost" size="sm" />}
      >
        Delete map
      </AlertDialogTrigger>
      <AlertDialogContent data-testid="delete-map-dialog">
        <AlertDialogHeader>
          <AlertDialogTitle>Delete this map?</AlertDialogTitle>
          <AlertDialogDescription>
            {props.map.name}, its people and its searches are removed. This
            cannot be undone.
          </AlertDialogDescription>
        </AlertDialogHeader>
        {deleteMap.isError ? (
          <p
            data-testid="delete-map-error"
            className="text-destructive text-sm"
          >
            {deleteMap.error.message}
          </p>
        ) : null}
        <AlertDialogFooter>
          <AlertDialogCancel disabled={isDeleting}>Cancel</AlertDialogCancel>
          <AlertDialogAction
            data-testid="delete-map-confirm"
            variant="destructive"
            disabled={isDeleting}
            onClick={() => {
              deleteMap.mutate({ mapId: props.map.id });
            }}
          >
            {isDeleting ? "Deleting" : "Delete map"}
          </AlertDialogAction>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  );
}

// Actions for one map, shown in the map page header. Hidden for the demo map,
// which belongs to no one.
export function MapActions(props: { map: MapSummary }) {
  if (props.map.isDemo) {
    return null;
  }

  return (
    <div data-testid="map-actions" className="flex items-center gap-3">
      <MapRunNote map={props.map} />
      <DeleteMapButton map={props.map} />
    </div>
  );
}
