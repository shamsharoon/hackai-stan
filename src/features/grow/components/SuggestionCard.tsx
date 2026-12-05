"use client";

import { useState } from "react";

import { CopyButton } from "@/components/copy-button";
import { Textarea } from "@/components/ui/textarea";
import type { GrowSuggestion } from "@/features/grow/types";
import { shortUrl, SourceLink } from "@/features/search/components/SourceLink";

const ORIGIN_LABELS: Record<GrowSuggestion["origin"], string> = {
  new: "New",
  map: "On your map",
};

const DRAFT_LABELS: Record<GrowSuggestion["draftKind"], string> = {
  comment: "Comment",
  email: "Email",
};

// One person to talk to next: why them, what to do first, where, and the
// words to use. The words can be changed before they are copied.
export function SuggestionCard(props: { suggestion: GrowSuggestion }) {
  const { suggestion } = props;
  const [draft, setDraft] = useState(suggestion.draft);

  return (
    <li
      data-testid="grow-suggestion"
      data-origin={suggestion.origin}
      className="border-border animate-in fade-in-0 slide-in-from-bottom-1 ease-soft flex flex-col gap-2 border-b py-3 duration-200 first:pt-1 last:border-b-0 motion-reduce:animate-none"
    >
      <div className="flex flex-col gap-0.5">
        <div className="flex items-baseline justify-between gap-3">
          <span
            data-testid="grow-name"
            className="min-w-0 truncate text-sm font-medium"
          >
            {suggestion.name}
          </span>
          <span
            data-testid="grow-origin"
            className="text-foreground/40 shrink-0 font-mono text-[10px] tracking-[0.14em] uppercase"
          >
            {ORIGIN_LABELS[suggestion.origin]}
          </span>
        </div>
        {suggestion.role === null ? null : (
          <p className="text-muted-foreground truncate text-[12px]">
            {suggestion.role}
          </p>
        )}
      </div>

      <p data-testid="grow-why" className="text-foreground/85 text-[13px]">
        {suggestion.why}
      </p>

      <div className="flex flex-col gap-0.5">
        <p data-testid="grow-action" className="text-[13px] font-medium">
          {suggestion.action}
        </p>
        {suggestion.url === null ? null : (
          <SourceLink href={suggestion.url} data-testid="grow-link">
            {shortUrl(suggestion.url)}
          </SourceLink>
        )}
      </div>

      <Textarea
        data-testid="grow-draft"
        aria-label={`${DRAFT_LABELS[suggestion.draftKind]} to ${suggestion.name}`}
        value={draft}
        className="min-h-20 resize-none text-[13px] leading-5 md:text-[13px]"
        onChange={(event) => {
          setDraft(event.target.value);
        }}
      />
      <div>
        <CopyButton data-testid="grow-copy" value={draft} />
      </div>
    </li>
  );
}
