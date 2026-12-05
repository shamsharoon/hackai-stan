import { Err, Ok, type Result } from "ts-results";
import { z } from "zod";

import { MAX_AUDIENCE_MEMBERS } from "@/config/choices";
import { toIdentityKey } from "@/features/maps/keys";
import type { AudienceMember } from "@/features/maps/types";
import { InputError } from "@/server/errors";

import { parseAudienceCsv } from "./csv";
import { DEMO_AUDIENCE_NAME, readDemoAudience } from "./demo";
import { parseAudienceJson } from "./json";

// Where a creator's audience comes from. Today that is a Stan-shaped file or
// the seeded demo audience. Stan's real data becomes one more source here, and
// nothing that maps a network has to change.
export type AudienceSource = {
  // Saved on the map as the audience it was built from.
  name: string;
  load(): Promise<Result<AudienceMember[], InputError>>;
};

// What the browser sends: the demo audience, or a file it read as text.
export const audienceInputSchema = z.discriminatedUnion("kind", [
  z.object({ kind: z.literal("demo") }),
  z.object({
    kind: z.literal("file"),
    name: z.string().min(1).max(200),
    text: z.string().max(2_000_000),
  }),
]);
export type AudienceInput = z.infer<typeof audienceInputSchema>;

function memberKey(member: AudienceMember): string {
  return toIdentityKey({
    email: member.email,
    handle: member.handle,
    platform: member.platform,
    profileLinks: [],
    name: member.name,
  });
}

// A file can list one person on several rows, one per purchase. They become
// one member who keeps every purchase.
function mergeRepeats(members: AudienceMember[]): AudienceMember[] {
  const byKey = new Map<string, AudienceMember>();
  for (const member of members) {
    const key = memberKey(member);
    const earlier = byKey.get(key);
    if (earlier === undefined) {
      byKey.set(key, member);
      continue;
    }

    byKey.set(key, {
      ...earlier,
      interactions: {
        bought: [...earlier.interactions.bought, ...member.interactions.bought],
        comments: earlier.interactions.comments ?? member.interactions.comments,
        likes: earlier.interactions.likes ?? member.interactions.likes,
      },
    });
  }
  return [...byKey.values()];
}

function checkSize(
  members: AudienceMember[],
): Result<AudienceMember[], InputError> {
  if (members.length === 0) {
    return Err(new InputError(null, "This file has no people in it."));
  }
  if (members.length > MAX_AUDIENCE_MEMBERS) {
    return Err(
      new InputError(
        null,
        `This file has ${String(members.length)} people. One map takes up to ${String(MAX_AUDIENCE_MEMBERS)}.`,
      ),
    );
  }
  return Ok(members);
}

export function fileAudienceSource(file: {
  name: string;
  text: string;
}): AudienceSource {
  return {
    name: file.name,
    load() {
      const isJson =
        file.name.toLowerCase().endsWith(".json") ||
        file.text.trimStart().startsWith("[");
      const parsed = isJson
        ? parseAudienceJson(file.text)
        : parseAudienceCsv(file.text);
      if (parsed.err) {
        return Promise.resolve(Err(parsed.val));
      }
      return Promise.resolve(checkSize(mergeRepeats(parsed.val)));
    },
  };
}

export function demoAudienceSource(): AudienceSource {
  return {
    name: DEMO_AUDIENCE_NAME,
    load() {
      return Promise.resolve(readDemoAudience());
    },
  };
}

export function audienceSourceFor(input: AudienceInput): AudienceSource {
  if (input.kind === "demo") {
    return demoAudienceSource();
  }
  return fileAudienceSource({ name: input.name, text: input.text });
}

export type AudienceCounts = {
  people: number;
  buyers: number;
  commenters: number;
  likers: number;
};

export function countAudience(members: AudienceMember[]): AudienceCounts {
  const counts = {
    people: members.length,
    buyers: 0,
    commenters: 0,
    likers: 0,
  };
  for (const member of members) {
    const { bought, comments, likes } = member.interactions;
    if (bought.length > 0) {
      counts.buyers += 1;
    }
    if (comments !== null && comments.count > 0) {
      counts.commenters += 1;
    }
    if (likes !== null && likes.count > 0) {
      counts.likers += 1;
    }
  }
  return counts;
}
