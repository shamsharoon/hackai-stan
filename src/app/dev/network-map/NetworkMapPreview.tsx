"use client";

import { useState } from "react";

import { Button } from "@/components/ui/button";
import { NetworkMap } from "@/features/map-view/NetworkMap";

import { PREVIEW_STATES } from "./fixture";

export function NetworkMapPreview() {
  const [stateId, setStateId] = useState("idle");
  const [selectedId, setSelectedId] = useState<string | null>(null);

  const state = PREVIEW_STATES.find((candidate) => candidate.id === stateId);
  if (state === undefined) {
    return null;
  }
  const selected = state.people.find((person) => person.id === selectedId);

  return (
    <main className="mx-auto flex w-full max-w-[1400px] flex-col gap-4 px-4 py-8 sm:px-6">
      <div className="flex flex-wrap items-center gap-1">
        {PREVIEW_STATES.map((option) => (
          <Button
            key={option.id}
            data-testid={`preview-state-${option.id}`}
            variant="ghost"
            size="sm"
            aria-pressed={option.id === stateId}
            className="aria-pressed:bg-muted"
            onClick={() => {
              setStateId(option.id);
              setSelectedId(null);
            }}
          >
            {option.label}
          </Button>
        ))}
        <p
          data-testid="preview-selected"
          className="text-muted-foreground ml-auto text-[13px]"
        >
          {selected === undefined
            ? "Click a person"
            : `Selected ${selected.name}`}
        </p>
      </div>
      <NetworkMap
        people={state.people}
        highlight={state.highlight}
        onSelectPerson={setSelectedId}
      />
    </main>
  );
}
