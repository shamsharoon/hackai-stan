import Papa from "papaparse";
import { Err, Ok, type Result } from "ts-results";
import { z } from "zod";

import type { AudienceMember } from "@/features/maps/types";
import { InputError } from "@/server/errors";

import { rowError } from "./rowError";

// A Stan-shaped CSV file: one person per row with flat columns. See
// data/demo-audience.csv. An empty cell means "did not do that".

const text = z
  .string()
  .optional()
  .transform((value) => {
    const trimmed = (value ?? "").trim();
    return trimmed === "" ? null : trimmed;
  });

const count = text.transform((value, context) => {
  if (value === null) {
    return null;
  }
  const number = Number(value.replace(/[$,]/g, ""));
  if (!Number.isFinite(number) || number < 0) {
    context.addIssue({ code: "custom", message: "must be a number" });
    return z.NEVER;
  }
  return number;
});

const csvRowSchema = z.object({
  name: z.string({ error: "is missing" }).trim().min(1, "is missing"),
  email: text,
  handle: text,
  platform: text,
  bought_product: text,
  bought_amount: count,
  bought_date: text,
  comments_count: count,
  comments_last_date: text,
  likes_count: count,
});
type CsvRow = z.infer<typeof csvRowSchema>;

function toMember(row: CsvRow): AudienceMember {
  const bought = [];
  if (row.bought_product !== null) {
    bought.push({
      product: row.bought_product,
      amount: row.bought_amount ?? 0,
      date: row.bought_date ?? "",
    });
  }

  let comments = null;
  if (row.comments_count !== null && row.comments_count > 0) {
    comments = {
      count: row.comments_count,
      lastDate: row.comments_last_date ?? "",
    };
  }

  let likes = null;
  if (row.likes_count !== null && row.likes_count > 0) {
    likes = { count: row.likes_count };
  }

  return {
    name: row.name,
    email: row.email,
    handle: row.handle,
    platform: row.platform,
    interactions: { bought, comments, likes },
  };
}

export function parseAudienceCsv(
  fileText: string,
): Result<AudienceMember[], InputError> {
  const parsed = Papa.parse<Record<string, string>>(fileText.trim(), {
    header: true,
    skipEmptyLines: "greedy",
    transformHeader: (header) => header.trim().toLowerCase(),
  });

  const columns = parsed.meta.fields ?? [];
  if (!columns.includes("name")) {
    return Err(new InputError(columns, "The file needs a column called name."));
  }

  const members: AudienceMember[] = [];
  for (const [index, raw] of parsed.data.entries()) {
    // Row 1 is the header, the way a spreadsheet numbers it.
    const rowNumber = index + 2;
    const row = csvRowSchema.safeParse(raw);
    if (!row.success) {
      return Err(rowError(rowNumber, row.error));
    }
    members.push(toMember(row.data));
  }
  return Ok(members);
}
