import type { Highlight } from "@/features/map-view/types";
import { describeInteractions } from "@/features/maps/interactions";
import { toEntityKey } from "@/features/maps/keys";
import {
  audienceFileSchema,
  NO_INTERACTIONS,
  type AffiliationKind,
  type AudienceMember,
  type Interactions,
  type MapAffiliation,
  type MapPerson,
  type PersonSource,
} from "@/features/maps/types";

import demoAudience from "../../../../data/demo-audience.json";
import { DEMO_AUDIENCE_RESEARCH } from "../../../../prisma/seed-data/demo-audience-research";
import {
  CONNECTIONS,
  type Channel,
  type Connection,
} from "../../../../prisma/seed-data/demo-connections";

// The seeded demo network as plain MapPerson rows, so the map preview needs no
// database. It follows prisma/seed-demo.ts, with one difference: a connection
// keeps every channel it was found in, as the team slides draw it.

export type PreviewState = {
  id: string;
  label: string;
  people: MapPerson[];
  highlight: Highlight | null;
};

const CHANNEL_URLS: Record<Channel, string> = {
  Devpost: "https://devpost.com",
  GitHub: "https://github.com",
  LinkedIn: "https://www.linkedin.com",
};

const STAN_SOURCE: PersonSource = {
  label: "Stan",
  url: "https://www.stan.store",
};

function idOf(name: string): string {
  return toEntityKey(name);
}

function affiliationFor(
  personId: string,
  entityName: string,
  kind: AffiliationKind,
): MapAffiliation {
  const entityKey = toEntityKey(entityName);
  return {
    id: `${personId}:${kind}:${entityKey}`,
    entityName,
    entityKey,
    kind,
    role: null,
    sourceUrl: null,
  };
}

function blankPerson(name: string): MapPerson {
  const id = idOf(name);
  return {
    id,
    mapId: "preview",
    identityKey: `name:${id}`,
    name,
    kind: "KNOWN",
    hop: 1,
    viaPersonId: null,
    profileLinks: [],
    email: null,
    handle: null,
    platform: null,
    relation: null,
    sharedContext: null,
    interactions: NO_INTERACTIONS,
    currentRole: null,
    sources: [],
    cached: false,
    suggestion: null,
    affiliations: [],
  };
}

function personFromConnection(connection: Connection): MapPerson {
  const person = blankPerson(connection.name);
  person.relation = `Collabed on ${connection.via}`;
  person.sharedContext = connection.via;
  for (const channel of connection.channels) {
    person.sources.push({ label: channel, url: CHANNEL_URLS[channel] });
  }
  if (connection.company !== "Not found") {
    person.affiliations.push(
      affiliationFor(person.id, connection.company, "NOW"),
    );
  }
  for (const company of connection.before) {
    person.affiliations.push(affiliationFor(person.id, company, "BEFORE"));
  }
  return person;
}

function personFromAudienceMember(member: AudienceMember): MapPerson {
  const person = blankPerson(member.name);
  person.email = member.email;
  person.handle = member.handle;
  person.platform = member.platform;
  person.interactions = member.interactions;
  person.relation = describeInteractions(member.interactions);
  person.sources.push(STAN_SOURCE);

  const research =
    member.email === null ? undefined : DEMO_AUDIENCE_RESEARCH[member.email];
  if (research !== undefined) {
    person.currentRole = research.currentRole;
    person.sources.push({
      label: "Public profile",
      url: `https://example.com/people/${person.id}`,
    });
    for (const found of research.affiliations) {
      person.affiliations.push(
        affiliationFor(person.id, found.entityName, found.kind),
      );
    }
  }
  return person;
}

function buildDemoPeople(): MapPerson[] {
  const people: MapPerson[] = [];
  for (const connection of CONNECTIONS) {
    people.push(personFromConnection(connection));
  }
  const audience = audienceFileSchema.safeParse(demoAudience);
  if (audience.success) {
    for (const member of audience.data) {
      people.push(personFromAudienceMember(member));
    }
  }
  return people;
}

function pickPeople(people: MapPerson[], names: string[]): MapPerson[] {
  const picked: MapPerson[] = [];
  for (const name of names) {
    const person = people.find((candidate) => candidate.name === name);
    if (person !== undefined) {
      picked.push(person);
    }
  }
  return picked;
}

// Found live by a second hop through Kaibo, as in the slides' Figma search.
function buildSecondHopPerson(): MapPerson {
  const person = blankPerson("Lee R.");
  person.hop = 2;
  person.viaPersonId = idOf("Kaibo H.");
  person.relation = "Worked with Kaibo at Vercel";
  person.sources.push({ label: "LinkedIn", url: CHANNEL_URLS.LinkedIn });
  person.affiliations.push(affiliationFor(person.id, "Figma", "NOW"));
  person.affiliations.push(affiliationFor(person.id, "Vercel", "BEFORE"));
  return person;
}

function buildPeopleToMeet(): MapPerson[] {
  const maya = blankPerson("Maya Okafor");
  maya.kind = "TO_MEET";
  maya.relation = "Bigger creator in your niche";
  maya.suggestion = {
    action: "Comment on Maya's last 2 posts",
    url: "https://example.com/maya",
    draftKind: "comment",
    draft: "Loved the part about pricing your first product.",
  };

  const dana = blankPerson("Dana Whitfield");
  dana.kind = "TO_MEET";
  dana.relation = "Runs creator partnerships";
  dana.affiliations.push(affiliationFor(dana.id, "Notion", "NOW"));
  dana.suggestion = {
    action: "Reply to Dana's partnership post",
    url: "https://example.com/dana",
    draftKind: "comment",
    draft: "This is exactly what my buyers ask about.",
  };

  const theo = blankPerson("Theo Lambert");
  theo.kind = "TO_MEET";
  theo.suggestion = {
    action: "Reply to the Launch Hour episode",
    url: null,
    draftKind: "email",
    draft: "Hi Theo, your episode on first launches matched what I teach.",
  };

  return [maya, dana, theo];
}

type Extra = {
  name: string;
  company: string | null;
  before: string | null;
  tie: "bought" | "commented" | "liked" | "collab";
  cached: boolean;
};

// Made-up people that take the demo map to 60, with a few long values.
const EXTRAS: Extra[] = [
  {
    name: "Amara Nwosu",
    company: "Shopify",
    before: null,
    tie: "bought",
    cached: true,
  },
  {
    name: "Beatriz Camargo",
    company: "Canva",
    before: "Adobe",
    tie: "commented",
    cached: false,
  },
  {
    name: "Cedric Laurent",
    company: "Stripe",
    before: null,
    tie: "liked",
    cached: true,
  },
  {
    name: "Alexandria Konstantinopoulos-Featherstonehaugh",
    company: "The Very Long Named Holding Company of Greater Toronto",
    before: null,
    tie: "bought",
    cached: false,
  },
  {
    name: "Emeka Balogun",
    company: null,
    before: null,
    tie: "liked",
    cached: false,
  },
  {
    name: "Freya Lindholm",
    company: "Spotify",
    before: "Klarna",
    tie: "commented",
    cached: true,
  },
  {
    name: "Gabriel Santos",
    company: "Notion",
    before: null,
    tie: "collab",
    cached: false,
  },
  {
    name: "Hiro Matsuda",
    company: "Figma",
    before: "Adobe",
    tie: "bought",
    cached: false,
  },
  {
    name: "Ines Carvalho",
    company: null,
    before: null,
    tie: "commented",
    cached: false,
  },
  {
    name: "Jamal Wright",
    company: "Duolingo",
    before: null,
    tie: "liked",
    cached: true,
  },
  {
    name: "Katya Sokolova",
    company: "Wealthsimple",
    before: "RBC",
    tie: "bought",
    cached: false,
  },
  {
    name: "Liam Gallagher-Ross",
    company: "Lululemon",
    before: null,
    tie: "commented",
    cached: false,
  },
  {
    name: "Mina Haddad",
    company: null,
    before: null,
    tie: "liked",
    cached: false,
  },
  {
    name: "Noah Feldman",
    company: "Shopify",
    before: "Stripe",
    tie: "collab",
    cached: true,
  },
  {
    name: "Olamide Adeyemi",
    company: "Patreon",
    before: null,
    tie: "bought",
    cached: false,
  },
  {
    name: "Petra Novak",
    company: "Substack",
    before: null,
    tie: "commented",
    cached: false,
  },
  {
    name: "Quentin Marsh",
    company: null,
    before: null,
    tie: "liked",
    cached: false,
  },
  {
    name: "Rosa Jimenez",
    company: "Canva",
    before: null,
    tie: "bought",
    cached: true,
  },
  {
    name: "Sanjay Iyer",
    company: "Google",
    before: "Shopify",
    tie: "commented",
    cached: false,
  },
  {
    name: "Talia Brenner",
    company: "Kajabi",
    before: null,
    tie: "collab",
    cached: false,
  },
  {
    name: "Umar Farooq",
    company: null,
    before: null,
    tie: "liked",
    cached: false,
  },
  {
    name: "Valentina Russo",
    company: "Etsy",
    before: null,
    tie: "bought",
    cached: false,
  },
  {
    name: "Wei Chen",
    company: "Notion",
    before: "Figma",
    tie: "commented",
    cached: true,
  },
  {
    name: "Ximena Ortega",
    company: "Patreon",
    before: null,
    tie: "liked",
    cached: false,
  },
  {
    name: "Yusuf Demir",
    company: null,
    before: null,
    tie: "bought",
    cached: false,
  },
  {
    name: "Zainab Hussain",
    company: "Spotify",
    before: null,
    tie: "commented",
    cached: false,
  },
  {
    name: "Arlo Whitaker",
    company: "Juniper Goods",
    before: null,
    tie: "liked",
    cached: false,
  },
  {
    name: "Bianca Moreau",
    company: "Substack",
    before: "Medium",
    tie: "collab",
    cached: false,
  },
  {
    name: "Caleb Okonkwo",
    company: null,
    before: null,
    tie: "commented",
    cached: true,
  },
  {
    name: "Delphine Arsenault",
    company: "Etsy",
    before: "Shopify",
    tie: "bought",
    cached: false,
  },
];

function interactionsFor(extra: Extra, index: number): Interactions {
  if (extra.tie === "bought") {
    return {
      bought: [
        { product: "Pitch Template Pack", amount: 39, date: "2026-11-01" },
      ],
      comments: index % 2 === 0 ? { count: 2, lastDate: "2026-11-18" } : null,
      likes: null,
    };
  }
  if (extra.tie === "commented") {
    return {
      bought: [],
      comments: { count: 2 + (index % 7), lastDate: "2026-11-22" },
      likes: null,
    };
  }
  if (extra.tie === "liked") {
    return { bought: [], comments: null, likes: { count: 1 + (index % 19) } };
  }
  return NO_INTERACTIONS;
}

function personFromExtra(extra: Extra, index: number): MapPerson {
  const person = blankPerson(extra.name);
  person.cached = extra.cached;
  person.interactions = interactionsFor(extra, index);
  if (extra.tie === "collab") {
    person.relation = "Collabed on a YouTube video";
    person.sources.push({ label: "YouTube", url: "https://www.youtube.com" });
  } else {
    person.relation = describeInteractions(person.interactions);
    person.sources.push(STAN_SOURCE);
  }
  if (extra.company !== null) {
    person.affiliations.push(affiliationFor(person.id, extra.company, "NOW"));
  }
  if (extra.before !== null) {
    person.affiliations.push(affiliationFor(person.id, extra.before, "BEFORE"));
  }
  return person;
}

function buildLargePeople(base: MapPerson[]): MapPerson[] {
  const people = [...base, buildSecondHopPerson()];
  for (const [index, extra] of EXTRAS.entries()) {
    people.push(personFromExtra(extra, index));
  }
  return people;
}

function directPath(personName: string, entityName: string) {
  return {
    personIds: [idOf(personName)],
    entityKey: toEntityKey(entityName),
    dashed: false,
  };
}

const DEMO_PEOPLE = buildDemoPeople();
const SMALL_PEOPLE = pickPeople(DEMO_PEOPLE, [
  "Priya Raman",
  "Marcus Delgado",
  "Farah Qureshi",
  "Owen Bradley",
  "Vincent W.",
]);

export const PREVIEW_STATES: PreviewState[] = [
  { id: "idle", label: "No highlight", people: DEMO_PEOPLE, highlight: null },
  {
    id: "direct",
    label: "Direct path",
    people: DEMO_PEOPLE,
    highlight: { paths: [directPath("Rashid Karimi", "Stripe")] },
  },
  {
    id: "ranked",
    label: "Two ranked paths",
    people: DEMO_PEOPLE,
    highlight: {
      paths: [
        directPath("Priya Raman", "Notion"),
        directPath("Jonathan M.", "Notion"),
      ],
    },
  },
  {
    id: "past-job",
    label: "Past job",
    people: DEMO_PEOPLE,
    highlight: {
      paths: [
        directPath("Tobias Lindqvist", "RBC"),
        directPath("Kaibo H.", "RBC"),
        directPath("Julian C.", "RBC"),
      ],
    },
  },
  {
    id: "two-hop",
    label: "2-hop path",
    people: [...DEMO_PEOPLE, buildSecondHopPerson()],
    highlight: {
      paths: [
        {
          personIds: [idOf("Kaibo H."), idOf("Lee R.")],
          entityKey: toEntityKey("Figma"),
          dashed: true,
        },
      ],
    },
  },
  {
    id: "to-meet",
    label: "People to meet",
    people: [...SMALL_PEOPLE, ...buildPeopleToMeet()],
    highlight: null,
  },
  { id: "small", label: "5 people", people: SMALL_PEOPLE, highlight: null },
  {
    id: "large",
    label: "60 people",
    people: buildLargePeople(DEMO_PEOPLE),
    highlight: null,
  },
  { id: "empty", label: "Empty", people: [], highlight: null },
];
