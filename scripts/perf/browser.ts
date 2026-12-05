import type {
  Browser,
  BrowserContext,
  Cookie,
  Locator,
  Page,
} from "@playwright/test";
import { createClient } from "@supabase/supabase-js";

declare global {
  interface Window {
    perfHydratedAt?: number;
  }
}

const VIEWPORT = { width: 1440, height: 900 };

// tsx wraps named functions in a helper called __name. Code sent to the page
// keeps those calls, so the page needs the helper too.
const NAME_HELPER = { content: "globalThis.__name = (fn) => fn;" };

export type SignedIn = {
  userId: string;
  email: string;
  context: BrowserContext;
  cookies: Cookie[];
};

export async function signInAs(input: {
  browser: Browser;
  baseURL: string;
  supabaseUrl: string;
  serviceRoleKey: string;
  email: string;
}): Promise<SignedIn> {
  const admin = createClient(input.supabaseUrl, input.serviceRoleKey, {
    auth: { autoRefreshToken: false, persistSession: false },
  });
  const { data, error } = await admin.auth.admin.generateLink({
    type: "magiclink",
    email: input.email,
  });
  if (error !== null) {
    throw new Error(`Could not make a sign-in link: ${error.message}`);
  }

  const link = new URL("/auth/confirm", input.baseURL);
  link.searchParams.set("token_hash", data.properties.hashed_token);
  link.searchParams.set("type", data.properties.verification_type);

  const context = await input.browser.newContext({
    baseURL: input.baseURL,
    viewport: VIEWPORT,
  });
  await context.addInitScript(NAME_HELPER);
  const page = await context.newPage();
  await page.goto(link.toString());
  if (!page.url().includes("/maps/")) {
    throw new Error(`Sign-in landed on ${page.url()}, not a map page.`);
  }
  await page.close();

  return {
    userId: data.user.id,
    email: input.email,
    context,
    cookies: await context.cookies(),
  };
}

export function cookieHeader(cookies: Cookie[]): string {
  const pairs: string[] = [];
  for (const cookie of cookies) {
    pairs.push(`${cookie.name}=${cookie.value}`);
  }
  return pairs.join("; ");
}

export type PageLoad = {
  ttfb: number;
  firstPaint: number;
  largestPaint: number;
  interactive: number;
  jsWireBytes: number;
  jsBytes: number;
  scripts: number;
  serverRequests: string[];
};

export async function loadPageCold(input: {
  browser: Browser;
  baseURL: string;
  cookies: Cookie[];
  path: string;
  marker: string;
}): Promise<PageLoad> {
  const context = await input.browser.newContext({
    baseURL: input.baseURL,
    viewport: VIEWPORT,
    storageState: { cookies: input.cookies, origins: [] },
  });
  await context.addInitScript(NAME_HELPER);
  const page = await context.newPage();

  const serverRequests: string[] = [];
  page.on("request", (request) => {
    const url = new URL(request.url());
    if (!url.pathname.startsWith("/_next/static/")) {
      const kind = url.searchParams.has("_rsc") ? " (prefetch)" : "";
      serverRequests.push(`${request.method()} ${url.pathname}${kind}`);
    }
  });

  await page.addInitScript((markerTestId) => {
    function check() {
      const element = document.querySelector(`[data-testid="${markerTestId}"]`);
      if (element !== null) {
        for (const key of Object.keys(element)) {
          if (key.startsWith("__reactProps")) {
            window.perfHydratedAt = performance.now();
            return;
          }
        }
      }
      setTimeout(check, 4);
    }
    check();
  }, input.marker);

  const response = await page.goto(input.path, { waitUntil: "load" });
  if (response === null || response.status() !== 200) {
    throw new Error(`${input.path} did not answer 200.`);
  }
  await page.waitForFunction(() => window.perfHydratedAt !== undefined);
  await page.waitForLoadState("networkidle");

  const metrics = await page.evaluate(
    () =>
      new Promise<Omit<PageLoad, "serverRequests">>((resolve) => {
        let largestPaint = 0;
        const observer = new PerformanceObserver((list) => {
          for (const entry of list.getEntries()) {
            largestPaint = entry.startTime;
          }
        });
        observer.observe({ type: "largest-contentful-paint", buffered: true });

        setTimeout(() => {
          observer.disconnect();

          let ttfb = 0;
          for (const entry of performance.getEntriesByType("navigation")) {
            if (entry instanceof PerformanceNavigationTiming) {
              ttfb = entry.responseStart;
            }
          }

          let firstPaint = 0;
          for (const entry of performance.getEntriesByName(
            "first-contentful-paint",
          )) {
            firstPaint = entry.startTime;
          }

          let jsWireBytes = 0;
          let jsBytes = 0;
          let scripts = 0;
          for (const entry of performance.getEntriesByType("resource")) {
            if (
              entry instanceof PerformanceResourceTiming &&
              new URL(entry.name).pathname.endsWith(".js")
            ) {
              jsWireBytes += entry.transferSize;
              jsBytes += entry.decodedBodySize;
              scripts += 1;
            }
          }

          resolve({
            ttfb,
            firstPaint,
            largestPaint,
            interactive: window.perfHydratedAt ?? 0,
            jsWireBytes,
            jsBytes,
            scripts,
          });
        }, 100);
      }),
  );

  await context.close();
  return { ...metrics, serverRequests };
}

export type TimedSearch = {
  inPageMs: number;
  paintedMs: number;
  names: string[];
  litPeople: number;
};

export async function timeSearch(
  page: Page,
  query: string,
): Promise<TimedSearch> {
  const input = page.getByTestId("search-input");
  await input.fill(query);

  const timing = page.evaluate(
    () =>
      new Promise<{ inPageMs: number; paintedMs: number }>((resolve) => {
        const workbench = document.querySelector(
          '[data-testid="map-workbench"]',
        );
        const searchBefore = workbench?.getAttribute("data-search-id");
        let pressedAt = 0;
        document.addEventListener(
          "keydown",
          (event) => {
            if (event.key === "Enter") {
              pressedAt = performance.now();
            }
          },
          { capture: true, once: true },
        );

        function resultIsShown(): boolean {
          if (workbench?.getAttribute("data-search-id") === searchBefore) {
            return false;
          }
          const litPerson = document.querySelector(
            '[data-testid="map-node-person"][data-lit="true"]',
          );
          const ask = document.querySelector('[data-testid="ask-body"]');
          return litPerson !== null && ask !== null;
        }

        const observer = new MutationObserver(() => {
          if (!resultIsShown()) {
            return;
          }
          observer.disconnect();
          const inPageMs = performance.now() - pressedAt;
          // The first frame callback runs before the paint that shows the
          // result. The second one runs after it.
          requestAnimationFrame(() => {
            requestAnimationFrame(() => {
              resolve({ inPageMs, paintedMs: performance.now() - pressedAt });
            });
          });
        });
        observer.observe(document.body, {
          subtree: true,
          childList: true,
          attributes: true,
        });
      }),
  );

  const [{ inPageMs, paintedMs }] = await Promise.all([
    timing,
    input.press("Enter"),
  ]);

  return {
    inPageMs,
    paintedMs,
    names: await page.getByTestId("path-person").allTextContents(),
    litPeople: await page
      .locator('[data-testid="map-node-person"][data-lit="true"]')
      .count(),
  };
}

export async function timeClick(
  page: Page,
  link: Locator,
  appears: string,
): Promise<number> {
  const timing = page.evaluate(
    (appearsTestId) =>
      new Promise<number>((resolve) => {
        let clickedAt = 0;
        document.addEventListener(
          "click",
          () => {
            clickedAt = performance.now();
          },
          { capture: true, once: true },
        );

        const observer = new MutationObserver(() => {
          const shown = document.querySelector(
            `[data-testid="${appearsTestId}"]`,
          );
          if (shown === null || clickedAt === 0) {
            return;
          }
          observer.disconnect();
          resolve(performance.now() - clickedAt);
        });
        observer.observe(document.body, { subtree: true, childList: true });
      }),
    appears,
  );

  const [ms] = await Promise.all([timing, link.click()]);
  return ms;
}
