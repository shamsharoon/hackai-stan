import { expect, test, type Locator, type Page } from "@playwright/test";

import { signIn, uniqueEmail } from "./helpers";
import {
  addLink,
  loadAudienceFile,
  newMember,
  startMap,
  waitForMap,
  waitForPastJobs,
} from "./mapping-helpers";
import { searchFor } from "./search-helpers";

test.use({ permissions: ["clipboard-read", "clipboard-write"] });

// On the fake Autumn a Grow run finds Maya Okafor, Daniel Reyes and Amara
// Singh, and a second hop into a target with "nowhere" in it finds no one.
const RUN_TIMEOUT = 40_000;
const PEOPLE_TO_MEET = ["Amara Singh", "Daniel Reyes", "Maya Okafor"];

function suggestions(page: Page): Locator {
  return page.getByTestId("grow-suggestion");
}

function peopleToMeet(page: Page): Locator {
  return page.locator(
    '[data-testid="map-node-person"][data-person-kind="TO_MEET"]',
  );
}

// Every card has a link that opens in a new tab and a draft with words in it.
async function expectLinkAndDraft(page: Page): Promise<void> {
  for (const card of await suggestions(page).all()) {
    const link = card.getByTestId("grow-link");
    await expect(link).toHaveAttribute("href", /^https:\/\//);
    await expect(link).toHaveAttribute("target", "_blank");
    await expect(card.getByTestId("grow-draft")).not.toHaveValue("");
    await expect(card.getByTestId("grow-action")).not.toBeEmpty();
    await expect(card.getByTestId("grow-why")).not.toBeEmpty();
  }
}

test("a map with fewer than 10 people shows Grow your network, then three people to meet", async ({
  page,
}) => {
  test.setTimeout(120_000);
  await signIn(page, uniqueEmail("grow-small"));
  await page.goto("/maps/new");
  await loadAudienceFile(page, "small-audience.csv", [
    newMember("Ada Buyer"),
    newMember("Cy Commenter", { comments: 6 }),
    newMember("Mei Commenter", { comments: 2 }),
    newMember("Lia Liker", { likes: 20 }),
    newMember("Noor Liker", { likes: 3 }),
  ]);
  await startMap(page);
  await waitForMap(page);
  // The page reads itself again when past jobs land. Wait that out, so the
  // checks below only pass if these features refresh the map themselves.
  await waitForPastJobs(page);

  // Before any search: who to talk to next, from the map itself.
  await expect(page.getByTestId("no-path")).toHaveAttribute(
    "data-reason",
    "small-network",
  );
  await expect(page.getByTestId("grow-intro")).toHaveText(
    "Your map has 5 people. Here is who to talk to next.",
  );
  const grow = page.getByTestId("grow-network");
  await expect(grow).toHaveAttribute("data-source", "map");
  await expect(suggestions(page)).toHaveCount(3);
  await expect(suggestions(page).getByTestId("grow-name")).toHaveText([
    "Cy Commenter",
    "Mei Commenter",
    "Lia Liker",
  ]);
  await expect(suggestions(page).first()).toHaveAttribute("data-origin", "map");
  await expectLinkAndDraft(page);
  await expect(peopleToMeet(page)).toHaveCount(0);

  // A search with no path skips the second hop and finds new people instead.
  await searchFor(page, "Figma");

  const hop = page.getByTestId("second-hop");
  await expect(hop).toHaveAttribute("data-skip-reason", "small_network");
  await expect(hop).toContainText("Your map has 5 people");
  await expect(grow).toHaveAttribute("data-state", "researching");
  await expect(page.getByTestId("run-stage")).toBeVisible();
  await expect(grow).toHaveAttribute("data-source", "research", {
    timeout: RUN_TIMEOUT,
  });
  await expect(suggestions(page)).toHaveCount(3);
  await expect(suggestions(page).first()).toHaveAttribute("data-origin", "new");
  await expectLinkAndDraft(page);
  await expect(page.getByTestId("grow-note")).toContainText("11 credits used");

  // They are on the map as people to meet, without a reload.
  await expect(peopleToMeet(page)).toHaveCount(3);
  for (const name of PEOPLE_TO_MEET) {
    await expect(peopleToMeet(page).filter({ hasText: name })).toHaveCount(1);
  }

  // The draft can be changed, and Copy confirms in place.
  const card = suggestions(page).filter({ hasText: "Daniel Reyes" });
  const draft = card.getByTestId("grow-draft");
  await expect(draft).toHaveValue(/Daniel/);
  await draft.fill("Daniel, loved this one.");
  const copy = card.getByTestId("grow-copy");
  await copy.click();
  await expect(copy).toHaveText("Copied");
  const copied = await page.evaluate(() => navigator.clipboard.readText());
  expect(copied).toBe("Daniel, loved this one.");
});

test("a search with no path and no second hop ends in Grow your network", async ({
  page,
}) => {
  test.setTimeout(150_000);
  await signIn(page, uniqueEmail("grow-nopath"));
  await page.goto("/maps/new");
  await addLink(page, "https://github.com/example-creator");
  await startMap(page);
  await waitForMap(page);
  // The page reads itself again when past jobs land. Wait that out, so the
  // checks below only pass if these features refresh the map themselves.
  await waitForPastJobs(page);

  await searchFor(page, "Nowhere Bakery");

  await expect(page.getByTestId("second-hop")).toHaveAttribute(
    "data-state",
    "empty",
    { timeout: RUN_TIMEOUT },
  );
  const grow = page.getByTestId("grow-network");
  await expect(grow).toHaveAttribute("data-source", "research", {
    timeout: RUN_TIMEOUT,
  });
  await expect(suggestions(page)).toHaveCount(3);
  await expect(suggestions(page).getByTestId("grow-origin")).toHaveText([
    "New",
    "New",
    "New",
  ]);
  await expectLinkAndDraft(page);
  await expect(peopleToMeet(page)).toHaveCount(3);
});
