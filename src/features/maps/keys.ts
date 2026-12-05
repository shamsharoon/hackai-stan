// Keys that decide when two records are the same thing. Every writer and every
// search uses these, so "Shopify", "shopify " and "Shopify Inc." meet in one place.

const COMPANY_SUFFIXES = [
  "inc",
  "incorporated",
  "ltd",
  "limited",
  "llc",
  "corp",
  "corporation",
  "co",
];

export function toEntityKey(name: string): string {
  const lowered = name.toLowerCase().replace(/&/g, " and ");
  const words = lowered.split(/[^a-z0-9]+/).filter((word) => word !== "");

  while (words.length > 1) {
    const last = words[words.length - 1];
    if (last === undefined || !COMPANY_SUFFIXES.includes(last)) {
      break;
    }
    words.pop();
  }

  return words.join("-");
}

export type IdentityInput = {
  email: string | null;
  handle: string | null;
  platform: string | null;
  profileLinks: string[];
  name: string;
};

function normaliseUrl(url: string): string {
  const withoutProtocol = url.trim().toLowerCase().replace(/^https?:\/\//, "");
  return withoutProtocol.replace(/^www\./, "").replace(/\/+$/, "");
}

// Every key a person can be found by, strongest first. The graph cache stores all of them.
export function toIdentityKeys(input: IdentityInput): string[] {
  const keys: string[] = [];

  if (input.email !== null && input.email.trim() !== "") {
    keys.push(`email:${input.email.trim().toLowerCase()}`);
  }
  for (const link of input.profileLinks) {
    keys.push(`url:${normaliseUrl(link)}`);
  }
  if (input.handle !== null && input.handle.trim() !== "") {
    const platform = (input.platform ?? "unknown").trim().toLowerCase();
    const handle = input.handle.trim().toLowerCase().replace(/^@/, "");
    keys.push(`handle:${platform}:${handle}`);
  }

  return keys;
}

// The one key a person is saved under inside a map.
export function toIdentityKey(input: IdentityInput): string {
  const keys = toIdentityKeys(input);
  const strongest = keys[0];
  if (strongest !== undefined) {
    return strongest;
  }

  return `name:${toEntityKey(input.name)}`;
}
