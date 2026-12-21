import { expect, test, type Page } from "@playwright/test";

// System pages (A23 #556, shared part #868): the examples of the gallery
// `/design-system/pagine-sistema/<example>` at 390 and 1280 px (projects
// mobile and desktop), light and dark. The 404 inside the app frame is in
// `layout.spec.ts` («non-trovata.png»).

test.use({
  locale: "it-IT",
  timezoneId: "Europe/Rome",
  reducedMotion: "reduce",
});

const GALLERY = "/design-system/pagine-sistema";
const EXAMPLES = [
  "404",
  "errore",
  "manutenzione",
  "link-scaduto",
  "link-scaduto-password",
  "link-scaduto-errore",
] as const;

async function open(page: Page, example: string) {
  await page.clock.setFixedTime(new Date("2026-10-20T15:00:00+02:00"));
  await page.goto(`${GALLERY}/${example}`);
  await page.evaluate(() => document.fonts.ready);
  await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
}

for (const scheme of ["light", "dark"] as const) {
  test.describe(`aspetto ${scheme}`, () => {
    test.use({ colorScheme: scheme });

    for (const example of EXAMPLES) {
      test(`${example}`, async ({ page }) => {
        await open(page, example);
        await page.mouse.move(0, 0);
        await expect(page).toHaveScreenshot(`${example}-${scheme}.png`, {
          fullPage: true,
        });
      });
    }
  });
}

test("link scaduto: richiesta mandata (invito)", async ({ page }) => {
  await open(page, "link-scaduto");
  await page.getByRole("button", { name: "Chiedi un link nuovo" }).click();
  await expect(
    page.getByRole("button", { name: "Richiesta mandata", exact: true }),
  ).toBeVisible();
  await page.mouse.move(0, 0);
  await expect(page).toHaveScreenshot("link-scaduto-mandata.png", {
    fullPage: true,
  });
});

test("link scaduto: richiesta non riuscita con l'avviso", async ({ page }) => {
  await open(page, "link-scaduto-errore");
  await page.getByRole("button", { name: "Mandami un link nuovo" }).click();
  await expect(page.getByRole("main").getByRole("alert")).toBeVisible();
  await page.mouse.move(0, 0);
  await expect(page).toHaveScreenshot("link-scaduto-avviso.png", {
    fullPage: true,
  });
});
