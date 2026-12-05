import { describe, expect, it } from "vitest";

import { CONNECTIONS } from "./demo-connections";

const FIRST_NAMES_THEN_LAST_INITIAL = /^(\p{Lu}\p{L}*[ -])+\p{Lu}\.$/u;

describe("demo connections", () => {
  it("name each real person by first name and last initial only", () => {
    const namesWithMoreThanAnInitial: string[] = [];
    for (const connection of CONNECTIONS) {
      if (!FIRST_NAMES_THEN_LAST_INITIAL.test(connection.name)) {
        namesWithMoreThanAnInitial.push(connection.name);
      }
    }

    expect(namesWithMoreThanAnInitial).toEqual([]);
  });
});
