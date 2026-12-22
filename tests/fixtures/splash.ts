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
 * once, before the first load; `hiddenAgoMs` is relative to the real clock.
 */
export async function installApp(
  page: Page,
  state?: LocalState & { hiddenAgoMs?: number },
) {
  await page.context().addInitScript(
    ({ state: saved, key }) => {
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
    { state, key: STATE_KEY },
  );
}

export const splash = (page: Page) => page.getByTestId("splash");

export const todayState = (): LocalState => ({
  lastLongDay: splashDayKey(new Date()),
  lastVersion: APP_VERSION,
});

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
