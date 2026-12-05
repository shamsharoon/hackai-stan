"use client";

import { useMutation } from "@tanstack/react-query";
import { X } from "lucide-react";
import { useRouter } from "next/navigation";
import { useRef, useState } from "react";

import { SectionLabel } from "@/components/section-label";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import {
  CREDITS_PER_PERSON_ESTIMATE,
  MAP_TARGET_COUNT,
} from "@/config/choices";
import type { ConnectionStatus } from "@/config/connections";
import type {
  AudienceCounts,
  AudienceInput,
} from "@/features/maps/audience/source";
import { linkLabel, MAX_LINKS, readLinks } from "@/features/maps/links";
import { useTRPC } from "@/trpc/react";

type LoadedAudience = {
  input: AudienceInput;
  name: string;
  counts: AudienceCounts;
};

const ROW_CLASS =
  "border-border flex min-h-11 items-center justify-between gap-4 border-b py-1.5 last:border-b-0";
const QUIET_BUTTON_CLASS =
  "text-muted-foreground hover:text-foreground focus-visible:ring-ring/50 cursor-pointer rounded-sm text-[13px] underline-offset-4 transition-colors duration-150 hover:underline focus-visible:ring-3 focus-visible:outline-none disabled:pointer-events-none disabled:opacity-50";

function plural(count: number, one: string, many: string): string {
  return `${count.toLocaleString("en-US")} ${count === 1 ? one : many}`;
}

function describeCounts(counts: AudienceCounts): string {
  return [
    plural(counts.people, "person", "people"),
    plural(counts.buyers, "buyer", "buyers"),
    plural(counts.commenters, "commenter", "commenters"),
    plural(counts.likers, "liker", "likers"),
  ].join(" · ");
}

function describeCost(peopleCount: number): string {
  if (peopleCount === 0) {
    return "A map takes a few minutes.";
  }
  const credits = peopleCount * CREDITS_PER_PERSON_ESTIMATE;
  return `Up to ${plural(peopleCount, "person", "people")}, about ${credits.toLocaleString("en-US")} credits, a few minutes.`;
}

// Map your network: load the Stan audience, paste public links, or both, then
// start the map. Either one alone is enough.
export function NewMapForm(props: { autumn: ConnectionStatus }) {
  const router = useRouter();
  const trpc = useTRPC();
  const fileInput = useRef<HTMLInputElement>(null);

  const [audience, setAudience] = useState<LoadedAudience | null>(null);
  const [audienceError, setAudienceError] = useState<string | null>(null);
  const [links, setLinks] = useState<string[]>([]);
  const [linkText, setLinkText] = useState("");
  const [linkError, setLinkError] = useState<string | null>(null);

  const readAudience = useMutation(trpc.maps.readAudience.mutationOptions());
  // A second click before the page redraws would start a second paid map.
  const hasSubmitted = useRef(false);
  const createMap = useMutation(
    trpc.maps.create.mutationOptions({
      onSuccess: (map) => {
        router.push(`/maps/${map.mapId}`);
      },
    }),
  );

  const isConnected = props.autumn !== "not_connected";
  const isStarting = createMap.isPending || createMap.isSuccess;
  const isLocked = !isConnected || isStarting;
  const hasSomethingToMap = audience !== null || links.length > 0;
  const peopleCount =
    (audience?.counts.people ?? 0) + (links.length > 0 ? MAP_TARGET_COUNT : 0);

  function loadAudience(input: AudienceInput) {
    setAudienceError(null);
    readAudience.mutate(input, {
      onSuccess: (loaded) => {
        setAudience({ input, name: loaded.name, counts: loaded.counts });
      },
      onError: (error) => {
        setAudienceError(error.message);
      },
    });
  }

  async function chooseFile(file: File | undefined) {
    if (file === undefined) {
      return;
    }
    loadAudience({ kind: "file", name: file.name, text: await file.text() });
  }

  // Moves every link in the text into the list. What is not a link stays in
  // the box, with a note, so it can be fixed.
  function addLinks(text: string): string[] {
    const read = readLinks(text);
    const next = [...links];
    for (const link of read.links) {
      if (!next.includes(link)) {
        next.push(link);
      }
    }

    if (next.length > MAX_LINKS) {
      setLinkError(`A map takes up to ${String(MAX_LINKS)} links.`);
      return links;
    }
    setLinks(next);
    setLinkText(read.rejected.join("\n"));
    setLinkError(
      read.rejected.length > 0
        ? `Not a link: ${read.rejected.join(", ")}`
        : null,
    );
    return next;
  }

  return (
    <form
      data-testid="new-map-form"
      data-autumn={props.autumn}
      className="flex flex-col gap-8"
      onSubmit={(event) => {
        event.preventDefault();
        const allLinks = linkText.trim() === "" ? links : addLinks(linkText);
        if (audience === null && allLinks.length === 0) {
          return;
        }
        if (hasSubmitted.current) {
          return;
        }
        hasSubmitted.current = true;
        createMap.mutate(
          { links: allLinks, audience: audience?.input ?? null },
          {
            onError: () => {
              hasSubmitted.current = false;
            },
          },
        );
      }}
    >
      <section className="flex flex-col gap-2">
        <SectionLabel>Audience</SectionLabel>
        <input
          ref={fileInput}
          data-testid="new-map-file"
          type="file"
          accept=".json,.csv,application/json,text/csv"
          aria-label="Stan audience file"
          className="sr-only"
          tabIndex={-1}
          onChange={(event) => {
            void chooseFile(event.target.files?.[0]);
            event.target.value = "";
          }}
        />
        {audience === null ? (
          <div className="flex flex-col items-start gap-2.5">
            <Button
              data-testid="new-map-choose-file"
              type="button"
              variant="outline"
              size="lg"
              disabled={isLocked || readAudience.isPending}
              onClick={() => fileInput.current?.click()}
            >
              {readAudience.isPending
                ? "Reading"
                : "Choose a Stan audience file"}
            </Button>
            <button
              data-testid="new-map-demo-audience"
              type="button"
              className={QUIET_BUTTON_CLASS}
              disabled={isLocked || readAudience.isPending}
              onClick={() => {
                loadAudience({ kind: "demo" });
              }}
            >
              Use the demo audience
            </button>
          </div>
        ) : (
          <div data-testid="new-map-audience" className={ROW_CLASS}>
            <div className="flex min-w-0 flex-col gap-0.5">
              <span className="truncate text-sm font-medium">
                {audience.name}
              </span>
              <span
                data-testid="new-map-audience-counts"
                className="text-muted-foreground text-[13px] tabular-nums"
              >
                {describeCounts(audience.counts)}
              </span>
            </div>
            <Button
              type="button"
              variant="ghost"
              size="sm"
              disabled={isStarting}
              onClick={() => {
                setAudience(null);
              }}
            >
              Remove
            </Button>
          </div>
        )}
        {audienceError !== null ? (
          <p
            data-testid="new-map-audience-error"
            className="text-destructive text-[13px]"
          >
            {audienceError}
          </p>
        ) : null}
      </section>

      <section className="flex flex-col gap-2">
        <SectionLabel>Public links</SectionLabel>
        <Textarea
          data-testid="new-map-links"
          aria-label="Public links"
          placeholder="Paste your public links, one per line"
          rows={2}
          className="min-h-0 resize-none"
          disabled={isLocked}
          value={linkText}
          onChange={(event) => {
            setLinkText(event.target.value);
          }}
          onPaste={(event) => {
            event.preventDefault();
            addLinks(`${linkText}\n${event.clipboardData.getData("text")}`);
          }}
          onKeyDown={(event) => {
            if (event.key === "Enter" && linkText.trim() !== "") {
              event.preventDefault();
              addLinks(linkText);
            }
          }}
          onBlur={() => {
            if (linkText.trim() !== "") {
              addLinks(linkText);
            }
          }}
        />
        {linkError !== null ? (
          <p
            data-testid="new-map-link-error"
            className="text-destructive text-[13px]"
          >
            {linkError}
          </p>
        ) : null}
        {links.length > 0 ? (
          <ul data-testid="new-map-link-list" className="flex flex-col">
            {links.map((link) => (
              <li key={link} data-testid="new-map-link" className={ROW_CLASS}>
                <span className="min-w-0 truncate text-sm">
                  {linkLabel(link)}
                </span>
                <Button
                  type="button"
                  variant="ghost"
                  size="icon-sm"
                  aria-label={`Remove ${linkLabel(link)}`}
                  disabled={isStarting}
                  onClick={() => {
                    setLinks(links.filter((kept) => kept !== link));
                  }}
                >
                  <X />
                </Button>
              </li>
            ))}
          </ul>
        ) : null}
      </section>

      <div className="flex flex-col gap-2">
        <Button
          data-testid="new-map-submit"
          type="submit"
          size="lg"
          className="self-start"
          disabled={isLocked || (!hasSomethingToMap && linkText.trim() === "")}
        >
          {isStarting ? "Starting" : "Map my network"}
        </Button>
        {createMap.isError ? (
          <p
            data-testid="new-map-error"
            className="text-destructive text-[13px]"
          >
            {createMap.error.message}
          </p>
        ) : (
          <p
            data-testid="new-map-cost"
            className="text-muted-foreground text-[13px] tabular-nums"
          >
            {describeCost(peopleCount)}
          </p>
        )}
      </div>
    </form>
  );
}
