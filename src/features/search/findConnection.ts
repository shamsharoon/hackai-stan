import { extractTarget } from "@/features/ai/extractTarget";
import {
  searchPeople,
  type PeopleSearch,
  type SearchPeopleInput,
} from "@/features/search/searchPeople";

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
    return { ...secondSearch, target: extracted.val };
  }
  return secondSearch;
}
