import { expect, test } from "@playwright/test";
import { signInAsCached } from "../fixtures/visual-login-cached";
import { hasTestUser } from "../fixtures/visual-login";

// #1202 (PR #1208): the two new states. The toast with the focus on its action
// after Alt+Z, and the «?» window with the row «Alt+Z».

test.use({
  locale: "it-IT",
  timezoneId: "Europe/Rome",
  reducedMotion: "reduce",
});

const FIXED_NOW = new Date("2026-10-20T15:00:00+02:00");

for (const [theme, colorScheme] of [
  ["chiaro", "light"],
  ["scuro", "dark"],
] as const) {
  test(`#1202: toast raggiunto con Alt+Z, ${theme}`, async ({ page }) => {
    await page.clock.setFixedTime(FIXED_NOW);
    await page.emulateMedia({ colorScheme });
    await page.goto("/design-system");
    await page.evaluate(() => document.fonts.ready);
    await expect(page.locator("h1")).toHaveText("Design system");
    await page.getByTestId("toast-mostra-tastiera").focus();
    await page.keyboard.press("Enter");
    await expect(page.getByTestId("toast")).toBeVisible();
    await page.keyboard.press("Alt+KeyZ");
    await expect(
      page
        .getByTestId("toast")
        .getByRole("button", { name: "Annulla", exact: true }),
    ).toBeFocused();
    await page.mouse.move(0, 0);
    await expect(page.getByTestId("toast")).toHaveScreenshot(
      `toast-tastiera-${theme}.png`,
    );
  });

  test(`#1202: finestra «?» con la riga Alt+Z, ${theme}`, async ({
    page,
    baseURL,
  }, testInfo) => {
    test.skip(
      testInfo.project.name !== "desktop",
      "La finestra «?» esiste solo nella forma da computer",
    );
    test.skip(!hasTestUser("A"), "Manca l'utente di test A");
    test.skip(
      !(await signInAsCached(page.context(), baseURL as string, "A")),
      "Accesso non riuscito",
    );
    await page.clock.setFixedTime(FIXED_NOW);
    await page.emulateMedia({ colorScheme });
    await page.goto("/oggi");
    await page.evaluate(() => document.fonts.ready);
    await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
    const dialog = page.getByRole("dialog", {
      name: "Scorciatoie da tastiera",
    });
    await expect(async () => {
      await page.keyboard.press("?");
      await expect(dialog).toBeVisible({ timeout: 1000 });
    }).toPass();
    await expect(dialog.getByText("Vai al messaggio in basso")).toBeVisible();
    await page.mouse.move(0, 0);
    await expect(dialog).toHaveScreenshot(`scorciatoie-${theme}.png`);
  });
}
