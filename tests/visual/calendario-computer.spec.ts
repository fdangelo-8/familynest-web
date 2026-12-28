import type { Page } from "@playwright/test";
import {
  dayPath,
  desktopOnly,
  expect,
  main,
  openComputer,
  panel,
  test,
  WEEK_PATH,
} from "../fixtures/calendario-computer";
import { buildSchoolNest } from "./calendario-computer-helpers";

// Calendario on the computer (A4c #671): one screenshot per state, at 1280 px
// in light and dark, plus the tablet width of the specification (1024). Week of
// 7–13 June 2021, clock stopped on Wednesday 9 at 15:52. The window is fixed:
// the hours scroll inside their area, the page does not.
// The references are generated in the CI container (workflow visual-baseline).

desktopOnly();

const EMPTY_WEEK = WEEK_PATH.replace("06-07", "06-21");
const TABLET = { width: 1024, height: 768 } as const;

async function shoot(page: Page, name: string) {
  await page.evaluate(() => document.fonts.ready);
  await page.mouse.move(0, 0);
  await expect(page).toHaveScreenshot(`${name}.png`);
}

test.beforeEach(async ({ page }) => {
  await page.emulateMedia({ reducedMotion: "reduce" });
});

for (const scheme of ["light", "dark"] as const) {
  const suffix = scheme === "dark" ? "-scuro" : "";

  test(`settimana con le ore${suffix}`, async ({ page, baseURL, week }) => {
    await page.emulateMedia({ colorScheme: scheme });
    await openComputer(page, baseURL, week.nest, { lens: "io" });
    await expect(main(page).getByText("Riunione di progetto")).toBeVisible();
    await shoot(page, `settimana${suffix}`);
  });

  test(`corsie${suffix}`, async ({ page, baseURL, week }) => {
    await page.emulateMedia({ colorScheme: scheme });
    await openComputer(page, baseURL, week.nest);
    await expect(main(page).getByText("Riunione di progetto")).toBeVisible();
    await shoot(page, `corsie${suffix}`);
  });

  test(`giorno a colonne${suffix}`, async ({ page, baseURL, week }) => {
    await page.emulateMedia({ colorScheme: scheme });
    await openComputer(page, baseURL, week.nest, { path: dayPath(9) });
    await expect(main(page).getByText("Pranzo con Chiara")).toBeVisible();
    await shoot(page, `giorno${suffix}`);
  });
}

// #1104: on Thursday 10 no «Scuola» is written by hand, so the bands show.
for (const scheme of ["light", "dark"] as const) {
  const suffix = scheme === "dark" ? "-scuro" : "";

  test(`giorno con la scuola${suffix}`, async ({ page, baseURL }) => {
    const { nest, cleanup } = await buildSchoolNest();
    try {
      await page.emulateMedia({ colorScheme: scheme });
      await openComputer(page, baseURL, nest, { path: dayPath(10) });
      await expect(main(page).locator(".fascia-scuola")).toHaveCount(2);
      await expect(main(page).getByText("Commercialista")).toBeVisible();
      await shoot(page, `giorno-scuola${suffix}`);
    } finally {
      await cleanup();
    }
  });
}

test("settimana con le ore, 1024", async ({ page, baseURL, week }) => {
  await openComputer(page, baseURL, week.nest, { ...TABLET, lens: "io" });
  await expect(main(page).getByText("Riunione di progetto")).toBeVisible();
  await shoot(page, "settimana-1024");
});

test("settimana con il pannello", async ({ page, baseURL, week }) => {
  await openComputer(page, baseURL, week.nest, { lens: "io" });
  await main(page)
    .getByRole("link", { name: /Riprendi · Nuoto Sofia/ })
    .first()
    .click();
  await expect(panel(page).getByText("Tutti in casa")).toBeVisible();
  // The second column of the weekend is a strip once the sidebar has turned.
  await expect(
    main(page).getByRole("button", { name: /^Sabato 12/ }),
  ).toBeVisible();
  await shoot(page, "pannello");
});

test("settimana vuota", async ({ page, baseURL, week }) => {
  await openComputer(page, baseURL, week.nest, {
    lens: "io",
    path: EMPTY_WEEK,
  });
  await expect(page.getByText("Una settimana tutta libera")).toBeVisible();
  await shoot(page, "vuota");
});

test("giorno vuoto", async ({ page, baseURL, week }) => {
  await openComputer(page, baseURL, week.nest, { path: dayPath(23) });
  await expect(page.getByText("Una giornata tutta libera")).toBeVisible();
  await shoot(page, "giorno-vuoto");
});

test("caricamento", async ({ page, baseURL, week }) => {
  await page.route("**/rest/v1/rpc/list_calendar_events*", () => {});
  try {
    await openComputer(page, baseURL, week.nest, {
      lens: "io",
      settle: false,
    });
    await expect(
      main(page).locator('[aria-busy="true"]').first(),
    ).toBeVisible();
    await shoot(page, "caricamento");
  } finally {
    await page.unrouteAll({ behavior: "ignoreErrors" });
  }
});

test("finestra del messaggio", async ({ page, baseURL, week }) => {
  await openComputer(page, baseURL, week.nest, { lens: "io" });
  await page.getByRole("button", { name: "Manda la settimana" }).click();
  await expect(page.getByRole("dialog")).toContainText(
    "La settimana di Casa Bianchi",
  );
  await shoot(page, "messaggio");
});
