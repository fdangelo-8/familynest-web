import { expect, test } from "@playwright/test";
import {
  FIXED_NOW,
  linkBoth,
  openAccount,
  withUser,
} from "../fixtures/calendari-collegati-visuale";

// TEMPORARY diagnostic for #1207: removed before the pull request is opened.
test.use({
  locale: "it-IT",
  timezoneId: "Europe/Rome",
  reducedMotion: "reduce",
});
test.describe.configure({ timeout: 120_000 });

for (let run = 0; run < 10; run++) {
  test(`diag ${run}`, async ({ page }, testInfo) => {
    test.skip(testInfo.project.name !== "desktop");
    await page.clock.setFixedTime(FIXED_NOW);
    await withUser(page, async (ctx) => {
      await linkBoth(page, ctx);
      await openAccount(page, "Google");
      const start = performance.now();
      const log = (line: string) =>
        console.log(
          `D1207 ${run} +${Math.round(performance.now() - start)} ${line}`,
        );
      const short = (url: string) =>
        url.replace(/^https?:\/\/[^/]+/, "").slice(0, 90);
      page.on("request", (r) => {
        if (/_next\/static/.test(r.url())) return;
        log(
          `> ${r.method()} ${r.resourceType()} nav=${r.isNavigationRequest()} rsc=${r.headers()["rsc"] ?? "-"} prefetch=${r.headers()["next-router-prefetch"] ?? "-"} ${short(r.url())}`,
        );
      });
      page.on("response", (r) => {
        if (/_next\/static/.test(r.url())) return;
        log(
          `< ${r.status()} ${r.headers()["content-type"] ?? "-"} ${short(r.url())}`,
        );
      });
      page.on("requestfailed", (r) =>
        log(`FAILED ${r.failure()?.errorText} ${short(r.url())}`),
      );
      page.on("console", (m) =>
        log(`console ${m.type()} ${m.text().slice(0, 300)}`),
      );
      page.on("load", () => log("LOAD"));
      await page.evaluate(() => {
        (window as unknown as { mark: boolean }).mark = true;
      });
      const tennis = page.getByRole("switch", { name: "Porta Tennis" });
      await tennis.click();
      log("clicked");
      await expect(tennis).toHaveAttribute("aria-checked", "true");
      await page.waitForLoadState("networkidle");
      log(
        `idle mark=${await page.evaluate(() => (window as unknown as { mark?: boolean }).mark ?? false)}`,
      );
    });
  });
}
