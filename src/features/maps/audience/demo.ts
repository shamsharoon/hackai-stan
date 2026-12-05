import { Err, Ok, type Result } from "ts-results";

import { audienceFileSchema, type AudienceMember } from "@/features/maps/types";
import { InputError } from "@/server/errors";

import demoAudienceFile from "../../../../data/demo-audience.json";

export const DEMO_AUDIENCE_NAME = "Demo audience";

export function readDemoAudience(): Result<AudienceMember[], InputError> {
  const audience = audienceFileSchema.safeParse(demoAudienceFile);
  if (!audience.success) {
    return Err(
      new InputError(audience.error, "The demo audience could not be read."),
    );
  }
  return Ok(audience.data);
}
