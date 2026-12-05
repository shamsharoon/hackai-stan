// Imported before any app code. The perf run calls app functions in its own
// process, and with these blank none of them can reach a paid service.
process.env.AUTUMN_API_KEY = "";
process.env.AUTUMN_FAKE = "";
process.env.OPENROUTER_API_KEY = "";
process.env.OPENROUTER_MODEL = "";
