import { Err, Ok, type Result } from "ts-results";

import { describeRole } from "@/features/grow/network";
import { suggestFromMap } from "@/features/grow/suggestFromMap";
import type { GrowSuggestion, GrowSuggestions } from "@/features/grow/types";
import { DB_UTILS as MAPS_DB } from "@/features/maps/db/dbUtils";
import { toEntityKey } from "@/features/maps/keys";
import type { MapPerson } from "@/features/maps/types";
import { DB_UTILS as SEARCH_DB } from "@/features/search/db/dbUtils";
import { NotFoundError, type DBError } from "@/server/errors";

// The people to meet that research found for this target. saveGrowPeople
// writes the target into sharedContext.
function suggestedFor(
  people: MapPerson[],
  targetName: string,
): GrowSuggestion[] {
  const targetKey = toEntityKey(targetName);
  const suggestions: GrowSuggestion[] = [];
  for (const person of people) {
    const { suggestion, sharedContext } = person;
    if (
      person.kind !== "TO_MEET" ||
      suggestion === null ||
      sharedContext === null ||
      toEntityKey(sharedContext) !== targetKey
    ) {
      continue;
    }
    suggestions.push({
      id: person.id,
      origin: "new",
      name: person.name,
      role: describeRole(person),
      why: person.relation ?? "One step from where you want to be.",
      action: suggestion.action,
      url: suggestion.url ?? person.profileLinks[0] ?? null,
      draftKind: suggestion.draftKind,
      draft: suggestion.draft,
    });
  }
  return suggestions;
}

// What Grow your network shows: the new people research found for the search's
// target, or, when there are none, who to talk to next on the map itself. A
// null searchId is a small map nobody has searched yet.
export async function getGrowSuggestions(input: {
  viewerId: string;
  mapId: string;
  searchId: string | null;
}): Promise<Result<GrowSuggestions, DBError | NotFoundError>> {
  const loaded = await MAPS_DB.getMapForViewer(input.mapId, input.viewerId);
  if (loaded.err) {
    return Err(loaded.val);
  }
  const people = loaded.val.people;

  let targetName: string | null = null;
  if (input.searchId !== null) {
    const search = await SEARCH_DB.getSearch(input.searchId);
    if (search.err) {
      return Err(search.val);
    }
    if (search.val.mapId !== input.mapId) {
      return Err(new NotFoundError("Search not found."));
    }
    targetName = search.val.target.name;
  }

  if (targetName !== null) {
    const found = suggestedFor(people, targetName);
    if (found.length > 0) {
      return Ok({ source: "research", suggestions: found });
    }
  }
  return Ok({
    source: "map",
    suggestions: suggestFromMap(people, targetName),
  });
}
