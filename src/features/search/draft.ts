import type { Goal, MapPerson } from "@/features/maps/types";
import type { Draft, EdgeKind, Path, Target } from "@/features/search/schema";
import { readTie, type TieTier } from "@/features/search/tieStrength";

// The template ask. It is always to the person the creator knows, and it is
// what the creator sees at once. The model may polish it later.

type AskTemplate = {
  subject: (targetName: string) => string;
  // Who to be introduced to at a company or a shop.
  contactAt: (entityName: string) => string;
  // Why the creator wants the intro, said to the person in the middle.
  purpose: string;
  // Used when the person the creator knows is the target.
  directSubject: string;
  directAsk: string;
};

export const ASK_TEMPLATES: Record<Goal, AskTemplate> = {
  PROMOTE: {
    subject: (targetName) => `Could you introduce me to ${targetName}?`,
    contactAt: (entityName) => `whoever runs creator collabs at ${entityName}`,
    purpose:
      "I just launched a new product, and I think their audience would love it. A share from them would mean a lot.",
    directSubject: "Would you share my new product?",
    directAsk:
      "I just launched a new product, and I think your audience would love it. Would you be open to sharing it with them?",
  },
  PARTNER: {
    subject: (targetName) => `Partnership intro with ${targetName}?`,
    contactAt: (entityName) =>
      `whoever handles partnerships or sponsorships at ${entityName}`,
    purpose:
      "I want to pitch them a partnership or sponsorship that fits my audience.",
    directSubject: "A partnership idea for you",
    directAsk:
      "I have a partnership idea that fits my audience, and I would love to pitch it to you. Do you have 15 minutes this week?",
  },
  RETAIL: {
    subject: (targetName) => `Could ${targetName} stock my product?`,
    contactAt: (entityName) => `the buyer or owner at ${entityName}`,
    purpose:
      "I make a physical product, and I would love for them to stock it.",
    directSubject: "Would you stock my product?",
    directAsk:
      "I make a physical product, and I would love to see it on your shelves. Could I drop off a sample this week?",
  },
};

// How the creator knows the person, as the first line of the message.
const OPENERS: Record<TieTier, (person: MapPerson) => string> = {
  bought: (person) => {
    const purchases = person.interactions.bought;
    const latest = purchases[purchases.length - 1];
    if (latest === undefined) {
      return "Thank you again for buying from me.";
    }
    return `Thank you again for buying the ${latest.product}.`;
  },
  frequentCommenter: () =>
    "Thank you for all the comments on my posts. I read every one.",
  collaborator: (person) => {
    if (person.sharedContext === null) {
      return "I had a great time working with you.";
    }
    return `I had a great time working on ${person.sharedContext} with you.`;
  },
  occasionalCommenter: () => "Thanks for the comments on my posts.",
  repeatLiker: () => "Thanks for following along with my posts.",
  oneTimeLiker: () => "Thanks for following along with my posts.",
  none: () => "I hope you are doing well.",
};

type EdgeWords = {
  // Said to the person who has the tie: "I saw you are at Notion now."
  you: (entityName: string) => string;
  // Said about someone else on a 2-hop path: "who is at Notion now".
  they: (entityName: string) => string;
};

const EDGE_WORDS: Record<Exclude<EdgeKind, "SELF">, EdgeWords> = {
  NOW: {
    you: (entityName) => `I saw you are at ${entityName} now.`,
    they: (entityName) => `who is at ${entityName} now`,
  },
  BEFORE: {
    you: (entityName) =>
      `I remember you worked at ${entityName}, so you may still know people there.`,
    they: (entityName) => `who used to work at ${entityName}`,
  },
  COLLAB: {
    you: (entityName) => `I saw you have worked with ${entityName}.`,
    they: (entityName) => `who has worked with ${entityName}`,
  },
};

const OFFER = "I can send a short note you can forward. No pressure if not.";

export type BuildDraftInput = {
  // The top path.
  path: Path;
  // The person the message goes to: the one the creator knows.
  recipient: MapPerson;
  target: Target;
  goal: Goal;
  creatorName: string;
};

function firstName(name: string): string {
  return name.trim().split(/\s+/)[0] ?? name;
}

// Why this person, and who the creator wants to meet through them.
function introLines(input: BuildDraftInput): { whyThem: string; who: string } {
  const { path, target, goal } = input;
  const template = ASK_TEMPLATES[goal];

  if (path.edgeKind === "SELF" || path.entityName === null) {
    // A 2-hop path to a person: the recipient knows the target.
    return {
      whyThem: `I saw you know ${path.personName}.`,
      who: path.personName,
    };
  }

  const edgeWords = EDGE_WORDS[path.edgeKind];
  if (path.hop === 2) {
    return {
      whyThem: `I saw you know ${path.personName}, ${edgeWords.they(path.entityName)}.`,
      who: path.personName,
    };
  }

  const who =
    target.kind === "person"
      ? path.entityName
      : template.contactAt(path.entityName);
  return { whyThem: edgeWords.you(path.entityName), who };
}

export function buildDraft(input: BuildDraftInput): Draft {
  const { path, recipient, target, goal, creatorName } = input;
  const template = ASK_TEMPLATES[goal];
  const opener = OPENERS[readTie(recipient).tier](recipient);
  const askedDirectly = path.edgeKind === "SELF" && path.hop === 1;

  const paragraphs = [`Hi ${firstName(recipient.name)},`];
  let subject = template.directSubject;

  if (askedDirectly) {
    paragraphs.push(opener, template.directAsk, "No pressure if not.");
  } else {
    const intro = introLines(input);
    subject = template.subject(target.name);
    paragraphs.push(
      `${opener} ${intro.whyThem}`,
      `Would you be open to introducing me to ${intro.who}? ${template.purpose}`,
      OFFER,
    );
  }
  paragraphs.push(`Thanks,\n${creatorName}`);

  return {
    subject,
    body: paragraphs.join("\n\n"),
    toName: recipient.name,
    toEmail: recipient.email,
    profileUrl: recipient.profileLinks[0] ?? null,
  };
}
