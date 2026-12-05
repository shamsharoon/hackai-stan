import { extractTarget } from "@/features/ai/extractTarget";
import {
  searchPeople,
  type PeopleSearch,
  type SearchPeopleInput,
} from "@/features/search/searchPeople";

// The search every caller uses: the web procedure, the MCP tool and the in-app
// agent. They pass the people on a saved map and get the same top path.
//
// When the query names nothing on the map and a model key is set, the model
// reads the query once and the map is searched again with the name it gives.
// Without a key, or when the model fails, the plain search stands.
export async function findConnection(
  input: SearchPeopleInput,
): Promise<PeopleSearch> {
  const plainSearch = searchPeople(input);
  if (plainSearch.outcome !== "none") {
    return plainSearch;
  }

  const extracted = await extractTarget(input.query, input.goal);
  if (extracted.err) {
    return plainSearch;
  }

  const secondSearch = searchPeople({ ...input, query: extracted.val.name });
  if (secondSearch.outcome === "none") {
    // Still off the map. The model's reading of the target is the better one
    // to hand to a second hop.
    return { ...secondSearch, target: extracted.val };
  }
  return secondSearch;
}
