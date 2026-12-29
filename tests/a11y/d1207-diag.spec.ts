import AxeBuilder from "@axe-core/playwright";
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

for (let run = 0; run < 60; run++) {
  test(`diag ${run}`, async ({ page }, testInfo) => {
    test.skip(testInfo.project.name !== "desktop");
    await page.clock.setFixedTime(FIXED_NOW);
    await withUser(page, async (ctx) => {
      await linkBoth(page, ctx);
      const lines: string[] = [];
      const start = performance.now();
      const log = (line: string) =>
        lines.push(
          `D1207 ${run} +${Math.round(performance.now() - start)} ${line}`,
        );
      const short = (url: string) =>
        url.replace(/^https?:\/\/[^/]+/, "").slice(0, 90);
      page.on("request", (r) => {
        if (/_next\/static/.test(r.url())) return;
        log(
          `> ${r.method()} nav=${r.isNavigationRequest()} rsc=${r.headers()["rsc"] ?? "-"} prefetch=${r.headers()["next-router-prefetch"] ?? "-"} ${short(r.url())}`,
        );
      });
      page.on("requestfailed", (r) =>
        log(`FAILED ${r.failure()?.errorText} ${short(r.url())}`),
      );
      page.on("console", (m) =>
        log(`console ${m.type()} ${m.text().slice(0, 600)}`),
      );
      page.on("pageerror", (e) => log(`pageerror ${e.message.slice(0, 600)}`));
      page.on("load", () => log("LOAD"));
      try {
        await openAccount(page, "Google");
        const tennis = page.getByRole("switch", { name: "Porta Tennis" });
        await tennis.click();
        log("clicked");
        await expect(tennis).toHaveAttribute("aria-checked", "true");
        const choice = page.locator(".riga-lista__scegli", {
          hasText: "Tennis",
        });
        await choice.focus();
        await page.keyboard.press("Enter");
        await expect(choice).toHaveAttribute("aria-pressed", "true");
        await expect(choice).toHaveAccessibleDescription(
          "Sotto scegli come lo vedono gli altri.",
        );
        await expect(
          page.getByRole("group", { name: "Come si vede «Tennis»" }),
        ).toBeVisible();
        log("axe start");
        await new AxeBuilder({ page }).analyze();
        log("axe end");
      } catch (error) {
        log(`ERROR ${String(error).slice(0, 200)}`);
        await page.waitForLoadState("networkidle").catch(() => undefined);
        console.log(lines.join("\n"));
        throw error;
      }
    });
  });
}
