import { eveChannel } from "eve/channels/eve";

import { supabaseSessionAuth } from "@/features/agent/sessionAuth";

export default eveChannel({
  auth: [supabaseSessionAuth],
  uploadPolicy: "disabled",
});
