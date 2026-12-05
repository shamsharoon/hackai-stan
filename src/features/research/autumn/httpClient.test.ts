import { describe, expect, it } from "vitest";

import { NotConnectedError } from "@/server/errors";

import {
  AutumnError,
  AutumnOutOfCreditsError,
  AutumnRateLimitedError,
} from "./errors";
import { createHttpAutumnClient } from "./httpClient";
import {
  buildMapResearch,
  parseMapResearchRow,
  parsePastJobsRow,
} from "./tasks";

type Call = { method: string; url: URL; headers: Headers; body: unknown };
type Reply = {
  status: number;
  body: unknown;
  headers?: Record<string, string>;
};

// Stands in for Autumn's servers. It answers each request in order and keeps
// what was sent.
function stubAutumn(replies: Reply[]) {
  const calls: Call[] = [];
  const queue = [...replies];

  const fetchFn: typeof fetch = (input, init) => {
    const bodyText = typeof init?.body === "string" ? init.body : null;
    const body: unknown = bodyText === null ? null : JSON.parse(bodyText);
    calls.push({
      method: init?.method ?? "GET",
      url: new URL(input instanceof Request ? input.url : input.toString()),
      headers: new Headers(init?.headers),
      body,
    });

    const reply = queue.shift();
    if (reply === undefined) {
      return Promise.reject(new Error("No reply left for this request."));
    }
    return Promise.resolve(
      new Response(JSON.stringify(reply.body), {
        status: reply.status,
        headers: reply.headers ?? {},
      }),
    );
  };

  const client = createHttpAutumnClient({ apiKey: "test-key", fetchFn });
  return { client, calls };
}

// One output row in the shape the real API sent on 2026-12-05, with made-up
// people. A cell holds a value and a source id, an empty cell holds a reason,
// and Autumn adds rule_* columns of its own.
const TEAMMATE_ROW = {
  name: { value: "Avery Stone", source_id: "b275e" },
  relation: { value: "hackathon teammate", source_id: "b275e" },
  shared_context: { value: "PixelForge", source_id: "b275e" },
  connection_source_url: {
    value: "https://devpost.com/software/pixelforge",
    source_id: "b275e",
  },
  current_role: { value: "Software Engineer", source_id: "27f77" },
  current_company: { value: "Shopify", source_id: "27f77" },
  current_company_source_url: {
    value: "https://linkedin.com/in/avery-stone-example",
    source_id: "27f77",
  },
  linkedin_url: {
    value: "https://linkedin.com/in/avery-stone-example",
    source_id: "27f77",
  },
  profile_url: {
    value: "https://github.com/avery-stone-example",
    source_id: "a875c",
  },
  lookup_key: {
    value: null,
    reasoning: "Found through the creator's links, not the audience list.",
  },
  rule_real_person: {
    value: "match",
    evidence: [["b275e", "Created by Avery Stone"]],
    reasoning: "The project page lists Avery Stone as a creator.",
    source_id: "b275e",
    source_ids: ["b275e", "27f77"],
  },
  past_company_1: { value: "Lyft", source_id: "27f77" },
  past_role_1: { value: "Software Engineer Intern", source_id: "27f77" },
  past_source_url_1: {
    value: "https://linkedin.com/in/avery-stone-example",
    source_id: "27f77",
  },
  past_company_2: { value: null, reasoning: "No earlier employer is public." },
  past_role_2: { value: null, reasoning: "No earlier employer is public." },
  past_source_url_2: {
    value: null,
    reasoning: "No earlier employer is public.",
  },
};

describe("the real Autumn client", () => {
  it("starts a task with the columns inside the task spec", async () => {
    const { client, calls } = stubAutumn([
      {
        status: 200,
        body: { task_id: "cf632db7", state: "working", done: false },
      },
    ]);
    const task = buildMapResearch({
      links: ["https://github.com/example-creator"],
      audience: [],
      maxConnections: 3,
    });

    const started = await client.startTask(task);

    expect(started.ok).toBe(true);
    expect(started.val).toEqual({ taskId: "cf632db7" });
    const call = calls[0];
    expect(call?.method).toBe("POST");
    expect(call?.url.pathname).toBe("/task/start");
    expect(call?.headers.get("x-api-key")).toBe("test-key");
    expect(call?.body).toMatchObject({
      clarify: false,
      task: {
        brief: task.prompt,
        output: {
          kind: "research",
          schema: task.schema,
          schema_order: task.schemaOrder,
          target_count: 3,
        },
      },
    });
  });

  it("reads rows in Autumn's cell shape into people with sources", async () => {
    const { client } = stubAutumn([
      { status: 200, body: { total: 1, offset: 0, rows: [TEAMMATE_ROW] } },
    ]);

    const page = await client.getRows("cf632db7", null);
    if (page.err) {
      throw page.val;
    }
    const row = page.val.rows[0];
    if (row === undefined) {
      throw new Error("Expected one row.");
    }

    const found = parseMapResearchRow(row);
    if (found.err) {
      throw new Error("The row should parse.");
    }
    expect(found.val.lookupKey).toBeNull();
    expect(found.val.person).toMatchObject({
      identityKey: "name:avery-stone",
      name: "Avery Stone",
      kind: "KNOWN",
      hop: 1,
      relation: "hackathon teammate",
      sharedContext: "PixelForge",
      currentRole: "Software Engineer",
      profileLinks: [
        "https://linkedin.com/in/avery-stone-example",
        "https://github.com/avery-stone-example",
      ],
      sources: [
        { label: "Devpost", url: "https://devpost.com/software/pixelforge" },
        {
          label: "LinkedIn",
          url: "https://linkedin.com/in/avery-stone-example",
        },
      ],
      affiliations: [
        {
          entityName: "Shopify",
          kind: "NOW",
          role: "Software Engineer",
          sourceUrl: "https://linkedin.com/in/avery-stone-example",
        },
      ],
    });

    const pastJobs = parsePastJobsRow(row);
    if (pastJobs.err) {
      throw new Error("The past jobs should parse.");
    }
    expect(pastJobs.val).toEqual({
      identityKey: "name:avery-stone",
      affiliations: [
        {
          entityName: "Lyft",
          kind: "BEFORE",
          role: "Software Engineer Intern",
          sourceUrl: "https://linkedin.com/in/avery-stone-example",
        },
      ],
    });
  });

  it("gives a cell the URL of its source when Autumn sends the source list", async () => {
    const { client } = stubAutumn([
      {
        status: 200,
        body: {
          total: 1,
          rows: [
            {
              _row_id: "row-7",
              _sources: { s1: "https://example.com/about" },
              name: { value: "Avery Stone", source_id: "s1" },
              current_company: { value: "Shopify", source_id: "s2" },
            },
          ],
        },
      },
    ]);

    const page = await client.getRows("cf632db7", null);

    expect(page.val).toMatchObject({
      rows: [
        {
          rowId: "row-7",
          cells: { name: "Avery Stone", current_company: "Shopify" },
          sources: { name: "https://example.com/about", current_company: null },
        },
      ],
    });
  });

  it("follows the next cursor and returns where to pick up later", async () => {
    const { client, calls } = stubAutumn([
      {
        status: 200,
        body: {
          total: 3,
          offset: 2,
          rows: [{ name: { value: "Third", source_id: "a" } }],
          _next_cursor: "3",
        },
      },
      {
        status: 200,
        body: {
          total: 4,
          offset: 3,
          rows: [{ name: { value: "Fourth", source_id: "a" } }],
        },
      },
    ]);

    const page = await client.getRows("cf632db7", "2");
    if (page.err) {
      throw page.val;
    }

    expect(page.val.rows.map((row) => row.cells.name)).toEqual([
      "Third",
      "Fourth",
    ]);
    expect(page.val.rows.map((row) => row.rowId)).toEqual(["2", "3"]);
    expect(page.val.nextCursor).toBe("4");
    expect(calls.map((call) => call.url.searchParams.get("cursor"))).toEqual([
      "2",
      "3",
    ]);
  });

  it("maps Autumn's state names and falls back to the stage for a message", async () => {
    const { client } = stubAutumn([
      {
        status: 200,
        body: {
          state: "working",
          done: false,
          message: "",
          stage: "researching",
          progress: { rows: 2, target: 3 },
          credits_used: 7,
          error: null,
        },
      },
      {
        status: 200,
        body: { state: "input-required", done: true, message: "Which one?" },
      },
      {
        status: 200,
        body: {
          state: "failed",
          done: true,
          message: null,
          error: { code: "out_of_credits", message: "Out of credits." },
        },
      },
    ]);

    const working = await client.getState("cf632db7");
    const needsInput = await client.getState("cf632db7");
    const failed = await client.getState("cf632db7");

    expect(working.val).toEqual({
      state: "working",
      done: false,
      message: "researching",
      rows: 2,
      creditsUsed: 7,
      error: null,
      errorCode: null,
    });
    expect(needsInput.val).toMatchObject({
      state: "needs_input",
      done: true,
      message: "Which one?",
    });
    expect(failed.val).toMatchObject({
      state: "failed",
      error: "Out of credits.",
      errorCode: "out_of_credits",
    });
  });

  it("turns HTTP errors into typed errors", async () => {
    const errorBody = (error: string, extra: object = {}) => ({
      error,
      message: "Autumn's own words.",
      retryable: false,
      request_id: "req_1",
      ...extra,
    });
    const { client } = stubAutumn([
      { status: 401, body: errorBody("unauthorized") },
      { status: 402, body: errorBody("out_of_credits") },
      {
        status: 429,
        body: errorBody("rate_limited", { retryable: true, retry_after: 10 }),
      },
      { status: 404, body: errorBody("task_not_found") },
    ]);

    const rejectedKey = await client.getCredits();
    const outOfCredits = await client.continueTask("cf632db7", "More.");
    const rateLimited = await client.getState("cf632db7");
    const missing = await client.getState("nope");

    expect(rejectedKey.val).toBeInstanceOf(NotConnectedError);
    expect(outOfCredits.val).toBeInstanceOf(AutumnOutOfCreditsError);
    expect(rateLimited.val).toBeInstanceOf(AutumnRateLimitedError);
    expect(rateLimited.val).toMatchObject({ retryAfterSeconds: 10 });
    expect(missing.val).toBeInstanceOf(AutumnError);
    expect(missing.val).toMatchObject({
      apiCode: "task_not_found",
      retryable: false,
    });
  });

  it("returns an error when a reply does not have the expected shape", async () => {
    const { client } = stubAutumn([{ status: 200, body: { rows: "nope" } }]);

    const page = await client.getRows("cf632db7", null);

    expect(page.val).toBeInstanceOf(AutumnError);
  });
});
