import type { Page } from "@playwright/test";
import {
  createEvent,
  day,
  dayArea,
  dayPath,
  desktopOnly,
  expect,
  main,
  openComputer,
  panel,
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
      await expect(main(page).getByText("altri 2")).toHaveClass(
        /blocco-orario__altri--stessa-ora/,
      );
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

      // #1200: the balloon of the lanes says which other event.
      const card = main(page).getByRole("link", {
        name: /^Commercialista 17:00/,
      });
      await card.focus();
      await page.keyboard.press("Shift+Tab");
      await page.keyboard.press("Tab");
      await expect(card).toBeFocused();
      await expect(page.getByRole("tooltip")).toContainText(
        "alla stessa ora di «Porti Tommaso a calcio»",
      );
      await shoot(page, `corsie-fumetto${suffix}`);
    } finally {
      await cleanup();
    }
  });

  // #1200: «Occupato» side by side, its balloon, and the balloon next to the
  // edge of the panel. Two more events of Miele, the last column, on a Nest of
  // this test.
  test(`#1200: «Occupato» affiancato e fumetto al pannello${suffix}`, async ({
    page,
    baseURL,
  }) => {
    test.setTimeout(240_000);
    const { nest, cleanup } = await buildConflictNest();
    try {
      for (const [title, from, to] of [
        ["Toelettatura di primavera", "15:00", "16:00"],
        ["Visita dal veterinario per il richiamo", "15:30", "16:30"],
      ] as const) {
        await createEvent(nest, "Marco", {
          title,
          day: day(10),
          from,
          to,
          participants: ["Miele"],
        });
      }
      await page.emulateMedia({
        colorScheme: scheme,
        reducedMotion: "reduce",
      });

      for (const [width, height] of [
        [1280, 800],
        [1440, 900],
      ] as const) {
        await openComputer(page, baseURL, nest, {
          path: dayPath(10),
          width,
          height,
        });
        await dayArea(page)
          .getByTestId("colonna-Marco")
          .getByRole("link", { name: /^17:00 Commercialista, / })
          .click();
        await expect(panel(page)).toBeVisible();
        await shoot(page, `giorno-pannello-${width}${suffix}`);

        const balloon = page.getByRole("tooltip");
        await dayArea(page)
          .getByTestId("colonna-Laura")
          .locator(".blocco-orario--neutro")
          .filter({ hasText: "15:00–16:00" })
          .hover();
        await expect(balloon).toContainText(
          "alla stessa ora di un altro impegno",
        );
        await expectClearOfPanel(page);
        // The mouse stays where it is: no `shoot` here.
        await expect(page).toHaveScreenshot(
          `giorno-pannello-occupato-${width}${suffix}.png`,
        );
        await page.mouse.move(0, 0);
        await expect(balloon).toHaveCount(0);

        const last = dayArea(page)
          .getByTestId("colonna-Miele")
          .getByRole("link", { name: /^15:30 Visita dal veterinario/ });
        await last.hover();
        await expect(balloon).toContainText("Toelettatura di primavera");
        await expectClearOfPanel(page);
        await expect(page).toHaveScreenshot(
          `giorno-pannello-bordo-${width}${suffix}.png`,
        );
        await page.mouse.move(0, 0);
      }
    } finally {
      await cleanup();
    }
  });
}

/** The balloon stays inside the window and never over the panel. */
async function expectClearOfPanel(page: Page) {
  await expect
    .poll(async () => {
      const balloon = await page.getByRole("tooltip").boundingBox();
      const aside = await panel(page).boundingBox();
      if (!balloon || !aside) return "manca";
      return balloon.x >= 0 && balloon.x + balloon.width <= aside.x + 1
        ? "fuori dal pannello"
        : `fumetto fino a ${balloon.x + balloon.width}, pannello da ${aside.x}`;
    })
    .toBe("fuori dal pannello");
}

// At 200% week and lanes become the list of the phone (spec 671 §1), which
// #1200 does not change: only the day keeps the columns.
test("#1200: giorno col testo al 200 %", async ({ page, baseURL }) => {
  test.setTimeout(180_000);
  const { nest, cleanup } = await buildConflictNest();
  try {
    await page.emulateMedia({ colorScheme: "light", reducedMotion: "reduce" });
    await openComputer(page, baseURL, nest, { path: dayPath(10) });
    await page.evaluate(() => {
      document.documentElement.style.fontSize = "200%";
    });
    await expect(
      main(page).locator(".blocco-orario__altri--stessa-ora"),
    ).toBeVisible();
    await shoot(page, "giorno-200");

    await dayArea(page)
      .getByTestId("colonna-Laura")
      .locator(".blocco-orario--neutro")
      .filter({ hasText: "15:00–16:00" })
      .hover();
    await expect(page.getByRole("tooltip")).toContainText("Occupato");
    await expect(page).toHaveScreenshot("giorno-200-occupato.png");
  } finally {
    await cleanup();
  }
});
