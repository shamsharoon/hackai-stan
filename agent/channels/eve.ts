import { eveChannel } from "eve/channels/eve";

import { supabaseSessionAuth } from "@/features/agent/sessionAuth";

// Only a signed-in Warm Path user reaches the agent. There is no localDev()
// entry on purpose: a signed-out request gets 401 in development too.
export default eveChannel({
  auth: [supabaseSessionAuth],
  uploadPolicy: "disabled",
});
