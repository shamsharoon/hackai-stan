import { withEve } from "eve/next";
import type { NextConfig } from "next";

import { env } from "./src/env";

const config: NextConfig = {
  distDir: env.NEXT_DIST_DIR ?? ".next",
};

// Runs the agent in agent/ beside the app and sends /eve/v1/* to it.
export default withEve(config);
