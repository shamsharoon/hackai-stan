import { Client } from "@modelcontextprotocol/sdk/client/index.js";
import { StreamableHTTPClientTransport } from "@modelcontextprotocol/sdk/client/streamableHttp.js";
import { expect, test, type APIRequestContext } from "@playwright/test";
import { z } from "zod";

import { signIn, uniqueEmail } from "./helpers";

const QUESTION = "Who can connect me with someone at RBC?";

// The parts of the tool's JSON this spec checks.
const toolOutputSchema = z.object({
  map: z.string(),
  target: z.object({ kind: z.string(), name: z.string() }),
  outcome: z.string(),
  paths: z.array(
    z.object({
      rank: z.number(),
      person: z.string(),
      viaPerson: z.string().nullable(),
      why: z.string(),
      rankReason: z.string(),
      sources: z.array(z.object({ label: z.string(), url: z.string() })),
    }),
  ),
  draft: z.object({ subject: z.string(), body: z.string() }).nullable(),
});

const textResultSchema = z.object({
  isError: z.boolean().optional(),
  content: z.array(z.object({ type: z.literal("text"), text: z.string() })),
});

function mcpUrl(baseURL: string | undefined): URL {
  if (baseURL === undefined) {
    throw new Error("playwright.config.ts sets a baseURL for every project");
  }
  return new URL("/api/mcp", baseURL);
}

// A real MCP client, the same kind an assistant uses.
async function connectClient(url: URL, key: string): Promise<Client> {
  const transport = new StreamableHTTPClientTransport(url, {
    requestInit: { headers: { Authorization: `Bearer ${key}` } },
  });
  const client = new Client({ name: "warm-path-e2e", version: "1.0.0" });
  await client.connect(transport);
  return client;
}

// The status a plain tools/list request gets with these headers.
async function listToolsStatus(
  request: APIRequestContext,
  headers: Record<string, string>,
): Promise<number> {
  const response = await request.post("/api/mcp", {
    headers: {
      Accept: "application/json, text/event-stream",
      ...headers,
    },
    data: { jsonrpc: "2.0", id: 1, method: "tools/list" },
  });
  return response.status();
}

test("an assistant with a key gets the demo map's top path for RBC", async ({
  page,
  baseURL,
}) => {
  const url = mcpUrl(baseURL);

  await signIn(page, uniqueEmail("maya"));
  await page.goto("/settings");
  await expect(page.getByTestId("mcp-keys-empty")).toBeVisible();

  await page.getByTestId("mcp-key-create").click();
  const shownKey = page.getByTestId("mcp-key-new");
  await expect(shownKey).toHaveText(/^wp_[A-Za-z0-9_-]{43}$/);
  const key = await shownKey.innerText();
  await expect(page.getByTestId("mcp-key-row")).toHaveCount(1);

  const client = await connectClient(url, key);
  const listed = await client.listTools();
  expect(listed.tools.map((tool) => tool.name)).toEqual(["find_connection"]);

  const called = await client.callTool({
    name: "find_connection",
    arguments: { query: QUESTION },
  });
  await client.close();

  const result = textResultSchema.parse(called);
  expect(result.isError).not.toBe(true);
  const firstBlock = result.content[0];
  if (firstBlock === undefined) {
    throw new Error("find_connection returned no content");
  }
  const output = toolOutputSchema.parse(JSON.parse(firstBlock.text));

  expect(output.target).toEqual({ kind: "company", name: "RBC" });
  expect(output.outcome).toBe("direct");

  // The seeded demo map has three people who used to work at RBC. Tobias is
  // first because he is the closest tie.
  expect(output.paths.map((path) => path.person)).toEqual([
    "Tobias Lindqvist",
    "Julian C.",
    "Kaibo H.",
  ]);
  for (const path of output.paths) {
    expect(path.why).toContain("Worked at RBC before");
    expect(path.viaPerson).toBeNull();
    expect(path.rankReason.length).toBeGreaterThan(0);
    expect(path.sources.length).toBeGreaterThan(0);
  }

  // The draft goes to the top person and is signed by the key's owner.
  expect(output.draft?.subject).toContain("RBC");
  expect(output.draft?.body).toContain("Hi Tobias");
  expect(output.draft?.body).toContain("Maya");

  // A reload shows only the start of the key.
  await page.reload();
  await expect(page.getByTestId("mcp-key-new")).toHaveCount(0);
  await expect(page.getByTestId("mcp-key-row")).toContainText(key.slice(0, 11));
  await expect(page.getByTestId("mcp-keys")).not.toContainText(key);
});

test("a call with no key or a wrong key is refused", async ({
  request,
  baseURL,
}) => {
  expect(await listToolsStatus(request, {})).toBe(401);
  expect(
    await listToolsStatus(request, {
      Authorization: "Bearer wp_not-a-real-key",
    }),
  ).toBe(401);

  await expect(
    connectClient(mcpUrl(baseURL), "wp_not-a-real-key"),
  ).rejects.toThrow();
});

test("a revoked key is refused", async ({ page, request, baseURL }) => {
  await signIn(page, uniqueEmail());
  await page.goto("/settings");
  await page.getByTestId("mcp-key-create").click();
  const key = await page.getByTestId("mcp-key-new").innerText();

  expect(
    await listToolsStatus(request, { Authorization: `Bearer ${key}` }),
  ).toBe(200);

  await page.getByTestId("mcp-key-revoke").click();
  await page.getByTestId("mcp-key-revoke-confirm").click();
  await expect(page.getByTestId("mcp-key-row")).toHaveAttribute(
    "data-revoked",
    "true",
  );
  await expect(page.getByTestId("mcp-key-new")).toHaveCount(0);

  expect(
    await listToolsStatus(request, { Authorization: `Bearer ${key}` }),
  ).toBe(401);
  await expect(connectClient(mcpUrl(baseURL), key)).rejects.toThrow();
});
