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
