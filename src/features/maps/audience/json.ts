import { Err, Ok, type Result } from "ts-results";
import { z } from "zod";

import { interactionsSchema, type AudienceMember } from "@/features/maps/types";
import { InputError } from "@/server/errors";

import { rowError } from "./rowError";

// A Stan-shaped JSON file: a list of people, each with a name, an email or
// handle, and what they did. See data/demo-audience.json.

// Someone who only liked a post has no purchases, so a file may leave out any
// part of interactions, or all of it.
const jsonMemberSchema = z.object({
  name: z.string({ error: "is missing" }).trim().min(1, "is missing"),
  email: z.string().nullish(),
  handle: z.string().nullish(),
  platform: z.string().nullish(),
  interactions: interactionsSchema.partial().optional(),
});

export function parseAudienceJson(
  text: string,
): Result<AudienceMember[], InputError> {
  let json: unknown;
  try {
    json = JSON.parse(text);
  } catch (cause) {
    return Err(new InputError(cause, "This file is not valid JSON."));
  }

  const rows = z.array(z.unknown()).safeParse(json);
  if (!rows.success) {
    return Err(
      new InputError(rows.error, "The file must hold a list of people."),
    );
  }

  const members: AudienceMember[] = [];
  for (const [index, row] of rows.data.entries()) {
    const member = jsonMemberSchema.safeParse(row);
    if (!member.success) {
      return Err(rowError(index + 1, member.error));
    }

    const interactions = member.data.interactions;
    members.push({
      name: member.data.name,
      email: member.data.email ?? null,
      handle: member.data.handle ?? null,
      platform: member.data.platform ?? null,
      interactions: {
        bought: interactions?.bought ?? [],
        comments: interactions?.comments ?? null,
        likes: interactions?.likes ?? null,
      },
    });
  }
  return Ok(members);
}
