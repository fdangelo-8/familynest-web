import { expect, type Page } from "@playwright/test";
import { APP_VERSION } from "../../src/lib/app-version";
import { splashDayKey } from "../../src/lib/datetime";

// Helpers of the tests of the splash (F6 #507, specification 507 §9).

export const STATE_KEY = "fn-splash-v1";

export type LocalState = {
  lastHiddenAt?: string;
  lastLongDay?: string;
  lastVersion?: string;
};

/**
 * The page runs as the installed app: the `display-mode` query is replaced
 * before the page loads, for every page of the context. `state` is written
 * once, before the first load; `hiddenAgoMs` is relative to the clock of the
 * page (pin it first with `page.clock.setFixedTime`).
 *
 * The entrance of the sign-in page counts as already seen: on a phone that has
 * not seen it there is no splash on `/accesso` (#553, D-A20-1). Tests of that
 * case pass `entranceSeen: false`.
 */
export async function installApp(
  page: Page,
  state?: LocalState & { hiddenAgoMs?: number },
  { entranceSeen = true }: { entranceSeen?: boolean } = {},
) {
  await page.context().addInitScript(
    ({ state: saved, key, seen }) => {
      // A test may have shut the storage: the rest of the script must still run.
      try {
        if (seen) localStorage.setItem("fn-accesso-entrata", "1");
      } catch {}
      const original = window.matchMedia.bind(window);
      window.matchMedia = (query: string) => {
        if (query.includes("display-mode")) {
          return {
            matches: query.includes("standalone"),
            media: query,
            onchange: null,
            addEventListener: () => {},
            removeEventListener: () => {},
            addListener: () => {},
            removeListener: () => {},
            dispatchEvent: () => false,
          } as MediaQueryList;
        }
        return original(query);
      };
      // The state is written once, before the first load of the context
      if (saved && localStorage.getItem(key) === null) {
        const { hiddenAgoMs, ...rest } = saved;
        const value: Record<string, string> = { ...rest };
        if (hiddenAgoMs !== undefined) {
          value.lastHiddenAt = new Date(Date.now() - hiddenAgoMs).toISOString();
        }
        localStorage.setItem(key, JSON.stringify(value));
      }
    },
    { state, key: STATE_KEY, seen: entranceSeen },
  );
}

export const splash = (page: Page) => page.getByTestId("splash");

/** The pinned «now» of the tests: 18/11/2026, 15:00 in Rome (CET, UTC+1) */
export const SPLASH_NOW = new Date("2026-11-18T14:00:00Z");

/** The state of someone who already saw the long splash on `SPLASH_NOW` */
export const todayState = (): LocalState => ({
  lastLongDay: splashDayKey(SPLASH_NOW),
  lastVersion: APP_VERSION,
});

/**
 * Records whether the splash was EVER switched on (`data-splash` on <html>),
 * even for an instant: «non compare mai» cannot be checked after the fact.
 */
export async function watchSplash(page: Page) {
  await page.context().addInitScript(() => {
    new MutationObserver(() => {
      if (document.documentElement?.hasAttribute("data-splash")) {
        (window as unknown as { splashShown?: boolean }).splashShown = true;
      }
    }).observe(document, {
      attributes: true,
      subtree: true,
      attributeFilter: ["data-splash"],
    });
  });
}

export const splashShown = (page: Page) =>
  page.evaluate(() =>
    Boolean((window as unknown as { splashShown?: boolean }).splashShown),
  );

/**
 * Opens `path` with the page clock stopped BEFORE the app starts: the files of
 * the app are held back until the clock is paused, so the splash timer is set
 * at the paused instant and `page.clock.runFor` moves it exactly. The inline
 * script of the first frame has already decided (it reads `Date.now()`, which
 * is the fake clock). Returns when the app has started (`data-splash` is on
 * the splash itself).
 */
export async function openWithStoppedClock(
  page: Page,
  path: string,
  time: Date,
) {
  let release: () => void = () => {};
  const gate = new Promise<void>((resolve) => {
    release = resolve;
  });
  await page.route("**/_next/static/**/*.js", async (route) => {
    await gate;
    await route.continue().catch(() => undefined);
  });
  await page.clock.install({ time });
  await page.goto(path, { waitUntil: "commit" });
  await page.clock.pauseAt(new Date(time.getTime() + 1000));
  release();
  await expect(page.locator('[data-testid="splash"][data-splash]')).toHaveCount(
    1,
    { timeout: 20_000 },
  );
}
