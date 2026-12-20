import { expect, test } from "@playwright/test";
import { waitForAnimationsToEnd } from "../fixtures/animations";
import { waitHydrated } from "../fixtures/esplora";

// #862: examples of the action of the page in the bars (gallery of
// `/design-system`): text action in the phone header (390), secondary and
// primary actions in the computer bar (1280 and 1024).

test.use({
  locale: "it-IT",
  timezoneId: "Europe/Rome",
  reducedMotion: "reduce",
});

const EXAMPLES = [
  { id: "ds-barra-testo-telefono", phone: true },
  { id: "ds-barra-secondaria", phone: false },
  { id: "ds-barra-primaria-n", phone: false },
] as const;

test.beforeEach(async ({ page }) => {
  await page.clock.setFixedTime(new Date("2026-10-20T15:00:00+02:00"));
});

async function open(page: import("@playwright/test").Page) {
  await page.goto("/design-system");
  await page.evaluate(() => document.fonts.ready);
  await waitHydrated(page.getByTestId("ds-riga-persona"));
}

for (const { id, phone } of EXAMPLES) {
  test(`#862: ${id}`, async ({ page }, info) => {
    test.skip(
      phone !== (info.project.name === "mobile"),
      "l'esempio è disegnato solo con la sua forma (telefono o computer)",
    );
    await open(page);
    const example = page.getByTestId(id);
    await example.scrollIntoViewIfNeeded();
    await waitForAnimationsToEnd(page);
    await page.mouse.move(0, 0);
    await expect(example).toHaveScreenshot(`${id}.png`);
  });
}

test("#862: azione secondaria a 1024 px", async ({ page }, info) => {
  test.skip(info.project.name !== "desktop", "solo con il progetto desktop");
  await page.setViewportSize({ width: 1024, height: 800 });
  await open(page);
  const example = page.getByTestId("ds-barra-secondaria");
  await example.scrollIntoViewIfNeeded();
  await waitForAnimationsToEnd(page);
  await page.mouse.move(0, 0);
  await expect(example).toHaveScreenshot("ds-barra-secondaria-1024.png");
});
