// Owner choices that may change. Import from here instead of repeating a value.
export const APP_NAME = "Warm Path";
export const APP_TAGLINE =
  "Find who can introduce you, and what to say to them.";

// A map with fewer people than this switches to Grow your network.
export const SMALL_NETWORK_THRESHOLD = 10;

// A cached person or company older than this is researched again.
export const CACHE_MAX_AGE_DAYS = 30;

// How many public connections one map asks Autumn to find through the
// creator's links. Each one costs credits twice: once for the map and once for
// the past-jobs pass.
export const MAP_TARGET_COUNT = 15;

// What one person costs on Autumn's cheapest tier, for the estimate shown
// before a map starts: about 4 credits to research and 3 for past jobs.
export const CREDITS_PER_PERSON_ESTIMATE = 7;

// The most people one audience file may hold. Each one is an Autumn lookup.
export const MAX_AUDIENCE_MEMBERS = 200;

// The default model on OpenRouter. OPENROUTER_MODEL overrides it.
export const DEFAULT_OPENROUTER_MODEL = "anthropic/claude-sonnet-4.5";

// How many of the creator's connections a live second hop asks Autumn about.
export const SECOND_HOP_CONNECTIONS = 3;

// A second hop or a Grow run still going after this long is stopped, so the
// panel never waits forever. Real runs took 115 and 47 seconds (December 2026).
export const SECOND_HOP_TIMEOUT_MS = 5 * 60_000;
export const GROW_TIMEOUT_MS = 3 * 60_000;

// How long each usually takes, for the line under its progress.
export const SECOND_HOP_USUAL_SECONDS = 120;
export const GROW_USUAL_SECONDS = 50;

// How many people Grow your network suggests.
export const GROW_SUGGESTION_COUNT = 3;
