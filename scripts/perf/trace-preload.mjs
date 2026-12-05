// Loaded into the app server by scripts/perf/server.ts (node --import). It
// records every outgoing HTTP request and every Postgres query the server
// makes, so a perf run can count round trips per page load without changing
// app code. Recording is off until the server gets SIGUSR2, and the same signal
// turns it off again, so the timed runs are not slowed by the file writes.
//
// It can also hold each query and each outgoing request back by a fixed time
// (PERF_DB_DELAY_MS, PERF_HTTP_DELAY_MS). On one laptop the database answers in
// well under a millisecond, which hides what a round trip costs once the app
// and the database are on different machines.
import fs from "node:fs";
import { createRequire } from "node:module";
import path from "node:path";

const traceFile = process.env.PERF_TRACE_FILE;
const databaseDelayMs = Number(process.env.PERF_DB_DELAY_MS ?? "0");
const httpDelayMs = Number(process.env.PERF_HTTP_DELAY_MS ?? "0");

/** @param {number} ms */
function wait(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

/** @param {string} file */
function install(file) {
  const fd = fs.openSync(file, "a");
  let recording = false;

  process.on("SIGUSR2", () => {
    recording = !recording;
  });

  /** @param {Record<string, string | number | null>} event */
  function record(event) {
    fs.writeSync(fd, JSON.stringify(event) + "\n");
  }

  const realFetch = globalThis.fetch;
  globalThis.fetch = async function tracedFetch(input, init) {
    if (!recording && httpDelayMs === 0) {
      return realFetch(input, init);
    }
    const url = new URL(input instanceof Request ? input.url : input);
    const startedAt = performance.now();
    if (httpDelayMs > 0) {
      await wait(httpDelayMs);
    }
    const response = await realFetch(input, init);
    if (recording) {
      record({
        kind: "fetch",
        url: url.origin + url.pathname,
        status: response.status,
        ms: performance.now() - startedAt,
      });
    }
    return response;
  };

  // pg is not a direct dependency, so it is found the way Prisma's adapter finds it.
  const appRequire = createRequire(path.join(process.cwd(), "package.json"));
  const adapterPath = appRequire.resolve("@prisma/adapter-pg");
  const pg = createRequire(adapterPath)("pg");

  // Always recorded: more than one pool in a process means the app builds its
  // database client more than once.
  const RealPool = pg.Pool;
  pg.Pool = class TracedPool extends RealPool {
    /** @param {unknown[]} args */
    constructor(...args) {
      super(...args);
      record({ kind: "pool", pid: process.pid });
    }
  };

  const realQuery = pg.Client.prototype.query;
  /** @param {unknown[]} args */
  pg.Client.prototype.query = function tracedQuery(...args) {
    if (!recording && databaseDelayMs === 0) {
      return realQuery.apply(this, args);
    }
    const config = args[0];
    let text = "";
    if (typeof config === "string") {
      text = config;
    } else if (
      typeof config === "object" &&
      config !== null &&
      "text" in config
    ) {
      text = String(config.text);
    }

    const startedAt = performance.now();
    /** @param {number | null} rows */
    function recordQuery(rows) {
      if (recording) {
        record({ kind: "pg", text, rows, ms: performance.now() - startedAt });
      }
    }

    // A pool passes a callback. A single client returns a promise.
    const callback = args[args.length - 1];
    if (typeof callback === "function") {
      args[args.length - 1] = function tracedCallback(
        /** @type {unknown} */ error,
        /** @type {{ rowCount: number | null } | undefined} */ value,
      ) {
        recordQuery(value?.rowCount ?? null);
        return callback(error, value);
      };
      if (databaseDelayMs > 0) {
        setTimeout(() => realQuery.apply(this, args), databaseDelayMs);
        return undefined;
      }
      return realQuery.apply(this, args);
    }

    const sent =
      databaseDelayMs > 0
        ? wait(databaseDelayMs).then(() => realQuery.apply(this, args))
        : realQuery.apply(this, args);
    if (!(sent instanceof Promise)) {
      return sent;
    }
    return sent.then((value) => {
      recordQuery(value.rowCount);
      return value;
    });
  };
}

if (traceFile) {
  install(traceFile);
}
