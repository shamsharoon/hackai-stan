import { readFileSync } from "node:fs";
import path from "node:path";

import { describe, expect, it } from "vitest";

import { audienceSourceFor, countAudience, fileAudienceSource } from "./source";

function readDataFile(name: string): string {
  return readFileSync(path.join(process.cwd(), "data", name), "utf8");
}

async function loadFile(name: string, text: string) {
  return fileAudienceSource({ name, text }).load();
}

function errorMessage(loaded: Awaited<ReturnType<typeof loadFile>>): string {
  if (loaded.ok) {
    throw new Error("The file loaded, but it should have been refused.");
  }
  return loaded.val.message;
}

describe("audience sources", () => {
  it("reads the same people from the JSON file, the CSV file and the demo audience", async () => {
    const fromJson = await loadFile(
      "audience.json",
      readDataFile("demo-audience.json"),
    );
    const fromCsv = await loadFile(
      "audience.csv",
      readDataFile("demo-audience.csv"),
    );
    const fromDemo = await audienceSourceFor({ kind: "demo" }).load();

    expect(fromJson.ok).toBe(true);
    expect(fromCsv.val).toEqual(fromJson.val);
    expect(fromDemo.val).toEqual(fromJson.val);
  });

  it("keeps what each person did", async () => {
    const csv = [
      "name,email,handle,platform,bought_product,bought_amount,bought_date,comments_count,comments_last_date,likes_count",
      "Ada Buyer,ada@example.com,,,Creator Program,$149,2026-10-12,,,",
      "Ben Commenter,,bencomments,youtube,,,,6,2026-11-20,",
      "Cy Liker,cy@example.com,,,,,,,,20",
    ].join("\n");

    const loaded = await loadFile("stan.csv", csv);
    if (loaded.err) {
      throw loaded.val;
    }

    expect(countAudience(loaded.val)).toEqual({
      people: 3,
      buyers: 1,
      commenters: 1,
      likers: 1,
    });
    expect(loaded.val[0]?.interactions.bought).toEqual([
      { product: "Creator Program", amount: 149, date: "2026-10-12" },
    ]);
    expect(loaded.val[1]).toMatchObject({
      handle: "bencomments",
      platform: "youtube",
      interactions: { comments: { count: 6, lastDate: "2026-11-20" } },
    });
    expect(loaded.val[2]?.interactions.likes).toEqual({ count: 20 });
  });

  it("makes one person of two rows with the same email, with both purchases", async () => {
    const csv = [
      "name,email,bought_product,bought_amount,bought_date",
      "Ada Buyer,ada@example.com,Creator Program,149,2026-10-12",
      "Ada Buyer,ADA@example.com,Template Pack,29,2026-11-02",
    ].join("\n");

    const loaded = await loadFile("stan.csv", csv);
    if (loaded.err) {
      throw loaded.val;
    }

    expect(loaded.val).toHaveLength(1);
    expect(loaded.val[0]?.interactions.bought).toHaveLength(2);
  });

  it("names the row and the column of a bad CSV cell", async () => {
    const csv = [
      "name,email,comments_count",
      "Ada Buyer,ada@example.com,3",
      "Ben Commenter,ben@example.com,lots",
    ].join("\n");

    const loaded = await loadFile("stan.csv", csv);

    const message = errorMessage(loaded);
    expect(message).toContain("Row 3");
    expect(message).toContain("comments_count");
  });

  it("names the row of a JSON person with no name", async () => {
    const json = JSON.stringify([
      { name: "Ada Buyer", email: "ada@example.com" },
      { email: "nobody@example.com" },
    ]);

    const loaded = await loadFile("stan.json", json);

    const message = errorMessage(loaded);
    expect(message).toContain("Row 2");
    expect(message).toContain("name");
  });

  it("refuses a file that is not an audience", async () => {
    const notJson = await loadFile("stan.json", "{ not json");
    const noNameColumn = await loadFile("stan.csv", "first,last\nAda,Buyer");
    const empty = await loadFile("stan.csv", "name,email\n");

    expect(notJson.err).toBe(true);
    expect(noNameColumn.err).toBe(true);
    expect(empty.err).toBe(true);
  });
});
