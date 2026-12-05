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

function atTarget(row: AutumnRow, targetName: string): AutumnRow {
  return { ...row, cells: { ...row.cells, company: targetName } };
}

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
