"use client";

import { Search } from "lucide-react";

import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Spinner } from "@/components/ui/spinner";
import { ToggleGroup, ToggleGroupItem } from "@/components/ui/toggle-group";
import type { Goal } from "@/features/maps/types";
import {
  GOAL_OPTIONS,
  goalFromSwitch,
  goalOption,
} from "@/features/search/goals";

// The goal switch, the search box and a few searches to try. Owns no state:
// the workbench holds the query and the goal.
export function SearchBar(props: {
  query: string;
  goal: Goal;
  examples: string[];
  searching: boolean;
  // A failed search says why here, under the box it was typed in.
  errorMessage: string | null;
  onQueryChange: (query: string) => void;
  onGoalChange: (goal: Goal) => void;
  onSubmit: () => void;
  onPickExample: (example: string) => void;
}) {
  const option = goalOption(props.goal);

  return (
    <form
      data-testid="search-form"
      className="flex flex-col gap-2"
      onSubmit={(event) => {
        event.preventDefault();
        props.onSubmit();
      }}
    >
      <div className="flex flex-col gap-2 md:flex-row md:items-center">
        <ToggleGroup
          data-testid="goal-switch"
          aria-label="Goal"
          spacing={1}
          value={[props.goal]}
          onValueChange={(pressed) => {
            // Pressing the goal that is already on would clear it. One goal
            // is always on.
            const next = goalFromSwitch(pressed[0]);
            if (next !== null) {
              props.onGoalChange(next);
            }
          }}
        >
          {GOAL_OPTIONS.map((goal) => (
            <ToggleGroupItem
              key={goal.goal}
              value={goal.goal}
              data-testid={`goal-${goal.goal.toLowerCase()}`}
              className="text-muted-foreground aria-pressed:bg-secondary aria-pressed:text-foreground h-10 cursor-pointer px-3 transition-colors duration-150"
            >
              {goal.label}
            </ToggleGroupItem>
          ))}
        </ToggleGroup>

        <div className="relative flex-1">
          <Search
            aria-hidden="true"
            className="text-foreground/40 pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2"
          />
          <Input
            data-testid="search-input"
            type="search"
            aria-label="Who do you want to reach?"
            placeholder={option.placeholder}
            value={props.query}
            autoComplete="off"
            enterKeyHint="search"
            className="h-10 pl-9 md:text-[15px]"
            onChange={(event) => {
              props.onQueryChange(event.target.value);
            }}
          />
        </div>

        <Button
          data-testid="search-submit"
          type="submit"
          size="lg"
          className="h-10 px-4"
          disabled={props.query.trim() === "" || props.searching}
        >
          {props.searching ? <Spinner data-icon="inline-start" /> : null}
          Search
        </Button>
      </div>

      <div className="flex min-h-6 flex-wrap items-center gap-x-1 gap-y-1 text-[13px]">
        {props.errorMessage === null ? (
          <span data-testid="goal-hint" className="text-muted-foreground mr-2">
            {option.hint}
          </span>
        ) : (
          <span
            data-testid="search-error"
            role="alert"
            className="text-destructive mr-2"
          >
            {props.errorMessage}
          </span>
        )}
        {props.examples.map((example) => (
          <Button
            key={example}
            type="button"
            data-testid="example-search"
            variant="ghost"
            size="xs"
            className="text-foreground/70 font-normal"
            onClick={() => {
              props.onPickExample(example);
            }}
          >
            {example}
          </Button>
        ))}
      </div>
    </form>
  );
}
