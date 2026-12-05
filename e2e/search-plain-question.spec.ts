import { expect, test } from "@playwright/test";

import { openDemoMap, signIn, uniqueEmail } from "./helpers";
import { pathCards, pathNames, searchFor } from "./search-helpers";

test("a plain question gives the same paths and ask as typing the company name", async ({
  page,
}) => {
  await signIn(page, uniqueEmail("question"));
  await openDemoMap(page);

  await searchFor(page, "RBC");
  const typedNames = await pathNames(page);
  const typedWhy = await pathCards(page)
    .first()
    .getByTestId("path-why")
    .textContent();
  const typedSubject = await page.getByTestId("ask-subject").inputValue();
  const typedBody = await page.getByTestId("ask-body").inputValue();
  expect(typedNames[0]).toBe("Tobias Lindqvist");

  await searchFor(page, "Who can connect me with someone at RBC?");

  await expect(page.getByTestId("result-summary")).toHaveText("3 paths to RBC");
  expect(await pathNames(page)).toEqual(typedNames);
  await expect(pathCards(page).first().getByTestId("path-why")).toHaveText(
    typedWhy ?? "",
  );
  await expect(page.getByTestId("ask-subject")).toHaveValue(typedSubject);
  await expect(page.getByTestId("ask-body")).toHaveValue(typedBody);
});
