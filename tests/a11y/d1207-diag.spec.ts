import { expect, test } from "@playwright/test";
import {
  FIXED_NOW,
  linkBoth,
  openAccount,
  withUser,
} from "../fixtures/calendari-collegati-visuale";

// TEMPORARY diagnostic for #1207: removed before the pull request is opened.
// Repeats the flow until a full page load happens, then prints the answers.
test.use({
  locale: "it-IT",
  timezoneId: "Europe/Rome",
  reducedMotion: "reduce",
});
test.describe.configure({ timeout: 120_000 });

for (let run = 0; run < 200; run++) {
  test(`diag ${run}`, async ({ page }, testInfo) => {
    test.skip(testInfo.project.name !== "desktop");
    await page.clock.setFixedTime(FIXED_NOW);
    await withUser(page, async (ctx) => {
      await linkBoth(page, ctx);
      await openAccount(page, "Google");
      const log: string[] = [];
      const bodies: Promise<void>[] = [];
      const start = performance.now();
      const add = (line: string) =>
        log.push(
          `D1207 ${run} +${Math.round(performance.now() - start)} ${line}`,
        );
      let n = 0;
      const ids = new Map<object, number>();
      let hard = 0;
      const watched = (url: string) =>
        /calendari-collegati\/(account|sincronizza)/.test(url);
      page.on("request", (r) => {
        if (r.isNavigationRequest()) {
          hard++;
          add("HARD NAVIGATION");
        }
        if (!watched(r.url()) || r.headers()["next-router-prefetch"]) return;
        ids.set(r, ++n);
        add(
          `> ${n} ${r.method()} tree=${decodeURIComponent(r.headers()["next-router-state-tree"] ?? "-")}`,
        );
      });
      page.on("response", (r) => {
        const id = ids.get(r.request());
        if (!id) return;
        add(`< ${id} ${r.status()} ${JSON.stringify(r.headers())}`);
        bodies.push(
          r
            .text()
            .then((body) => {
              add(`body ${id} ${body.length} ${body}`);
            })
            .catch((e) => {
              add(`body ${id} unreadable ${String(e)}`);
            }),
        );
      });
      page.on("requestfailed", (r) => {
        const id = ids.get(r);
        if (id) add(`FAILED ${id} ${r.failure()?.errorText}`);
      });
      page.on("console", (m) => add(`console ${m.type()} ${m.text()}`));
      await page.getByRole("switch", { name: "Porta Tennis" }).click();
      await page.waitForLoadState("networkidle");
      // No fixed wait: the last refresh has drawn when the page is at rest.
      await expect(page.locator('[aria-busy="true"]')).toHaveCount(0);
      await page.evaluate(
        () =>
          new Promise<void>((done) => {
            let quiet = 0;
            const step = () =>
              ++quiet >= 40 ? done() : requestAnimationFrame(step);
            requestAnimationFrame(step);
          }),
      );
      await page.waitForLoadState("networkidle");
      if (hard > 0 || n !== 2) {
        await Promise.race([
          Promise.all(bodies),
          new Promise((done) => setTimeout(done, 3000)),
        ]);
        console.log(log.join("\n"));
        throw new Error(`D1207 found hard=${hard} requests=${n}`);
      }
    });
  });
}
