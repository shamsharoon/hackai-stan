import { afterEach, describe, expect, it, vi } from "vitest";

// env is read once when the module loads, so each case sets the variables and
// then loads a fresh copy. The error class comes from the same fresh load, or
// instanceof would compare against a stale copy.
async function loadClient(variables: {
  AUTUMN_API_KEY?: string;
  AUTUMN_FAKE?: string;
}) {
  vi.stubEnv("AUTUMN_API_KEY", variables.AUTUMN_API_KEY);
  vi.stubEnv("AUTUMN_FAKE", variables.AUTUMN_FAKE);
  vi.resetModules();
  const { NotConnectedError } = await import("@/server/errors");
  const client = await import("./client");
  return { ...client, NotConnectedError };
}

afterEach(() => {
  vi.unstubAllEnvs();
});

describe("getAutumnClient", () => {
  it("returns the not-connected error with no key and no fake", async () => {
    const { autumnStatus, getAutumnClient, NotConnectedError } =
      await loadClient({});

    const client = getAutumnClient();

    expect(client.err).toBe(true);
    expect(client.val).toBeInstanceOf(NotConnectedError);
    expect(client.val).toMatchObject({ service: "autumn" });
    expect(autumnStatus()).toBe("not_connected");
  });

  it("returns the real client when a key is set", async () => {
    const { autumnStatus, getAutumnClient } = await loadClient({
      AUTUMN_API_KEY: "test-key",
    });

    expect(getAutumnClient().ok).toBe(true);
    expect(autumnStatus()).toBe("connected");
  });

  it("returns the fake when the fake switch is on, even with a key", async () => {
    const { autumnStatus, getAutumnClient } = await loadClient({
      AUTUMN_API_KEY: "test-key",
      AUTUMN_FAKE: "1",
    });

    const client = getAutumnClient();
    if (client.err) {
      throw client.val;
    }
    // Only the fake answers without a network.
    const credits = await client.val.getCredits();

    expect(credits.ok).toBe(true);
    expect(autumnStatus()).toBe("fake");
  });
});
