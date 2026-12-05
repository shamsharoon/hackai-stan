import { X } from "lucide-react";

import { SectionLabel } from "@/components/section-label";
import { Button } from "@/components/ui/button";
import { describeInteractions } from "@/features/maps/interactions";
import type {
  AffiliationKind,
  Interactions,
  MapAffiliation,
  MapPerson,
} from "@/features/maps/types";
import { shortUrl, SourceLink } from "@/features/search/components/SourceLink";

const KIND_WORDS: Record<AffiliationKind, string> = {
  NOW: "now",
  BEFORE: "before",
  COLLAB: "collab",
};

// A fixed locale and time zone, so the server and the browser print the same day.
const DAY_FORMAT = new Intl.DateTimeFormat("en-CA", {
  month: "short",
  day: "numeric",
  year: "numeric",
  timeZone: "UTC",
});

// "Oct 12, 2026" from "2026-10-12".
function formatDay(isoDay: string): string {
  const day = new Date(`${isoDay}T00:00:00Z`);
  if (Number.isNaN(day.getTime())) {
    return isoDay;
  }
  return DAY_FORMAT.format(day);
}

function listInteractions(interactions: Interactions): string[] {
  const lines: string[] = [];
  for (const purchase of interactions.bought) {
    lines.push(`Bought ${purchase.product} · ${formatDay(purchase.date)}`);
  }
  const { comments, likes } = interactions;
  if (comments !== null && comments.count > 0) {
    const times = comments.count === 1 ? "once" : `${comments.count} times`;
    lines.push(`Commented ${times} · last on ${formatDay(comments.lastDate)}`);
  }
  if (likes !== null && likes.count > 0) {
    const posts = likes.count === 1 ? "1 post" : `${likes.count} posts`;
    lines.push(`Liked ${posts}`);
  }
  return lines;
}

// The lines under "How you know them", most telling first.
function listTies(person: MapPerson, via: MapPerson | null): string[] {
  const ties: string[] = [];
  if (via !== null) {
    ties.push(`Through ${via.name}`);
  }

  // An audience member's relation is the short form of their interactions,
  // which the lines below spell out with dates.
  const summary = describeInteractions(person.interactions);
  const relation = person.relation?.trim() ?? "";
  if (relation !== "" && relation.toLowerCase() !== summary?.toLowerCase()) {
    ties.push(relation);
  }
  ties.push(...listInteractions(person.interactions));

  if (person.kind === "TO_MEET" && person.suggestion !== null) {
    ties.push(person.suggestion.action);
  }
  return ties;
}

function AffiliationRow(props: { affiliation: MapAffiliation }) {
  const { affiliation } = props;
  return (
    <li
      data-testid="person-affiliation"
      data-kind={affiliation.kind}
      className="border-border flex min-h-11 items-center justify-between gap-3 border-b py-1.5 last:border-b-0"
    >
      <div className="flex min-w-0 flex-col">
        <span className="truncate text-sm">
          <span className="font-medium">{affiliation.entityName}</span>
          <span className="text-muted-foreground">
            {" · "}
            {KIND_WORDS[affiliation.kind]}
          </span>
        </span>
        {affiliation.role === null ? null : (
          <span className="text-muted-foreground truncate text-[12px]">
            {affiliation.role}
          </span>
        )}
      </div>
      {affiliation.sourceUrl === null ? null : (
        <SourceLink
          href={affiliation.sourceUrl}
          data-testid="person-affiliation-source"
          className="shrink-0"
        >
          Source
        </SourceLink>
      )}
    </li>
  );
}

// Everything the map knows about one person, with where each fact came from.
export function PersonDetail(props: {
  person: MapPerson;
  // The person they come through, for someone two steps away.
  via: MapPerson | null;
  onClose: () => void;
}) {
  const { person, via, onClose } = props;
  const ties = listTies(person, via);

  return (
    <section
      data-testid="person-detail"
      data-person-id={person.id}
      className="animate-in fade-in-0 slide-in-from-bottom-1 ease-soft flex flex-col gap-5 duration-200"
    >
      <div className="flex items-start justify-between gap-3">
        <div className="flex min-w-0 flex-col gap-0.5">
          <h2 className="flex items-baseline gap-2 text-base font-medium">
            <span data-testid="person-name" className="truncate">
              {person.name}
            </span>
            {person.cached ? (
              <span
                data-testid="person-cached"
                className="text-foreground/40 font-mono text-[10px] tracking-[0.14em] uppercase"
              >
                cached
              </span>
            ) : null}
          </h2>
          {person.currentRole === null ? null : (
            <p
              data-testid="person-role"
              className="text-muted-foreground text-[13px]"
            >
              {person.currentRole}
            </p>
          )}
        </div>
        <Button
          type="button"
          data-testid="person-close"
          variant="ghost"
          size="icon-sm"
          aria-label="Close"
          onClick={onClose}
        >
          <X aria-hidden="true" />
        </Button>
      </div>

      {ties.length === 0 ? null : (
        <div className="flex flex-col gap-2">
          <SectionLabel as="h3">How you know them</SectionLabel>
          <ul data-testid="person-ties" className="flex flex-col gap-1">
            {ties.map((tie, index) => (
              <li key={`${String(index)}-${tie}`} className="text-[13px]">
                {tie}
              </li>
            ))}
          </ul>
        </div>
      )}

      {person.affiliations.length === 0 ? null : (
        <div className="flex flex-col gap-1">
          <SectionLabel as="h3">Where they work</SectionLabel>
          <ul className="flex flex-col">
            {person.affiliations.map((affiliation) => (
              <AffiliationRow key={affiliation.id} affiliation={affiliation} />
            ))}
          </ul>
        </div>
      )}

      {person.profileLinks.length === 0 ? null : (
        <div className="flex flex-col gap-2">
          <SectionLabel as="h3">Profiles</SectionLabel>
          <ul className="flex flex-col gap-1">
            {person.profileLinks.map((link) => (
              <li key={link} className="min-w-0">
                <SourceLink
                  href={link}
                  data-testid="person-profile"
                  className="text-[13px]"
                >
                  {shortUrl(link)}
                </SourceLink>
              </li>
            ))}
          </ul>
        </div>
      )}

      {person.sources.length === 0 ? null : (
        <div className="flex flex-col gap-2">
          <SectionLabel as="h3">Found in</SectionLabel>
          <ul className="flex flex-wrap gap-x-3 gap-y-1">
            {person.sources.map((source) => (
              <li key={source.url} className="min-w-0">
                <SourceLink
                  href={source.url}
                  data-testid="person-source"
                  className="text-[13px]"
                >
                  {source.label}
                </SourceLink>
              </li>
            ))}
          </ul>
        </div>
      )}
    </section>
  );
}
