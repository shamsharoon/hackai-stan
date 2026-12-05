// No person's name goes to the model. The OpenRouter account this app runs on
// swaps a name in a prompt for "[PERSON_NAME]" before the model reads it, so
// "Hi Priya," came back as "Hi [PERSON_NAME],". A name is also a third party's
// data that a model provider has no need to log. Each name is swapped for a
// token the model copies, and swapped back when the answer is in.

export type NameToken = {
  // What the model sees in place of the name, such as "{{TO_FIRST}}".
  token: string;
  name: string;
};

const TOKEN = /\{\{[A-Z_]+\}\}/g;

function escapeForRegExp(text: string): string {
  return text.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

// Swaps every name in the text for its token. A name only counts as a whole
// word, so "Sam" is left alone inside "Samsung".
export function hideNames(text: string, tokens: NameToken[]): string {
  const tokenByName = new Map<string, string>();
  for (const { token, name } of tokens) {
    if (name !== "" && !tokenByName.has(name)) {
      tokenByName.set(name, token);
    }
  }
  if (tokenByName.size === 0) {
    return text;
  }

  // Longest first, so "Priya Raman" is taken whole before "Priya" can match.
  const names = [...tokenByName.keys()];
  names.sort((first, second) => second.length - first.length);
  const alternatives: string[] = [];
  for (const name of names) {
    alternatives.push(escapeForRegExp(name));
  }
  const anyName = new RegExp(
    `(?<![\\p{L}\\p{N}])(?:${alternatives.join("|")})(?![\\p{L}\\p{N}])`,
    "gu",
  );

  return text.replace(anyName, (name) => tokenByName.get(name) ?? name);
}

// Puts the names back where the model kept their tokens.
export function showNames(text: string, tokens: NameToken[]): string {
  let shown = text;
  for (const { token, name } of tokens) {
    shown = shown.replaceAll(token, () => name);
  }
  return shown;
}

// Every token in the text, each one once.
export function findTokens(text: string): string[] {
  return [...new Set(text.match(TOKEN) ?? [])];
}
