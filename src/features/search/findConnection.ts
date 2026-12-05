import { Err, type Result } from "ts-results";

import type {
  FindConnectionInput,
  SearchResult,
} from "@/features/search/schema";
import { NotImplementedError, type AppError } from "@/server/errors";

// Parses the target, finds paths on the saved map, ranks them and drafts the ask.
// The web search procedure and the MCP tool both call this one function, so they
// always agree on the top path.
export async function findConnection(
  input: FindConnectionInput & { viewerId: string },
): Promise<Result<SearchResult, AppError>> {
  // Stub: no search yet.
  await Promise.resolve(input);
  return Err(new NotImplementedError("Search is not built yet."));
}
