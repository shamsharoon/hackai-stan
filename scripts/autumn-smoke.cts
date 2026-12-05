// Entry for the Autumn smoke run. tsx runs a .cts file as CommonJS, and
// ts-results only exposes Ok and Err to CommonJS under plain Node (the same
// reason as prisma/seed.cts). The script itself is in autumn-smoke.ts.
import "./autumn-smoke";
