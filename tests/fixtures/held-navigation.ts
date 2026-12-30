import {
  expect,
  type Locator,
  type Page,
  type Request,
} from "@playwright/test";
import { waitHydrated } from "./esplora";

/** No new part of the page asked or answered for this long: nothing else is coming. */
const QUIET_MS = 500;

// Tests of the loading shell of a page (`loading.tsx`): the real navigation to
// the page is held, so the shell stays on screen.
//
// The shell is shown only if the router already has it: it comes with the
// prefetch of the link. A click before that prefetch has finished (or before
// React owns the link, when the click is a native navigation that never goes
// through `?_rsc=`) finds nothing to show and the page just waits: the test
// then looked for «Caricamento in corso» for 5 seconds and failed, and passed
// when run again with the prefetch done (issues #253, #353).
//
// The first answer is not the whole prefetch: it is the tree of the route, and
// the segments that carry the shell may be asked for later, because Next keeps
// few prefetches in flight and queues the others. A click in between showed the
// shell of the group of routes instead of the one of the page (#1239).

export type HeldNavigation = {
  /** Lets the held navigation go on. */
  release: () => void;
  /**
   * Clicks `link` when it is safe: the prefetch of the page has been
   * answered, the link belongs to React and no part of that page is still on
   * its way.
   */
  clickWhenReady: (link: Locator) => Promise<void>;
};

/**
 * Holds the navigation (not the prefetch) to the page whose RSC request
 * matches `address`. Call it BEFORE `page.goto`, so no prefetch is missed.
 * Release it with `release()` (the test must do it, or the page never opens).
 */
export async function holdNavigation(
  page: Page,
  address: RegExp,
): Promise<HeldNavigation> {
  let release: () => void = () => {};
  const gate = new Promise<void>((resolve) => (release = resolve));
  // What has been prefetched, one entry for each page and part of it (tree,
  // segment). Next may ask for the same part again and again while the server
  // completes it, so a repeated request changes nothing here.
  const parts = new Map<
    string,
    { path: string; done: boolean; changed: number }
  >();
  const keyOf = (request: Request) => {
    const headers = request.headers();
    const prefetch = headers["next-router-prefetch"];
    if (!prefetch) return null;
    const { pathname } = new URL(request.url());
    return {
      path: pathname,
      key: `${pathname} ${prefetch} ${headers["next-router-segment-prefetch"]}`,
    };
  };
  page.on("request", (request) => {
    const part = keyOf(request);
    if (!part || parts.has(part.key)) return;
    parts.set(part.key, { path: part.path, done: false, changed: Date.now() });
  });
  const answered = (request: Request) => {
    const part = keyOf(request);
    const known = part && parts.get(part.key);
    if (!known || known.done) return;
    known.done = true;
    known.changed = Date.now();
  };
  page.on("requestfinished", answered);
  page.on("requestfailed", answered);
  const prefetchesSettled = (path: string) =>
    expect
      .poll(
        () => {
          const asked = [...parts.values()].filter(
            (part) => part.path === path,
          );
          return (
            asked.length > 0 &&
            asked.every(
              (part) => part.done && Date.now() - part.changed >= QUIET_MS,
            )
          );
        },
        {
          message: `the prefetches of ${path} have not settled`,
          timeout: 15_000,
        },
      )
      .toBe(true);
  const prefetched = page.waitForResponse(
    (response) =>
      address.test(response.url()) &&
      !!response.request().headers()["next-router-prefetch"],
  );
  // The wait may be abandoned if the test fails earlier: not an error.
  prefetched.catch(() => {});
  await page.route(address, async (route) => {
    if (route.request().headers()["next-router-prefetch"]) {
      await route.continue();
      return;
    }
    await gate;
    await route.continue();
  });
  return {
    release,
    clickWhenReady: async (link) => {
      await (await prefetched).finished();
      await waitHydrated(link);
      // The pointer on the link puts its page first in the queue of Next and
      // asks for what is still missing.
      await link.hover();
      const href = await link.getAttribute("href");
      await prefetchesSettled(new URL(href!, page.url()).pathname);
      await link.click();
    },
  };
}
