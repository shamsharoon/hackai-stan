// Scrolls the map's own scroll area so the path in focus is in view. It reads
// the data attributes the map documents in map-view/types.ts.

// The person and the target on the strongest path.
const TOP_PATH_ROWS =
  '[data-lit="true"][data-rank="0"]:is([data-kind="person"], [data-kind="entity"])';

// The map's column headings stick to the top of the scroll area.
const HEADING_ROOM = 56;
const EDGE_ROOM = 24;

export function scrollPathIntoView(pane: HTMLElement, personId: string): void {
  const person = pane.querySelector(
    `[data-kind="person"][data-person-id="${CSS.escape(personId)}"]`,
  );
  if (person === null) {
    return;
  }

  const personBox = person.getBoundingClientRect();
  let top = personBox.top;
  let bottom = personBox.bottom;
  for (const row of pane.querySelectorAll(TOP_PATH_ROWS)) {
    const box = row.getBoundingClientRect();
    top = Math.min(top, box.top);
    bottom = Math.max(bottom, box.bottom);
  }

  // On a short window the bottom of the scroll area is below the fold, so
  // only the part of it that is on screen counts.
  const paneBox = pane.getBoundingClientRect();
  const viewTop = paneBox.top + HEADING_ROOM;
  const viewBottom = Math.min(paneBox.bottom, window.innerHeight) - EDGE_ROOM;

  let shift: number;
  if (bottom - top <= viewBottom - viewTop) {
    // The whole path fits: centre it.
    shift = (top + bottom) / 2 - (viewTop + viewBottom) / 2;
  } else if (personBox.bottom === bottom) {
    // Too tall to fit. Keep the person in view, at the edge that shows the
    // most of the line running to the target.
    shift = personBox.bottom - viewBottom;
  } else {
    shift = personBox.top - viewTop;
  }

  const calm = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  pane.scrollTo({
    top: pane.scrollTop + shift,
    behavior: calm ? "auto" : "smooth",
  });
}
