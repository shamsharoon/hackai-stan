import { SECOND_HOP_CONNECTIONS } from "@/config/choices";
import { capitalise, currentJob } from "@/features/grow/network";
import { describeInteractions } from "@/features/maps/interactions";
import type { MapPerson } from "@/features/maps/types";
import { readTie, scorePath, type Tie } from "@/features/search/tieStrength";

export type SecondHopPick = {
  personId: string;
  name: string;
  reason: string;
  profileLink: string | null;
  company: string | null;
};

type Scored = { pick: SecondHopPick; readable: number; strength: number };

function describePick(
  person: MapPerson,
  tie: Tie,
  company: string | null,
): string {
  const interactions = describeInteractions(person.interactions);
  const isCollaborator = tie.signals.includes("collaborator");
  const how =
    isCollaborator && person.relation !== null
      ? capitalise(person.relation)
      : (interactions ?? "On your map");
  if (company === null) {
    return how;
  }
  return `${how} · at ${company}`;
}

function readableLink(person: MapPerson): string | null {
  for (const link of person.profileLinks) {
    if (!link.toLowerCase().includes("linkedin.com")) {
      return link;
    }
  }
  return person.profileLinks[0] ?? null;
}

function byUsefulness(a: Scored, b: Scored): number {
  if (a.readable !== b.readable) {
    return b.readable - a.readable;
  }
  if (a.strength !== b.strength) {
    return b.strength - a.strength;
  }
  return a.pick.name.localeCompare(b.pick.name);
}

export function pickConnections(
  people: MapPerson[],
  now: Date = new Date(),
): SecondHopPick[] {
  const scored: Scored[] = [];
  for (const person of people) {
    if (person.kind !== "KNOWN" || person.hop !== 1) {
      continue;
    }

    const tie = readTie(person);
    const company = currentJob(person)?.entityName ?? null;
    const profileLink = readableLink(person);
    scored.push({
      pick: {
        personId: person.id,
        name: person.name,
        reason: describePick(person, tie, company),
        profileLink,
        company,
      },
      readable: Number(profileLink !== null) + Number(company !== null),
      strength: scorePath({ tie, edgeKind: "NOW", hop: 1, now }),
    });
  }

  scored.sort(byUsefulness);
  const picks: SecondHopPick[] = [];
  for (const entry of scored.slice(0, SECOND_HOP_CONNECTIONS)) {
    picks.push(entry.pick);
  }
  return picks;
}
