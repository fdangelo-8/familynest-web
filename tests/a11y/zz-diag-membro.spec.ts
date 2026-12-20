import { expect, test } from "@playwright/test";
import { hasTestUser } from "../fixtures/visual-login";
import { signInAsCached } from "../fixtures/visual-login-cached";

// TEMPORARY diagnostic (issue #886): logs every document navigation of
// /membri/<id> to find the one that destroys the execution context.
const LAURA = "a1000000-0000-4000-8000-000000000002";

for (let i = 0; i < 30; i++) {
  test(`diag ${i}`, async ({ page, context, baseURL }, testInfo) => {
    test.skip(testInfo.project.name !== "desktop", "desktop only");
    test.skip(!hasTestUser("A"), "TEST_USER_A_* non impostati");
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
    page.on("console", (m) => {
      if (m.type() === "error")
        log.push(`${Date.now() - t0}ms console ${m.text().slice(0, 200)}`);
    });
    page.on("pageerror", (e) =>
      log.push(`${Date.now() - t0}ms pageerror ${e.message.slice(0, 200)}`),
    );
    await page.goto(`/membri/${LAURA}`);
    await expect(page.locator("main").first()).toBeVisible();
    let failure = "";
    try {
      await page.evaluate(() => document.fonts.ready);
      await page.waitForTimeout(1500);
    } catch (e) {
      failure = String(e).slice(0, 200);
    }
    console.log(`DIAG ${i} ${failure ? "FAIL " + failure : "ok"}\n${log.join("\n")}`);
    expect(failure).toBe("");
  });
}
