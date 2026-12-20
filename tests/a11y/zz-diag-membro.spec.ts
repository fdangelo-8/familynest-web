import { expect, test } from "@playwright/test";
import { waitForAnimationsToEnd } from "../fixtures/animations";
import { hasTestUser } from "../fixtures/visual-login";
import { signInAsCached } from "../fixtures/visual-login-cached";

// TEMPORARY diagnostic (issue #886): same steps as openPage of
// schermi-casa-profili, logging every document navigation.
const LAURA = "a1000000-0000-4000-8000-000000000002";
const NOW = new Date("2026-10-20T15:52:00+02:00");

test.use({
  locale: "it-IT",
  timezoneId: "Europe/Rome",
  reducedMotion: "reduce",
});

for (let i = 0; i < 40; i++) {
  test(`diag ${i}`, async ({ page, context, baseURL }, testInfo) => {
    test.skip(testInfo.project.name !== "desktop", "desktop only");
    test.skip(!hasTestUser("A"), "TEST_USER_A_* non impostati");
    await page.clock.setFixedTime(NOW);
    await signInAsCached(context, baseURL!, "A");
    const log: string[] = [];
    const t0 = Date.now();
    page.on("framenavigated", (f) => {
      if (f === page.mainFrame())
        log.push(`${Date.now() - t0}ms navigated ${f.url()}`);
    });
    page.on("response", (r) => {
      if (r.request().isNavigationRequest())
        log.push(`${Date.now() - t0}ms response ${r.status()} ${r.url()}`);
    });
    page.on("pageerror", (e) =>
      log.push(`${Date.now() - t0}ms pageerror ${e.message.slice(0, 200)}`),
    );
    await page.setViewportSize({ width: 360, height: 780 });
    await page.goto(`/membri/${LAURA}`);
    log.push(`${Date.now() - t0}ms goto done`);
    await expect(page.locator("main").first()).toBeVisible({ timeout: 30_000 });
    log.push(`${Date.now() - t0}ms main visible`);
    await expect
      .poll(() => page.locator('main [aria-busy="true"]').count(), {
        timeout: 15_000,
      })
      .toBe(0)
      .catch(() => undefined);
    log.push(`${Date.now() - t0}ms busy gone`);
    let failure = "";
    try {
      await page.evaluate(() => document.fonts.ready);
      await waitForAnimationsToEnd(page);
    } catch (e) {
      failure = String(e).slice(0, 200);
    }
    console.log(
      `DIAG ${i} ${failure ? "FAIL " + failure : "ok"}\n${log.join("\n")}`,
    );
    expect(failure).toBe("");
  });
}
