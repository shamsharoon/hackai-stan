import { SMALL_NETWORK_THRESHOLD } from "@/config/choices";
import type { MapAffiliation, MapPerson } from "@/features/maps/types";

// How many people the creator has on the map. People to meet are suggestions,
// not people they know yet, so they do not make a small network bigger.
export function countKnown(people: MapPerson[]): number {
  let count = 0;
  for (const person of people) {
    if (person.kind === "KNOWN") {
      count += 1;
    }
  }
  return count;
}

export function isSmallNetwork(people: MapPerson[]): boolean {
  return countKnown(people) < SMALL_NETWORK_THRESHOLD;
}

// Why a small map is shown Grow your network instead of paths.
export function describeSmallNetwork(knownCount: number): string {
  const people = knownCount === 1 ? "1 person" : `${String(knownCount)} people`;
  return `Your map has ${people}. Here is who to talk to next.`;
}

// Where someone works now. Null when the map does not say.
export function currentJob(person: MapPerson): MapAffiliation | null {
  for (const affiliation of person.affiliations) {
    if (affiliation.kind === "NOW") {
      return affiliation;
    }
  }
  return null;
}

// "Partnerships Manager · Figma". Null when the map knows neither.
export function describeRole(person: MapPerson): string | null {
  const job = currentJob(person);
  const parts: string[] = [];
  if (person.currentRole !== null) {
    parts.push(person.currentRole);
  }
  if (job !== null) {
    parts.push(job.entityName);
  }
  return parts.length === 0 ? null : parts.join(" · ");
}

// Research writes a relation in lower case ("hackathon teammate"). On a line
// of its own it starts with a capital.
export function capitalise(text: string): string {
  return text.charAt(0).toUpperCase() + text.slice(1);
}

export function firstName(name: string): string {
  return name.trim().split(/\s+/)[0] ?? name;
}
