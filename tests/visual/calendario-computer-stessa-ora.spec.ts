import type { Page } from "@playwright/test";
import {
  dayPath,
  desktopOnly,
  expect,
  main,
  openComputer,
  test,
} from "../fixtures/calendario-computer";
import { buildConflictNest } from "./calendario-computer-stessa-ora-helpers";

// #1190: the red edge of «Alla stessa ora» on each block in conflict, on the
// computer: week with the hours (1440: three parts; 1280: «altri 2»), day in
// columns, lanes, and a block in conflict with the keyboard focus. Light and
// dark. The references are generated in the CI container (workflow
// visual-baseline).

desktopOnly();

async function shoot(page: Page, name: string) {
  await page.evaluate(() => document.fonts.ready);
  await page.mouse.move(0, 0);
  await expect(page).toHaveScreenshot(`${name}.png`);
}

for (const scheme of ["light", "dark"] as const) {
  const suffix = scheme === "dark" ? "-scuro" : "";

  test(`#1190: conflitti sul computer${suffix}`, async ({ page, baseURL }) => {
    test.setTimeout(180_000);
    const { nest, cleanup } = await buildConflictNest();
    try {
      await page.emulateMedia({
        colorScheme: scheme,
        reducedMotion: "reduce",
      });

      await openComputer(page, baseURL, nest, {
        lens: "io",
        width: 1440,
        height: 900,
      });
      await expect(main(page).getByText("Telefonata")).toBeVisible();
      await expect(
        main(page).locator(".blocco-orario--stessa-ora"),
      ).toHaveCount(2);
      await shoot(page, `settimana-1440${suffix}`);

      await openComputer(page, baseURL, nest, { lens: "io" });
      await expect(main(page).getByText("altri 2")).toBeVisible();
      await shoot(page, `settimana-1280${suffix}`);

      await openComputer(page, baseURL, nest, { path: dayPath(10) });
      await expect(
        main(page).locator(".blocco-orario--stessa-ora"),
      ).toHaveCount(6);
      await shoot(page, `giorno${suffix}`);

      const block = main(page).getByRole("link", {
        name: /^17:00 Commercialista/,
      });
      await block.focus();
      await page.keyboard.press("Shift+Tab");
      await page.keyboard.press("Tab");
      await expect(block).toBeFocused();
      await expect(page.getByRole("tooltip")).toBeVisible();
      await shoot(page, `giorno-fuoco${suffix}`);

      await openComputer(page, baseURL, nest);
      await expect(
        main(page).locator(".corsie__scheda--stessa-ora"),
      ).toHaveCount(6);
      await shoot(page, `corsie${suffix}`);
    } finally {
      await cleanup();
    }
  });
}
