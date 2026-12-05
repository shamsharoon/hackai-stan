import { toEntityKey } from "@/features/maps/keys";
import type { Goal, MapPerson } from "@/features/maps/types";
import type { Target } from "@/features/search/schema";

// Finds what a query is asking for, using the map's own names first. Companies,
// creators and shops are all affiliation names, so one matcher serves every goal.

// One way to write a name, as lowercase words. "Royal Bank of Canada (RBC)"
// has three: the whole name, "Royal Bank of Canada" and "RBC".
type Alias = {
  words: string[];
  // A single all-caps word such as "RBC", which can stand for a longer name.
  isAcronym: boolean;
};

type VocabularyEntry = {
  kind: "entity" | "person";
  // The entity key for an entity, the person id for a person.
  id: string;
  name: string;
  aliases: Alias[];
  // True for an entity people have only collabed with: a creator, not an employer.
  onlyCollab: boolean;
};

export type TargetMatch = {
  target: Target;
  // The affiliation keys and the people on the map that are this target.
  // Both are empty when nothing on the map matched.
  entityKeys: string[];
  personIds: string[];
};

// Words that sit between a question and the thing it asks for, best first.
// "connect me with someone at RBC" should read "RBC", so "at" outranks "with".
const TARGET_MARKERS = ["at", "from", "into", "reach", "with", "to"];

// Where the target ends: "at Stripe to sponsor me" is asking about Stripe.
const CLAUSE_BREAKS = new Set([
  "that",
  "who",
  "which",
  "so",
  "because",
  "for",
  "about",
  "to",
]);

const FILLER_WORDS = new Set([
  "who",
  "can",
  "could",
  "would",
  "do",
  "does",
  "is",
  "there",
  "how",
  "i",
  "we",
  "me",
  "us",
  "my",
  "know",
  "knows",
  "get",
  "connect",
  "introduce",
  "intro",
  "find",
  "reach",
  "meet",
  "want",
  "need",
  "help",
  "please",
  "a",
  "an",
  "the",
  "any",
  "someone",
  "somebody",
  "anyone",
  "anybody",
  "people",
  "person",
  "contact",
  "warm",
  "path",
  "way",
  "in",
  "to",
  "at",
  "with",
  "into",
  "from",
  "of",
]);

const INITIALS_SKIP_WORDS = new Set(["of", "the", "and", "for", "in"]);

const GUESS_KIND_BY_GOAL: Record<Goal, Target["kind"]> = {
  PROMOTE: "person",
  PARTNER: "company",
  RETAIL: "company",
};

function toWords(text: string): string[] {
  const lowered = text.toLowerCase().replace(/&/g, " and ");
  return lowered.split(/[^a-z0-9]+/).filter((word) => word !== "");
}

function isAllCaps(text: string): boolean {
  return /^[A-Z0-9]{2,}$/.test(text) && /[A-Z]/.test(text);
}

function isTypedInCaps(query: string, word: string): boolean {
  for (const token of query.split(/[^A-Za-z0-9]+/)) {
    if (isAllCaps(token) && token.toLowerCase() === word) {
      return true;
    }
  }
  return false;
}

function toAlias(namePart: string): Alias | null {
  // toEntityKey also drops endings such as "Inc.", so "Shopify Inc." and
  // "Shopify" read the same here as they do everywhere else.
  const words = toEntityKey(namePart)
    .split("-")
    .filter((word) => word !== "");
  if (words.length === 0) {
    return null;
  }
  return { words, isAcronym: isAllCaps(namePart.trim()) };
}

function aliasesFor(name: string): Alias[] {
  const parts = [name];
  const withShortForm = /^(.+?)\s*\(([^)]+)\)\s*$/.exec(name);
  if (withShortForm !== null) {
    const longForm = withShortForm[1];
    const shortForm = withShortForm[2];
    if (longForm !== undefined && shortForm !== undefined) {
      parts.push(longForm, shortForm);
    }
  }

  const aliases: Alias[] = [];
  for (const part of parts) {
    const alias = toAlias(part);
    if (alias !== null) {
      aliases.push(alias);
    }
  }
  return aliases;
}

function buildVocabulary(people: MapPerson[]): VocabularyEntry[] {
  const entries: VocabularyEntry[] = [];
  const entitiesByKey = new Map<string, VocabularyEntry>();

  for (const person of people) {
    entries.push({
      kind: "person",
      id: person.id,
      name: person.name,
      aliases: aliasesFor(person.name),
      onlyCollab: false,
    });

    for (const affiliation of person.affiliations) {
      const known = entitiesByKey.get(affiliation.entityKey);
      if (known !== undefined) {
        if (affiliation.kind !== "COLLAB") {
          known.onlyCollab = false;
        }
        continue;
      }

      const entry: VocabularyEntry = {
        kind: "entity",
        id: affiliation.entityKey,
        name: affiliation.entityName,
        aliases: aliasesFor(affiliation.entityName),
        onlyCollab: affiliation.kind === "COLLAB",
      };
      entitiesByKey.set(affiliation.entityKey, entry);
      entries.push(entry);
    }
  }

  return entries;
}

function sameWords(a: string[], b: string[]): boolean {
  return a.length === b.length && a.join(" ") === b.join(" ");
}

function containsRun(words: string[], run: string[]): boolean {
  for (let start = 0; start + run.length <= words.length; start += 1) {
    if (sameWords(words.slice(start, start + run.length), run)) {
      return true;
    }
  }
  return false;
}

// "Royal Bank of Canada" is "rbc" to most people and "rboc" to a few.
function initialsOf(words: string[]): string[] {
  let all = "";
  let withoutSmallWords = "";
  for (const word of words) {
    all += word.charAt(0);
    if (!INITIALS_SKIP_WORDS.has(word)) {
      withoutSmallWords += word.charAt(0);
    }
  }
  return [withoutSmallWords, all];
}

function isShortFormOf(short: Alias, long: Alias): boolean {
  const letters = short.words[0];
  if (!short.isAcronym || letters === undefined || long.words.length < 2) {
    return false;
  }
  return initialsOf(long.words).includes(letters);
}

function entryMatches(entry: VocabularyEntry, phrase: Alias): boolean {
  for (const alias of entry.aliases) {
    if (sameWords(alias.words, phrase.words)) {
      return true;
    }
    if (entry.kind !== "entity") {
      continue;
    }
    if (isShortFormOf(phrase, alias) || isShortFormOf(alias, phrase)) {
      return true;
    }
  }
  return false;
}

function longestAliasIn(
  vocabulary: VocabularyEntry[],
  queryWords: string[],
): string[] | null {
  let longest: string[] | null = null;
  let longestLength = 0;

  for (const entry of vocabulary) {
    for (const alias of entry.aliases) {
      const length = alias.words.join(" ").length;
      if (length > longestLength && containsRun(queryWords, alias.words)) {
        longest = alias.words;
        longestLength = length;
      }
    }
  }

  return longest;
}

function trimFiller(tokens: string[]): string[] {
  let start = 0;
  let end = tokens.length;
  while (start < end && FILLER_WORDS.has((tokens[start] ?? "").toLowerCase())) {
    start += 1;
  }
  while (
    end > start &&
    FILLER_WORDS.has((tokens[end - 1] ?? "").toLowerCase())
  ) {
    end -= 1;
  }
  return tokens.slice(start, end);
}

function untilClauseBreak(tokens: string[]): string[] {
  const kept: string[] = [];
  for (const token of tokens) {
    if (kept.length > 0 && CLAUSE_BREAKS.has(token.toLowerCase())) {
      break;
    }
    kept.push(token);
  }
  return kept;
}

// The best plain reading of a query that names nothing on the map:
// "Who can get me into Acme Robotics?" gives "Acme Robotics".
function guessTargetText(query: string): string {
  const tokens: string[] = [];
  for (const rawToken of query.trim().split(/\s+/)) {
    const token = rawToken.replace(/^[^A-Za-z0-9]+|[^A-Za-z0-9]+$/g, "");
    if (token !== "") {
      tokens.push(token);
    }
  }

  const lowered: string[] = [];
  for (const token of tokens) {
    lowered.push(token.toLowerCase());
  }

  for (const marker of TARGET_MARKERS) {
    const markerIndex = lowered.lastIndexOf(marker);
    if (markerIndex === -1) {
      continue;
    }
    const afterMarker = tokens.slice(markerIndex + 1);
    const candidate = trimFiller(untilClauseBreak(trimFiller(afterMarker)));
    if (candidate.length > 0) {
      return candidate.join(" ");
    }
  }

  const withoutFiller = trimFiller(tokens);
  if (withoutFiller.length > 0) {
    return withoutFiller.join(" ");
  }
  return query.trim();
}

function describeMatches(matches: VocabularyEntry[]): TargetMatch | null {
  const entityKeys: string[] = [];
  const personIds: string[] = [];
  let firstPerson: VocabularyEntry | null = null;
  let firstEntity: VocabularyEntry | null = null;
  let everyEntityIsCreator = true;

  for (const entry of matches) {
    if (entry.kind === "person") {
      personIds.push(entry.id);
      firstPerson = firstPerson ?? entry;
      continue;
    }
    entityKeys.push(entry.id);
    firstEntity = firstEntity ?? entry;
    if (!entry.onlyCollab) {
      everyEntityIsCreator = false;
    }
  }

  if (firstPerson !== null) {
    const target: Target = { kind: "person", name: firstPerson.name };
    return { target, entityKeys, personIds };
  }
  if (firstEntity !== null) {
    const kind = everyEntityIsCreator ? "person" : "company";
    const target: Target = { kind, name: firstEntity.name };
    return { target, entityKeys, personIds };
  }
  return null;
}

function matchPhrase(
  vocabulary: VocabularyEntry[],
  phrase: Alias,
): TargetMatch | null {
  const matches: VocabularyEntry[] = [];
  for (const entry of vocabulary) {
    if (entryMatches(entry, phrase)) {
      matches.push(entry);
    }
  }
  return describeMatches(matches);
}

export function findTarget(
  people: MapPerson[],
  query: string,
  goal: Goal,
): TargetMatch {
  const vocabulary = buildVocabulary(people);

  const namedInQuery = longestAliasIn(vocabulary, toWords(query));
  if (namedInQuery !== null) {
    // "RBC" typed in capitals also stands for a longer name on the map.
    const onlyWord = namedInQuery.length === 1 ? namedInQuery[0] : undefined;
    const phrase = {
      words: namedInQuery,
      isAcronym: onlyWord !== undefined && isTypedInCaps(query, onlyWord),
    };
    const match = matchPhrase(vocabulary, phrase);
    if (match !== null) {
      return match;
    }
  }

  // Nothing is spelled out, so try the guess as a short form: "RBC" for
  // "Royal Bank of Canada", or the other way round.
  const guess = guessTargetText(query);
  const guessPhrase = { words: toWords(guess), isAcronym: isAllCaps(guess) };
  const shortFormMatch = matchPhrase(vocabulary, guessPhrase);
  if (shortFormMatch !== null) {
    return shortFormMatch;
  }

  return {
    target: { kind: GUESS_KIND_BY_GOAL[goal], name: guess },
    entityKeys: [],
    personIds: [],
  };
}
