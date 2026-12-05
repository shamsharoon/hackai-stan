import { Err, Ok, type Result } from "ts-results";

import { writeSuggestionDraft } from "@/features/grow/drafts";
import { topProduct } from "@/features/grow/niche";
import { DB_UTILS as MAPS_DB } from "@/features/maps/db/dbUtils";
import type { PersonInput } from "@/features/maps/types";
import type { AutumnRow } from "@/features/research/autumn/client";
import { parseGrowRow } from "@/features/research/autumn/tasks";
import { findRunTarget } from "@/features/research/runTarget";
import type { ResearchRun } from "@/features/research/types";
import type { DBError } from "@/server/errors";

// Saves the people a finished Grow run found as people to meet, each with what
// to do first and the words to use. Saving twice gives the same people.
export async function saveGrowPeople(
  run: ResearchRun,
  rows: AutumnRow[],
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
  const knownKeys = new Set<string>();
  for (const person of saved.val) {
    if (person.kind === "KNOWN") {
      knownKeys.add(person.identityKey);
    }
  }
  const product = topProduct(saved.val);

  let savedCount = 0;
  for (const row of rows) {
    const found = parseGrowRow(row);
    // Someone the creator already knows is not a person to meet.
    if (found.err || knownKeys.has(found.val.identityKey)) {
      continue;
    }
    const suggestion = found.val.suggestion;
    if (suggestion === null) {
      continue;
    }

    const person: PersonInput = {
      ...found.val,
      // For a person to meet, this names the target they were suggested for.
      // Grow your network reads it to show a search its own three people.
      sharedContext: target.val.name,
      suggestion: {
        ...suggestion,
        draft: writeSuggestionDraft({
          name: found.val.name,
          suggestion,
          product,
        }),
      },
    };
    const savedPerson = await MAPS_DB.savePerson(run.mapId, person);
    if (savedPerson.err) {
      return Err(savedPerson.val);
    }
    savedCount += 1;
  }
  return Ok(savedCount);
}
