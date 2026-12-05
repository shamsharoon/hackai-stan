// Entry for the perf run. tsx runs a .cts file as CommonJS, and ts-results
// only exposes Ok and Err to CommonJS under plain Node (the same reason as
// prisma/seed.cts). The run itself is in scripts/perf/run.ts.
import "./perf/run";
