import AxeBuilder from "@axe-core/playwright";
import { expect, test, type Page } from "@playwright/test";
import { pointsOutsideTouchArea } from "../fixtures/area-tocco";
import { installApp } from "../fixtures/device-data";
import { skipEntrance } from "../fixtures/entrata-accesso";
import { splash } from "../fixtures/splash";

// Accessibility of /accesso in the installed app, where the box «Questo telefono
// non è solo mio» is back (decision of 29/12, #1192). The box belongs to the
// phone: from 900 px up it is hidden, as in the browser tab.

test.use({
  locale: "it-IT",
  timezoneId: "Europe/Rome",
  reducedMotion: "reduce",
});

async function openInstalled(page: Page) {
  await installApp(page);
  // This installApp does not mark the entrance as seen
  await skipEntrance(page);
  await page.goto("/accesso");
  await expect(page.locator("html[data-entrata]")).toHaveCount(0);
  await expect(page.locator("h1:visible")).toHaveCount(1);
  await expect(splash(page)).toBeHidden({ timeout: 10_000 });
  // The form is read-only until the scripts take over
  await expect(page.getByLabel("La tua mail")).toBeEditable();
}

async function expectNoSerious(page: Page, label: string) {
  const { violations } = await new AxeBuilder({ page }).analyze();
  expect(
    violations
      .filter((v) => ["serious", "critical"].includes(v.impact ?? ""))
      .map((v) => `${v.id}: ${v.nodes.map((n) => n.target).join(", ")}`),
    `axe: ${label}`,
  ).toEqual([]);
}

for (const scheme of ["light", "dark"] as const) {
  test(`/accesso installata ${scheme}: axe, casella spenta e accesa`, async ({
    page,
  }, info) => {
    await page.emulateMedia({ colorScheme: scheme });
    await openInstalled(page);
    await expectNoSerious(page, `spenta ${scheme}`);
    const box = page.getByRole("checkbox", {
      name: "Questo telefono non è solo mio",
    });
    if (info.project.name !== "mobile") {
      await expect(box).toBeHidden();
      return;
    }
    await box.click();
    await expect(box).toBeChecked();
    await page.mouse.move(0, 0);
    await expectNoSerious(page, `accesa ${scheme}`);
  });
}

test("/accesso installata: la casella si usa da tastiera e ha 44 px", async ({
  page,
}, info) => {
  test.skip(info.project.name !== "mobile", "la casella è del telefono");
  await openInstalled(page);
  const box = page.getByRole("checkbox", {
    name: "Questo telefono non è solo mio",
  });
  await expect(box).toHaveAccessibleDescription(/Non resti dentro a lungo/);

  // Reached from the password, before «Password dimenticata?»
  await page.getByLabel("Password", { exact: true }).focus();
  await page.keyboard.press("Tab");
  await expect(
    page.getByRole("button", { name: /password/i }).first(),
  ).toBeFocused();
  await page.keyboard.press("Tab");
  await expect(box).toBeFocused();
  await expect(box).toHaveCSS("outline-style", "solid");
  await page.keyboard.press("Space");
  await expect(box).toBeChecked();
  await page.keyboard.press("Tab");
  await expect(
    page
      .getByRole("button", { name: "Password dimenticata?" })
      .or(page.getByRole("link", { name: "Password dimenticata?" })),
  ).toBeFocused();

  expect(await pointsOutsideTouchArea(box)).toEqual([]);
});
