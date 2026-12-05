import { SMALL_NETWORK_THRESHOLD } from "@/config/choices";
import type { MapAffiliation, MapPerson } from "@/features/maps/types";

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

export function describeSmallNetwork(knownCount: number): string {
  const people = knownCount === 1 ? "1 person" : `${String(knownCount)} people`;
  return `Your map has ${people}. Here is who to talk to next.`;
}

export function currentJob(person: MapPerson): MapAffiliation | null {
  for (const affiliation of person.affiliations) {
    if (affiliation.kind === "NOW") {
      return affiliation;
    }
  }
  return null;
}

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

export function capitalise(text: string): string {
  return text.charAt(0).toUpperCase() + text.slice(1);
}

export function firstName(name: string): string {
  return name.trim().split(/\s+/)[0] ?? name;
}
