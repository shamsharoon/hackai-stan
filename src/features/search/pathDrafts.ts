import type { MapPerson } from "@/features/maps/types";
import { buildDraft } from "@/features/search/draft";
import type { Draft, SearchResult } from "@/features/search/schema";

// The template ask for every path of a search, keyed by the path's personId.
// The page shows the right one when the creator picks a path further down.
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
    // The top path keeps the ask the search itself wrote, so the page, the
    // MCP tool and the agent all show the same words.
    if (index === 0 && search.draft !== null) {
      drafts[path.personId] = search.draft;
      continue;
    }

    // The ask goes to the person the creator knows.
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
