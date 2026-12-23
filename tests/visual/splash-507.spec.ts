import { expect, test, type Page } from "@playwright/test";
import { APP_VERSION } from "../../src/lib/app-version";
import {
  installApp,
  openWithStoppedClock,
  splash,
  type LocalState,
} from "../fixtures/splash";

// F6 (#507): frames of the splash of the installed app, on /accesso, against
// `splash-p9/`, `splash-scuro-p12-16/` and `tablet/verticale/05`. The page
// clock is pinned and stopped, and the CSS animations are paused at a chosen
// instant, so nothing depends on the real time. From 900 × 600 up there is no
// splash (D8): covered by the e2e tests, no picture here.

test.use({ locale: "it-IT", timezoneId: "Europe/Rome" });

const NOW = new Date("2026-11-18T15:52:00+01:00");
const TODAY = "2026-11-18";

const BREVE: LocalState = { lastLongDay: TODAY, lastVersion: APP_VERSION };
const LUNGA: LocalState = {
  lastLongDay: "2026-11-17",
  lastVersion: APP_VERSION,
};
const AGGIORNATA: LocalState = { lastLongDay: TODAY, lastVersion: "0.0.0" };

const PHONE = { width: 390, height: 844 };
const TABLET = { width: 768, height: 1024 };

type Frame = {
  name: string;
  state: LocalState;
  /** Instant of the animations, ms from the start */
  at: number;
  size?: { width: number; height: number };
  reduced?: boolean;
};

const FRAMES: readonly Frame[] = [
  { name: "breve-telefono", state: BREVE, at: 750 },
  { name: "lunga-telefono", state: LUNGA, at: 1800 },
  { name: "versione-telefono", state: AGGIORNATA, at: 1800 },
  { name: "respiro-telefono", state: LUNGA, at: 2450 },
  { name: "ridotto-telefono", state: AGGIORNATA, at: 0, reduced: true },
  { name: "breve-tablet", state: BREVE, at: 750, size: TABLET },
  { name: "lunga-tablet", state: LUNGA, at: 1800, size: TABLET },
];

async function freeze(page: Page, at: number) {
  await page.evaluate(() => document.fonts.ready);
  await splash(page).evaluate((root, time) => {
    for (const animation of root.getAnimations({ subtree: true })) {
      animation.pause();
      animation.currentTime = time;
    }
  }, at);
}

for (const scheme of ["light", "dark"] as const) {
  test.describe(`tema ${scheme}`, () => {
    test.use({ colorScheme: scheme });
    test.beforeEach(({}, info) => {
      test.skip(
        info.project.name !== "mobile",
        "lo splash è di telefono e tablet: ogni caso sceglie la finestra",
      );
    });

    for (const frame of FRAMES) {
      test(frame.name, async ({ page }) => {
        await page.emulateMedia({
          colorScheme: scheme,
          reducedMotion: frame.reduced ? "reduce" : "no-preference",
        });
        await page.setViewportSize(frame.size ?? PHONE);
        await installApp(page, frame.state);
        await openWithStoppedClock(page, "/accesso", NOW);
        await freeze(page, frame.at);
        // `allow`: «disabled» would jump to the end, where the splash is gone
        await expect(page).toHaveScreenshot(
          `splash-${frame.name}-${scheme}.png`,
          { animations: "allow" },
        );
      });
    }
  });
}
