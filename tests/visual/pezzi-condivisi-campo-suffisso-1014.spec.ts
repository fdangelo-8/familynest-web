import { expect, test, type Page } from "@playwright/test";
import { waitForAnimationsToEnd } from "../fixtures/animations";
import { waitHydrated } from "../fixtures/esplora";
import {
  FIXED_NOW,
  openWishlist,
  pinIdeaDates,
  pinLinkExpiry,
  LINK_EXPIRES_AT,
  shoot,
  wishNest,
} from "../fixtures/lista-desideri-visuale";
import {
  throwawayConfigured,
  throwawaySkipReason,
} from "../fixtures/throwaway-user";

// #1014: references of `TextField` with a unit at the end of the box (gallery,
// `?campo-suffisso=1`): empty, filled and with an error, light and dark, at 390
// and 1280 px. Only the block of the example, not the whole gallery. Then the
// sheet «Nuova idea» in the dark theme, with a price written.

test.use({
  locale: "it-IT",
  timezoneId: "Europe/Rome",
  reducedMotion: "reduce",
});

async function openExample(page: Page) {
  await page.clock.setFixedTime(new Date("2026-11-18T10:00:00Z"));
  await page.goto("/design-system?campo-suffisso=1");
  const example = page.getByTestId("ds-campo-suffisso");
  await waitHydrated(example);
  await expect(example.locator(".campo__suffisso")).toHaveCount(3);
  await page.evaluate(() => document.fonts.ready);
  await waitForAnimationsToEnd(page);
  await page.mouse.move(0, 0);
  return example;
}

for (const scheme of ["light", "dark"] as const) {
  test(`#1014: campo con unità (${scheme})`, async ({ page }) => {
    await page.emulateMedia({ colorScheme: scheme });
    const example = await openExample(page);
    await expect(example).toHaveScreenshot(
      scheme === "light" ? "campo-suffisso.png" : "campo-suffisso-scuro.png",
    );
  });
}

test("#1014: foglio «Nuova idea», tema scuro", async ({ page }) => {
  test.skip(!throwawayConfigured(), throwawaySkipReason);
  await page.emulateMedia({ colorScheme: "dark" });
  await page.clock.setFixedTime(FIXED_NOW);
  const nest = await wishNest(page, { login: true, share: "attivo" });
  try {
    await pinLinkExpiry(page, LINK_EXPIRES_AT);
    await pinIdeaDates(page);
    await openWishlist(page, nest.childId);
    await page.getByRole("button", { name: /^Aggiungi un'idea per / }).click();
    const dialog = page.getByRole("dialog", { name: "Nuova idea per Sofia" });
    await expect(dialog).toBeVisible();
    await dialog.getByLabel("Costa circa", { exact: true }).fill("45");
    await waitForAnimationsToEnd(page);
    await shoot(page, "foglio-aggiungi-scuro.png", false);
  } finally {
    await nest.user.remove();
  }
});
