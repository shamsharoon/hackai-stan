import type { MapPerson } from "@/features/maps/types";
import { buildDraft } from "@/features/search/draft";
import type { Draft, SearchResult } from "@/features/search/schema";

export function draftEachPath(
  search: SearchResult,
  people: MapPerson[],
  creatorName: string,
): Record<string, Draft> {
  const peopleById = new Map<string, MapPerson>();
  for (const person of people) {
    peopleById.set(person.id, person);
  }

  const drafts: Record<string, Draft> = {};
  for (const [index, path] of search.paths.entries()) {
    if (index === 0 && search.draft !== null) {
      drafts[path.personId] = search.draft;
      continue;
    }

    const recipient = peopleById.get(path.viaPersonId ?? path.personId);
    if (recipient === undefined) {
      continue;
    }
    drafts[path.personId] = buildDraft({
      path,
      recipient,
      target: search.target,
      goal: search.goal,
      creatorName,
    });
  }
  return drafts;
}
