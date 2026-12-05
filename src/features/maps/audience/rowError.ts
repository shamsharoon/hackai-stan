import type { z } from "zod";

import { InputError } from "@/server/errors";

// "Row 3: bought_amount must be a number." Names the first thing wrong with a
// row, so the person can fix the file.
export function rowError(rowNumber: number, error: z.ZodError): InputError {
  const issue = error.issues[0];
  const column = issue === undefined ? "" : issue.path.join(".");
  const problem = issue?.message ?? "could not be read";
  const detail = column === "" ? problem : `${column} ${problem}`;
  return new InputError(error, `Row ${String(rowNumber)}: ${detail}.`);
}
