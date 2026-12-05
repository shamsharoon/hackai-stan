// Owner choices that may change. Import from here instead of repeating a value.
export const APP_NAME = "Warm Path";
export const APP_TAGLINE =
  "Find who can introduce you, and what to say to them.";

// A map with fewer people than this switches to Grow your network.
export const SMALL_NETWORK_THRESHOLD = 10;

// A cached person or company older than this is researched again.
export const CACHE_MAX_AGE_DAYS = 30;

// The default model on OpenRouter. OPENROUTER_MODEL overrides it.
export const DEFAULT_OPENROUTER_MODEL = "anthropic/claude-sonnet-4.5";
