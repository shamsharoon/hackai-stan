import { z } from "zod";

import type { AutumnCellValue, AutumnRow } from "./client";

// Turns one row as Autumn sends it into the flat row the app reads. The real
// client and the fake both go through here, so parsers see one shape.
//
// Autumn's shape: every column is a cell `{ value, source_id }` (some cells also
// carry `reasoning`, `evidence`, `source_ids`). Keys that start with "_" are row
// metadata: `_sources` maps a source id to its URL and `_row_id` names the row.
// Autumn also adds its own `rule_*` columns, which are cells like any other.

export const rawRowSchema = z.record(z.string(), z.unknown());
export type RawAutumnRow = z.infer<typeof rawRowSchema>;

const cellSchema = z.looseObject({
  value: z.unknown(),
  source_id: z.string().nullish(),
});

const sourceUrlSchema = z.union([
  z.string(),
  z.looseObject({ url: z.string() }),
]);

function toCellValue(value: unknown): AutumnCellValue {
  if (value === null || value === undefined) {
    return null;
  }
  if (
    typeof value === "string" ||
    typeof value === "number" ||
    typeof value === "boolean"
  ) {
    return value;
  }
  if (Array.isArray(value)) {
    const items: string[] = [];
    for (const item of value) {
      items.push(typeof item === "string" ? item : JSON.stringify(item));
    }
    return items;
  }
  return JSON.stringify(value);
}

function readSourceUrls(raw: unknown): Record<string, string> {
  const urls: Record<string, string> = {};
  const sources = rawRowSchema.safeParse(raw);
  if (!sources.success) {
    return urls;
  }

  for (const [sourceId, entry] of Object.entries(sources.data)) {
    const source = sourceUrlSchema.safeParse(entry);
    if (!source.success) {
      continue;
    }
    urls[sourceId] =
      typeof source.data === "string" ? source.data : source.data.url;
  }
  return urls;
}

// `position` is where the row sits in the task's output. It names the row when
// Autumn sends no `_row_id`.
export function toAutumnRow(raw: RawAutumnRow, position: number): AutumnRow {
  const sourceUrls = readSourceUrls(raw._sources);
  const cells: AutumnRow["cells"] = {};
  const sources: AutumnRow["sources"] = {};

  for (const [column, entry] of Object.entries(raw)) {
    if (column.startsWith("_")) {
      continue;
    }

    const cell = cellSchema.safeParse(entry);
    if (!cell.success) {
      cells[column] = toCellValue(entry);
      sources[column] = null;
      continue;
    }

    cells[column] = toCellValue(cell.data.value);
    const sourceId = cell.data.source_id;
    sources[column] =
      typeof sourceId === "string" ? (sourceUrls[sourceId] ?? null) : null;
  }

  const rowId =
    typeof raw._row_id === "string" || typeof raw._row_id === "number"
      ? String(raw._row_id)
      : String(position);

  return { rowId, cells, sources };
}
