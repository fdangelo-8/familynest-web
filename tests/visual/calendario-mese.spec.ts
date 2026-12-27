import { expect, test, type Page } from "@playwright/test";
import { buildNest, CORS, type CasaNest } from "../fixtures/casa";
import { saveOccasion } from "../fixtures/notifiche-compleanni";
import {
  MONTH_EVENTS,
  openMonth,
  waitForMonth,
} from "./calendario-mese-helpers";
import {
  createEvents,
  fit,
  MOCKUP_NEST,
  shoot,
  THU,
  throwawayConfigured,
  throwawaySkipReason,
  type EventSpec,
} from "./calendario-settimana-helpers";

// Calendario · Mese, forma del telefono (A6, #539): one screenshot of the whole
// page per state of the design spec
// (docs/specifiche/539-calendario-mese-grafica.md), at 390 and 1280 px
// (projects; from 900 px the spec keeps the column of the phone, references at
// 1280 are provisional). Every test builds its own throwaway Nest (Casa
// D'Angelo of the mockup) with October 2026, the month of the mockup, and
// deletes it at the end. Clock fixed at Tuesday 20 October 2026, 15:52 (Rome).
// References: CI container (workflow visual-baseline).

test.use({
  locale: "it-IT",
  timezoneId: "Europe/Rome",
  reducedMotion: "reduce",
});

test.beforeEach(() => {
  test.skip(!throwawayConfigured(), throwawaySkipReason);
  test.setTimeout(180_000);
});

const READ_EVENTS = "**/rest/v1/rpc/list_calendar_events*";
const READ_SCHOOL = "**/rest/v1/rpc/list_school_days_off*";

/** Two events of Marco at the same time on Thursday 22 (the red dot of ap1-24). */
const SAME_HOUR: EventSpec[] = [
  {
    who: "Marco",
    title: "Riunione di classe",
    day: THU,
    from: "17:30",
    to: "18:30",
    participants: ["Marco", "Laura"],
  },
];

/**
 * Runs `body` with the Nest of the mockup, the events of the month, a
 * birthday (the star), Sofia at home on 29 and 30 October (the grey square)
 * and two events at the same time (the red dot).
 */
async function withMonth(
  events: EventSpec[],
  body: (nest: CasaNest) => Promise<void>,
): Promise<void> {
  const { nest, cleanup } = await buildNest("Casa D'Angelo", MOCKUP_NEST);
  try {
    await createEvents(nest, events);
    const marco = nest.users["Marco"];
    const sofia = nest.members["Sofia"];
    if (!marco || !sofia) throw new Error("Nest di prova incompleto");
    if (events.length > 0) {
      await saveOccasion(nest, "Marco", {
        kind: "birthday",
        title: "nonna Anna",
        on: "2026-10-14",
      });
      const { error } = await marco.client.rpc("save_school_closure", {
        p_member_ids: [sofia],
        p_starts_on: "2026-10-29",
        p_ends_on: "2026-10-30",
        p_kind: "all_day",
        p_reason: "Chiusura di prova",
      });
      if (error) throw new Error("Chiusura di prova non salvata");
    }
    await body(nest);
  } finally {
    await cleanup();
  }
}

const FULL_MONTH = [...MONTH_EVENTS, ...SAME_HOUR];

/** Chooses a day by the start of its accessible name. */
async function choose(page: Page, start: string) {
  const day = page
    .locator(".griglia-mese")
    .getByRole("button", { name: new RegExp(`^${start}`) });
  await day.click();
  await expect(day).toHaveAttribute("aria-pressed", "true");
}

const filter = (page: Page) => page.getByRole("group", { name: "Chi vedi" });
const notice = (page: Page) => page.locator(".mese").getByRole("alert");

async function failRoute(page: Page, pattern: string) {
  await page.route(pattern, async (route) => {
    if (route.request().method() === "OPTIONS") {
      return route.fulfill({ status: 204, headers: CORS });
    }
    return route.fulfill({
      status: 500,
      contentType: "application/json",
      headers: CORS,
      body: JSON.stringify({ code: "XX000", message: "fake failure" }),
    });
  });
}

for (const scheme of ["light", "dark"] as const) {
  test(`mese con i segni, «Tutti» (${scheme})`, async ({ page, baseURL }) => {
    await page.emulateMedia({ colorScheme: scheme });
    await withMonth(FULL_MONTH, async (nest) => {
      await openMonth(page, baseURL, nest, { lens: "nest" });
      await waitForMonth(page);
      await expect(
        page.getByRole("list", { name: "Segni del mese" }),
      ).toBeVisible();
      await expect(
        page.locator(".griglia-mese__stellina").first(),
      ).toBeAttached();
      await expect(
        page.locator(".griglia-mese__stessa-ora").first(),
      ).toBeAttached();
      await expect(
        page.locator(".griglia-mese__cella--scuola").first(),
      ).toBeAttached();
      await shoot(page, `pieno-${scheme}.png`);
    });
  });
}

test("filtro sugli adulti: Marco e Laura", async ({ page, baseURL }) => {
  await withMonth(FULL_MONTH, async (nest) => {
    await openMonth(page, baseURL, nest, { lens: "nest" });
    await waitForMonth(page);
    for (const name of ["Marco", "Laura"]) {
      const button = filter(page).getByRole("button", { name, exact: true });
      await button.click();
      await expect(button).toHaveAttribute("aria-pressed", "true");
    }
    await shoot(page, "filtro-adulti.png");
  });
});

test("vuoto: nessun puntino né segno, la legenda c'è", async ({
  page,
  baseURL,
}) => {
  await withMonth([], async (nest) => {
    await openMonth(page, baseURL, nest, { lens: "nest" });
    await waitForMonth(page);
    await expect(page.locator(".griglia-mese__punto")).toHaveCount(0);
    await expect(
      page.getByRole("list", { name: "Segni del mese" }),
    ).toBeVisible();
    await shoot(page, "vuoto.png");
  });
});

test("caricamento all'apertura: numeri e scheletro", async ({
  page,
  baseURL,
}) => {
  await withMonth(FULL_MONTH, async (nest) => {
    // The reading of the events never answers: the page stays in loading.
    await page.route(READ_EVENTS, () => {});
    await openMonth(page, baseURL, nest, { lens: "nest" });
    await expect(
      page.getByRole("heading", { level: 1, name: "Ottobre 2026" }),
    ).toBeVisible({ timeout: 30_000 });
    const loading = page.locator('[aria-busy="true"]').first();
    await expect(loading).toBeAttached();
    await expect(page.locator(".griglia-mese__punto")).toHaveCount(0);
    await shoot(page, "caricamento.png");
  });
});

test("cambio di mese in caricamento: la griglia resta, senza segni", async ({
  page,
  baseURL,
}) => {
  await withMonth(FULL_MONTH, async (nest) => {
    await openMonth(page, baseURL, nest, { lens: "nest" });
    await waitForMonth(page);
    // From now on the readings never answer: the next month stays loading.
    await page.route(READ_EVENTS, () => {});
    await page.getByRole("button", { name: "Mese successivo" }).click();
    await expect(
      page.getByRole("heading", { level: 1, name: "Novembre 2026" }),
    ).toBeVisible();
    const loading = page.locator('[aria-busy="true"]').first();
    await expect(loading).toBeAttached();
    await shoot(page, "cambio-mese-caricamento.png");
  });
});

test("errore dopo una lettura: l'avviso e il mese di prima", async ({
  page,
  baseURL,
}) => {
  await withMonth(FULL_MONTH, async (nest) => {
    await openMonth(page, baseURL, nest, { lens: "nest" });
    await waitForMonth(page);
    await failRoute(page, READ_SCHOOL);
    await page.evaluate(() => window.dispatchEvent(new Event("offline")));
    await expect(notice(page)).toContainText("Il mese non si aggiorna");
    await shoot(page, "errore-dopo-lettura.png");
  });
});

test("errore di un altro mese: l'avviso e i soli numeri", async ({
  page,
  baseURL,
}) => {
  await withMonth(FULL_MONTH, async (nest) => {
    await openMonth(page, baseURL, nest, { lens: "nest" });
    await waitForMonth(page);
    await failRoute(page, READ_SCHOOL);
    await page.getByRole("button", { name: "Mese successivo" }).click();
    await expect(
      page.getByRole("heading", { level: 1, name: "Novembre 2026" }),
    ).toBeVisible();
    await expect(notice(page)).toContainText(
      "Non riusciamo a caricare questo mese. Controlla la connessione e riprova.",
    );
    await shoot(page, "errore-altro-mese.png");
  });
});

test("errore alla prima lettura: la pagina non si carica", async ({
  page,
  baseURL,
}) => {
  await withMonth(FULL_MONTH, async (nest) => {
    await failRoute(page, READ_EVENTS);
    await failRoute(page, READ_SCHOOL);
    await openMonth(page, baseURL, nest, { lens: "nest" });
    await expect(
      page.getByRole("heading", { name: "Questa pagina non si è caricata" }),
    ).toBeVisible({ timeout: 30_000 });
    await page.evaluate(() => document.fonts.ready);
    await page.mouse.move(0, 0);
    await fit(page);
    await expect(page).toHaveScreenshot("errore-prima-lettura.png");
  });
});

// The chosen day under the grid (§2.7): one state for each kind of content.
const DAYS = [
  // Two events at the same time, in the red outline (ap1-24)
  { name: "giorno-stessa-ora", start: "22, ", ready: ".sovrapposti" },
  // The row of the occasion (ap1-25)
  {
    name: "giorno-ricorrenza",
    start: "14, ",
    ready: ".riga-impegno--ricorrenza",
  },
  // The notice of the day without school (ap1-26)
  {
    name: "giorno-senza-scuola",
    start: "29, giovedì 29 ottobre",
    ready: ".avviso--bordato",
  },
  // Nothing planned: only the head with the «+»
  {
    name: "giorno-senza-niente",
    start: "4, domenica",
    ready: ".testa-giornata",
  },
  // A day out of the month: the title says the month
  {
    name: "giorno-fuori-mese",
    start: "1, domenica 1 novembre",
    ready: ".testa-giornata",
  },
] as const;

for (const scheme of ["light", "dark"] as const) {
  for (const { name, start, ready } of DAYS) {
    test(`${name} (${scheme})`, async ({ page, baseURL }) => {
      await page.emulateMedia({ colorScheme: scheme });
      await withMonth(FULL_MONTH, async (nest) => {
        await openMonth(page, baseURL, nest, { lens: "nest" });
        await waitForMonth(page);
        await choose(page, start);
        await expect(
          page.getByTestId("giorno-scelto").locator(ready).first(),
        ).toBeVisible();
        await shoot(page, `${name}-${scheme}.png`);
      });
    });
  }
}

test("testo al 200%: il giorno senza scuola", async ({ page, baseURL }) => {
  await withMonth(FULL_MONTH, async (nest) => {
    await openMonth(page, baseURL, nest, { lens: "nest" });
    await waitForMonth(page);
    await choose(page, "29, giovedì 29 ottobre");
    await page.addStyleTag({ content: "html { font-size: 200% }" });
    await shoot(page, "testo-200.png");
  });
});

test("passaggio del mouse su un giorno", async ({ page, baseURL }) => {
  await withMonth(FULL_MONTH, async (nest) => {
    await openMonth(page, baseURL, nest, { lens: "nest" });
    await waitForMonth(page);
    const cell = page.getByRole("button", {
      name: /^22, giovedì 22 ottobre/,
    });
    await cell.hover();
    await page.evaluate(() => document.fonts.ready);
    await expect(cell).toHaveScreenshot("cella-passaggio.png");
  });
});
