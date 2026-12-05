import { expect, test } from "@playwright/test";

import { openDemoMap, signIn, uniqueEmail } from "./helpers";
import { pathCards, searchFor } from "./search-helpers";

test.use({ permissions: ["clipboard-read", "clipboard-write"] });

// The subject and body a mailto link would open the mail app with.
function readMailto(href: string): {
  to: string;
  subject: string | null;
  body: string | null;
} {
  const link = new URL(href);
  return {
    to: link.pathname,
    subject: link.searchParams.get("subject"),
    body: link.searchParams.get("body"),
  };
}

test("the ask can be copied, opened as an email, and the person's profile opened", async ({
  page,
}) => {
  await signIn(page, uniqueEmail("draft"));
  await openDemoMap(page);
  await searchFor(page, "Notion");

  const subject = await page.getByTestId("ask-subject").inputValue();
  const body = await page.getByTestId("ask-body").inputValue();
  expect(subject).toContain("Notion");
  expect(body).toContain("Hi Priya");

  // Copy says so in place, and the clipboard holds the subject and the body.
  const copy = page.getByTestId("ask-copy");
  await copy.click();
  await expect(copy).toHaveText("Copied");
  const copied = await page.evaluate(() => navigator.clipboard.readText());
  expect(copied).toBe(`${subject}\n\n${body}`);

  // Open email is a mailto link to the person, with the ask filled in.
  const emailHref = await page.getByTestId("ask-email").getAttribute("href");
  expect(emailHref).toMatch(/^mailto:/);
  const mail = readMailto(emailHref ?? "");
  expect(mail.to).toBe("priya.raman@example.com");
  expect(mail.subject).toBe(subject);
  expect(mail.body).toBe(body);

  // Open profile goes to their public profile in a new tab.
  const profile = page.getByTestId("ask-profile");
  await expect(profile).toHaveAttribute("href", /^https?:\/\/.*priya-raman/);
  await expect(profile).toHaveAttribute("target", "_blank");
});

test("an edited ask is what gets copied and emailed", async ({ page }) => {
  await signIn(page, uniqueEmail("draft-edit"));
  await openDemoMap(page);
  await searchFor(page, "Notion");

  await page.getByTestId("ask-subject").fill("Quick favour");
  await page.getByTestId("ask-body").fill("Hi Priya, could we talk on Friday?");

  await page.getByTestId("ask-copy").click();
  await expect(page.getByTestId("ask-copy")).toHaveText("Copied");
  const copied = await page.evaluate(() => navigator.clipboard.readText());
  expect(copied).toBe("Quick favour\n\nHi Priya, could we talk on Friday?");

  const emailHref = await page.getByTestId("ask-email").getAttribute("href");
  const mail = readMailto(emailHref ?? "");
  expect(mail.subject).toBe("Quick favour");
  expect(mail.body).toBe("Hi Priya, could we talk on Friday?");
});

test("a person with no public profile says so instead of offering the link", async ({
  page,
}) => {
  await signIn(page, uniqueEmail("draft-noprofile"));
  await openDemoMap(page);
  await searchFor(page, "Notion");

  // Jonathan was found through a collab, with no profile link saved.
  await pathCards(page).nth(1).getByTestId("path-pick").click();

  await expect(page.getByTestId("ask-to")).toHaveText("Jonathan M.");
  await expect(page.getByTestId("ask-no-profile")).toBeVisible();
  await expect(page.getByTestId("ask-profile")).toHaveCount(0);
});
