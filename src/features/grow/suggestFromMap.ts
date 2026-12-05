import { GROW_SUGGESTION_COUNT } from "@/config/choices";
import {
  capitalise,
  currentJob,
  describeRole,
  firstName,
} from "@/features/grow/network";
import { topProduct } from "@/features/grow/niche";
import type { GrowSuggestion } from "@/features/grow/types";
import { describeInteractions } from "@/features/maps/interactions";
import type { MapPerson } from "@/features/maps/types";

// Who to talk to next, worked out from the map alone. It costs nothing and
// needs no service, so the panel always has something to show: with Autumn
// not connected, on the shared demo map, and when research finds no one.

// What ties someone to the creator today decides what to do with them next.
// Listed in the order they are suggested: people who already engage but have
// not bought come first, because one reply moves them the furthest.
type OwnKind = "commenter" | "liker" | "quiet" | "buyer";
const KIND_ORDER: OwnKind[] = ["commenter", "liker", "quiet", "buyer"];

type Context = {
  person: MapPerson;
  first: string;
  // What the search was for. Null on a small map nobody has searched yet.
  targetName: string | null;
  product: string | null;
};

type OwnSuggestion = {
  draftKind: GrowSuggestion["draftKind"];
  action: (context: Context) => string;
  why: (context: Context) => string;
  draft: (context: Context) => string;
};

const MAX_BUYERS_INVITED = 5;
const SIGN_OFF = "Thanks!";

function email(first: string, lines: string[]): string {
  return [`Hi ${first},`, ...lines, SIGN_OFF].join("\n\n");
}

function whatTheyDid(person: MapPerson): string {
  return describeInteractions(person.interactions) ?? "On your map";
}

function boughtProduct(context: Context): string {
  const purchases = context.person.interactions.bought;
  const latest = purchases[purchases.length - 1];
  return latest?.product ?? context.product ?? "your product";
}

const OWN_SUGGESTIONS: Record<OwnKind, OwnSuggestion> = {
  commenter: {
    draftKind: "comment",
    action: ({ first }) => `Reply to ${first}'s last comment`,
    why: ({ person }) => `${whatTheyDid(person)}. Has not bought yet.`,
    draft: ({ first }) =>
      `Thanks for this, ${first}. Your comments always add something. What would you like to see from me next?`,
  },
  liker: {
    draftKind: "comment",
    action: ({ first }) => `Comment on ${first}'s last 2 posts`,
    why: ({ person }) => `${whatTheyDid(person)}. You two have never talked.`,
    draft: ({ first }) =>
      `Great post, ${first}. Thanks for following my work too. What are you working on next?`,
  },
  quiet: {
    draftKind: "email",
    action: ({ first, targetName }) =>
      targetName === null
        ? `Catch up with ${first}`
        : `Ask ${first} who they know at ${targetName}`,
    why: ({ person }) => {
      const tie = capitalise(person.relation ?? "On your map");
      const job = currentJob(person);
      return job === null ? `${tie}.` : `${tie}. Now at ${job.entityName}.`;
    },
    draft: ({ person, first, targetName }) => {
      const opener =
        person.sharedContext === null
          ? "I hope you are doing well."
          : `I had a great time working on ${person.sharedContext} with you.`;
      if (targetName === null) {
        return email(first, [
          `${opener} I would love to hear what you are working on these days. Up for a quick catch-up?`,
        ]);
      }
      return email(first, [
        `${opener} I am trying to get to know people at ${targetName}.`,
        "Do you know anyone there, or someone close to them, I should talk to? No pressure if not.",
      ]);
    },
  },
  buyer: {
    draftKind: "email",
    action: (context) =>
      `Ask ${context.first} what they thought of ${boughtProduct(context)}`,
    why: (context) =>
      `Bought ${boughtProduct(context)}. A buyer who talks about it brings others in.`,
    draft: (context) =>
      email(context.first, [
        `Thank you again for buying ${boughtProduct(context)}. I would love to hear how it is going.`,
        "If you have a minute, would you leave a comment on my latest post with what you thought?",
      ]),
  },
};

function kindOf(person: MapPerson): OwnKind {
  const { bought, comments, likes } = person.interactions;
  if (bought.length > 0) {
    return "buyer";
  }
  if (comments !== null && comments.count > 0) {
    return "commenter";
  }
  if (likes !== null && likes.count > 0) {
    return "liker";
  }
  return "quiet";
}

// Comments count for more than likes: they take more effort to leave.
function engagement(person: MapPerson): number {
  const comments = person.interactions.comments?.count ?? 0;
  const likes = person.interactions.likes?.count ?? 0;
  return comments * 3 + likes;
}

function latestPurchaseDay(person: MapPerson): string {
  let latest = "";
  for (const purchase of person.interactions.bought) {
    if (purchase.date > latest) {
      latest = purchase.date;
    }
  }
  return latest;
}

// Within one kind: the most engaged first, then people with a known job, then
// by name so the order is the same on every read.
function byPromise(a: MapPerson, b: MapPerson): number {
  const engagementGap = engagement(b) - engagement(a);
  if (engagementGap !== 0) {
    return engagementGap;
  }
  const jobGap =
    Number(currentJob(b) !== null) - Number(currentJob(a) !== null);
  if (jobGap !== 0) {
    return jobGap;
  }
  return a.name.localeCompare(b.name);
}

function toSuggestion(kind: OwnKind, context: Context): GrowSuggestion {
  const suggestion = OWN_SUGGESTIONS[kind];
  return {
    id: context.person.id,
    origin: "map",
    name: context.person.name,
    role: describeRole(context.person),
    why: suggestion.why(context),
    action: suggestion.action(context),
    url: context.person.profileLinks[0] ?? null,
    draftKind: suggestion.draftKind,
    draft: suggestion.draft(context),
  };
}

function listNames(names: string[]): string {
  const shown = names.slice(0, 2);
  const rest = names.length - shown.length;
  if (rest === 0) {
    return shown.join(" and ");
  }
  return `${shown.join(", ")} and ${String(rest)} more`;
}

// One suggestion for the buyers as a group: they are the creator's warmest
// people, and a comment from each is worth more than a note to one.
function inviteBuyers(
  buyers: MapPerson[],
  product: string | null,
): GrowSuggestion {
  const newestFirst = [...buyers].sort((a, b) =>
    latestPurchaseDay(b).localeCompare(latestPurchaseDay(a)),
  );
  const invited = newestFirst.slice(0, MAX_BUYERS_INVITED);
  const names: string[] = [];
  for (const buyer of invited) {
    names.push(firstName(buyer.name));
  }
  const count = String(invited.length);
  const bought = product ?? "from you";

  return {
    id: "buyers",
    origin: "map",
    name: `Your last ${count} buyers`,
    role: null,
    why: `${listNames(names)} bought ${bought}. Their comments are your warmest proof.`,
    action: `Invite your last ${count} buyers to comment`,
    url: null,
    draftKind: "email",
    draft: email("there", [
      `Thank you for buying ${product ?? "from me"}. I would love to hear what you think of it.`,
      "Would you leave a quick comment on my latest post? It helps other people find it.",
    ]),
  };
}

export function suggestFromMap(
  people: MapPerson[],
  targetName: string | null,
): GrowSuggestion[] {
  const product = topProduct(people);
  const byKind: Record<OwnKind, MapPerson[]> = {
    commenter: [],
    liker: [],
    quiet: [],
    buyer: [],
  };
  for (const person of people) {
    if (person.kind === "KNOWN" && person.hop === 1) {
      byKind[kindOf(person)].push(person);
    }
  }

  // With two buyers or more, the last place goes to the invitation to all of them.
  const buyers = byKind.buyer;
  const invitesBuyers = buyers.length >= 2;
  const singles = invitesBuyers
    ? GROW_SUGGESTION_COUNT - 1
    : GROW_SUGGESTION_COUNT;

  const suggestions: GrowSuggestion[] = [];
  for (const kind of KIND_ORDER) {
    for (const person of [...byKind[kind]].sort(byPromise)) {
      if (suggestions.length === singles) {
        break;
      }
      const first = firstName(person.name);
      suggestions.push(
        toSuggestion(kind, { person, first, targetName, product }),
      );
    }
  }
  if (invitesBuyers) {
    suggestions.push(inviteBuyers(buyers, product));
  }
  return suggestions;
}
