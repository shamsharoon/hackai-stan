// Entry for `prisma db seed`. tsx runs a .cts file as CommonJS, and ts-results
// only exposes its named exports (Ok, Err) to CommonJS under plain Node.
// Next's bundler does not have this limit. The seed itself is in seed-demo.ts.
import "./seed-demo";
