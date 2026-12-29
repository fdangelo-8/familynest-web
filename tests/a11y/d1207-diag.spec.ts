import { expect, test, type Route } from "@playwright/test";
import {
  FIXED_NOW,
  linkBoth,
  openAccount,
  withUser,
} from "../fixtures/calendari-collegati-visuale";

// TEMPORARY diagnostic for #1207: removed before the pull request is opened.
// Forces the order of the answers of the refreshes of the account page.
test.use({
  locale: "it-IT",
  timezoneId: "Europe/Rome",
  reducedMotion: "reduce",
});
test.describe.configure({ timeout: 120_000 });

const PLANS: Record<string, (n: number) => number> = {
  // Milliseconds the answer of the n-th refresh is held.
  none: () => 0,
  firstSlow: (n) => (n === 1 ? 1500 : 0),
  firstLate: (n) => (n === 1 ? 400 : 0),
  secondSlow: (n) => (n === 2 ? 1500 : 0),
  bothSlow: (n) => (n === 1 ? 800 : n === 2 ? 1200 : 0),
};

for (const [name, delay] of Object.entries(PLANS)) {
  for (let run = 0; run < 3; run++) {
    test(`diag ${name} ${run}`, async ({ page }, testInfo) => {
      test.skip(testInfo.project.name !== "desktop");
      await page.clock.setFixedTime(FIXED_NOW);
      await withUser(page, async (ctx) => {
        await linkBoth(page, ctx);
        await openAccount(page, "Google");
        const log: string[] = [];
        const start = performance.now();
        const add = (line: string) =>
          log.push(`${Math.round(performance.now() - start)} ${line}`);
        let count = 0;
        await page.route(
          /\/calendari-collegati\/account\/[^/]+\?_rsc=/,
          async (route: Route) => {
            if (route.request().headers()["next-router-prefetch"]) {
              return route.continue();
            }
            const n = ++count;
            add(`refresh ${n} asked`);
            const response = await route.fetch();
            add(`refresh ${n} read ${response.status()}`);
            await new Promise((done) => setTimeout(done, delay(n)));
            await route.fulfill({ response });
            add(`refresh ${n} answered`);
          },
        );
        let hard = 0;
        page.on("request", (r) => {
          if (r.isNavigationRequest()) hard++;
        });
        await page.getByRole("switch", { name: "Porta Tennis" }).click();
        await expect.poll(() => count).toBeGreaterThan(0);
        await page.waitForLoadState("networkidle");
        await expect
          .poll(() => page.evaluate(() => document.readyState))
          .toBe("complete");
        console.log(
          `D1207 ${name} ${run} refreshes=${count} hard=${hard} :: ${log.join(" | ")}`,
        );
        await page.unrouteAll({ behavior: "ignoreErrors" });
      });
    });
  }
}
