import { withEve } from "eve/next";
import type { NextConfig } from "next";

import { env } from "./src/env";

const config: NextConfig = {
  distDir: env.NEXT_DIST_DIR ?? ".next",
};

export default withEve(config);
