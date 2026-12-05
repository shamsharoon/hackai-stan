import { defineTool } from "eve/tools";

import {
  connectionResultSchema,
  findConnectionToolInputSchema,
} from "@/features/agent/connectionResult";
import { viewerFromCaller } from "@/features/agent/sessionAuth";

export default defineTool({
  description:
    'Search the creator\'s network map for a warm path to a company or person. Returns the ranked paths (best first) with the reason and sources for each, the draft ask to the first person on the best path, and a link to the map. outcome is "none" when the map has no path.',
  inputSchema: findConnectionToolInputSchema,
  outputSchema: connectionResultSchema,
  label: { start: () => "Looking at your map" },
  async execute(input, ctx) {
    const viewer = viewerFromCaller(ctx.session.auth.current);
    if (viewer === null) {
      throw new Error("Nobody is signed in, so there is no map to search.");
    }

    // Loaded here so the database client stays out of the agent's cold start.
    const { findConnectionForViewer } =
      await import("@/features/agent/findConnectionForViewer");

    const result = await findConnectionForViewer(viewer, input);
    if (result.err) {
      // A thrown error is how an eve tool tells the model the call failed.
      throw new Error(result.val.message);
    }

    return result.val;
  },
});
