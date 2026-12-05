import { Err, Ok, type Result } from "ts-results";

import { DB_UTILS as MAPS_DB } from "@/features/maps/db/dbUtils";
import { toEntityKey } from "@/features/maps/keys";
import type { MapPerson } from "@/features/maps/types";
import type { AutumnRow } from "@/features/research/autumn/client";
import { parseSecondHopRow } from "@/features/research/autumn/tasks";
import { rememberResearch } from "@/features/research/cache";
import { findRunTarget } from "@/features/research/runTarget";
import type { ResearchRun } from "@/features/research/types";
import type { DBError } from "@/server/errors";

// Every row of a second hop is someone at the target, because that is all the
// task asks for. Autumn can spell the company its own way ("Figma Design"),
// and the search only finds the person under the name that was searched.
function atTarget(row: AutumnRow, targetName: string): AutumnRow {
  return { ...row, cells: { ...row.cells, company: targetName } };
}

// The person on the map a row came through. Autumn copies the name it was
// given, so the names are compared as written, without case or punctuation.
function findThrough(
  throughName: string | null,
  firstHop: MapPerson[],
): MapPerson | null {
  if (throughName === null) {
    return null;
  }
  const wanted = toEntityKey(throughName);
  for (const person of firstHop) {
    if (toEntityKey(person.name) === wanted) {
      return person;
    }
  }
  return null;
}

// Saves the people a finished second hop found, each one step behind the
// person on the map they come through. A row that names no one on the map is
// left out: with nobody to ask for the introduction it is not a warm path.
// Saving twice gives the same people.
export async function saveSecondHopPeople(
  run: ResearchRun,
  rows: AutumnRow[],
  now: Date,
): Promise<Result<number, DBError>> {
  const target = await findRunTarget(run);
  if (target.err) {
    return Err(target.val);
  }
  if (target.val === null) {
    return Ok(0);
  }

  const saved = await MAPS_DB.listPeople(run.mapId);
  if (saved.err) {
    return Err(saved.val);
  }
  const firstHop: MapPerson[] = [];
  const firstHopKeys = new Set<string>();
  for (const person of saved.val) {
    if (person.kind === "KNOWN" && person.hop === 1) {
      firstHop.push(person);
      firstHopKeys.add(person.identityKey);
    }
  }

  let savedCount = 0;
  for (const row of rows) {
    const found = parseSecondHopRow(atTarget(row, target.val.name));
    if (found.err) {
      continue;
    }
    const through = findThrough(found.val.throughName, firstHop);
    // Someone the creator already knows stays as they are on the map.
    if (through === null || firstHopKeys.has(found.val.person.identityKey)) {
      continue;
    }

    const person = { ...found.val.person, viaPersonId: through.id };
    const savedPerson = await MAPS_DB.savePerson(run.mapId, person);
    if (savedPerson.err) {
      return Err(savedPerson.val);
    }
    const remembered = await rememberResearch(person, false, now);
    if (remembered.err) {
      return Err(remembered.val);
    }
    savedCount += 1;
  }
  return Ok(savedCount);
}
