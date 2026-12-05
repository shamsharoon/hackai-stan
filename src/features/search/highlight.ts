import type { Highlight } from "@/features/map-view/types";
import type { Path } from "@/features/search/schema";

type HighlightPath = Highlight["paths"][number];

function toHighlightPath(path: Path): HighlightPath {
  const personIds = [path.personId];
  if (path.viaPersonId !== null) {
    personIds.unshift(path.viaPersonId);
  }
  return { personIds, entityKey: path.entityKey, dashed: path.hop === 2 };
}

// What the map lights for a search. The path in focus goes first, because the
// map draws its first path strongest. The rest keep their rank order.
export function toHighlight(
  paths: Path[],
  activePersonId: string | null,
): Highlight | null {
  if (paths.length === 0) {
    return null;
  }

  const inFocus: HighlightPath[] = [];
  const others: HighlightPath[] = [];
  for (const path of paths) {
    if (path.personId === activePersonId) {
      inFocus.push(toHighlightPath(path));
    } else {
      others.push(toHighlightPath(path));
    }
  }
  return { paths: [...inFocus, ...others] };
}
