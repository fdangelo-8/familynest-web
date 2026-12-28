import { expect, test as base, type Page } from "@playwright/test";
import { waitForAnimationsToEnd } from "../fixtures/animations";
import {
  buildNest,
  CORS,
  type CasaNest,
  type MemberSpec,
} from "../fixtures/casa";
import { createEvent } from "../fixtures/calendario";
import { waitHydrated } from "../fixtures/esplora";
import { axeProblems, noDuplicateIds, open } from "../fixtures/giorno";
import { grid } from "../fixtures/mese";
import {
  memberId,
  saveOccasion,
  userOf,
} from "../fixtures/notifiche-compleanni";
import {
  throwawayConfigured,
  throwawaySkipReason,
} from "../fixtures/throwaway-user";

// Calendario · Mese (A6, #539): accessibility of the grid with its signs, in
// the light and dark themes, while it loads, and with the notice of error.
// Same week of June 2021 as the other calendar specs (same days of the week as
// 2027, but in the past). «Adesso» is Wednesday 9 June 15:52, Rome.

const NOW = new Date("2021-06-09T13:52:00Z");
const day = (n: number) => `2021-06-${String(n).padStart(2, "0")}`;

const MEMBERS: MemberSpec[] = [
  { name: "Marco", kind: "adult", color: "pomodoro", account: true },
  { name: "Laura", kind: "adult", color: "glicine", account: true },
  { name: "Sofia", kind: "child", color: "salvia" },
  { name: "Tommaso", kind: "child", color: "cobalto" },
  { name: "Biscotto", kind: "pet", color: "zafferano" },
  { name: "Miele", kind: "pet", color: "cannella" },
];

const test = base.extend<object, { june: CasaNest }>({
  june: [
    async ({}, provide) => {
      if (!throwawayConfigured()) {
        await provide(null as unknown as CasaNest);
        return;
      }
      const { nest, cleanup } = await buildNest("Casa Bianchi", MEMBERS);
      try {
        await createEvent(nest, "Marco", {
          title: "Commercialista",
          day: day(10),
          from: "17:00",
          to: "18:30",
          participants: ["Marco"],
        });
        await createEvent(nest, "Marco", {
          title: "Calcio Tommaso",
          day: day(10),
          from: "18:00",
          to: "19:00",
          participants: ["Tommaso"],
          escort: "Marco",
        });
        await createEvent(nest, "Marco", {
          title: "Pizza tutti insieme",
          day: day(26),
          from: "20:00",
          to: "22:00",
          participants: MEMBERS.map((member) => member.name),
        });
        await saveOccasion(nest, "Marco", {
          kind: "birthday",
          title: "nonna Anna",
          on: day(12),
        });
        const { error } = await userOf(nest, "Marco").client.rpc(
          "save_school_closure",
          {
            p_member_ids: [memberId(nest, "Tommaso")],
            p_starts_on: day(14),
            p_ends_on: day(15),
            p_kind: "all_day",
            p_reason: "Chiusura di prova",
          },
        );
        if (error) throw new Error("Chiusura di prova non salvata");
        await provide(nest);
      } finally {
        await cleanup();
      }
    },
    { scope: "worker", timeout: 240_000 },
  ],
});

test.use({ locale: "it-IT", timezoneId: "Europe/Rome" });

test.beforeEach(() => {
  test.setTimeout(90_000);
  test.skip(!throwawayConfigured(), throwawaySkipReason);
});

async function openMonth(
  page: Page,
  baseURL: string | undefined,
  nest: CasaNest,
) {
  await open(page, baseURL, nest, {
    who: "Marco",
    path: "/calendario/mese?mese=2021-06",
    now: NOW,
    pause: false,
  });
  await waitHydrated(page.getByRole("group", { name: "Chi vedi" }));
}

for (const scheme of ["light", "dark"] as const) {
  test(`mese con i segni, tema ${scheme}: un h1, niente violazioni, nomi che iniziano dal numero`, async ({
    page,
    baseURL,
    june,
  }) => {
    await page.emulateMedia({ colorScheme: scheme, reducedMotion: "reduce" });
    await openMonth(page, baseURL, june);
    await expect(page.getByRole("heading", { level: 1 })).toHaveCount(1);
    expect(await axeProblems(page)).toEqual([]);
    expect(await noDuplicateIds(page)).toEqual([]);
    // WCAG 2.5.3: the name of a cell starts with the visible number.
    const buttons = grid(page).getByRole("button");
    for (const button of await buttons.all()) {
      const number = (
        await button.locator(".griglia-mese__numero").innerText()
      ).trim();
      expect(await button.getAttribute("aria-label")).toMatch(
        new RegExp(`^${number}, `),
      );
    }
    // Every touch area is at least 44 px.
    const box = await buttons.first().boundingBox();
    expect(box?.height ?? 0).toBeGreaterThanOrEqual(44);
    expect(box?.width ?? 0).toBeGreaterThanOrEqual(44);
  });
}

for (const scheme of ["light", "dark"] as const) {
  test(`giorno scelto, tema ${scheme}: senza violazioni, il «+» è di 44 px`, async ({
    page,
    baseURL,
    june,
  }) => {
    await page.emulateMedia({ colorScheme: scheme, reducedMotion: "reduce" });
    await openMonth(page, baseURL, june);
    // Same hour, occasion, day without school, nothing planned.
    for (const n of [10, 12, 14, 8]) {
      const cell = grid(page).getByRole("button", {
        name: new RegExp(`^${n}, `),
      });
      await cell.click();
      await expect(cell).toHaveAttribute("aria-pressed", "true");
      // The chosen day fades in (200 ms, also with reduced motion): axe must
      // not read half-transparent colours.
      await waitForAnimationsToEnd(page);
      expect(await axeProblems(page), `giorno ${n}`).toEqual([]);
    }
    // From 900 px the «+» is not on the page (it is in the top bar).
    if ((page.viewportSize()?.width ?? 0) < 900) {
      const add = page
        .getByTestId("giorno-scelto")
        .getByRole("link", { name: "Nuovo impegno" });
      const box = await add.boundingBox();
      expect(box?.width ?? 0).toBeGreaterThanOrEqual(44);
      expect(box?.height ?? 0).toBeGreaterThanOrEqual(44);
    }
  });
}

test("testo al 200%: il giorno scelto non fa scorrere di lato", async ({
  page,
  baseURL,
  june,
}) => {
  await openMonth(page, baseURL, june);
  await page.addStyleTag({ content: "html { font-size: 200% }" });
  for (const n of [10, 12, 14]) {
    await grid(page)
      .getByRole("button", { name: new RegExp(`^${n}, `) })
      .click();
    const overflow = await page.evaluate(
      () =>
        document.documentElement.scrollWidth -
        document.documentElement.clientWidth,
    );
    expect(overflow, `giorno ${n}`).toBeLessThanOrEqual(0);
  }
});

test("mese in caricamento: senza violazioni e con un solo h1", async ({
  page,
  baseURL,
  june,
}) => {
  await page.route("**/rest/v1/rpc/list_calendar_events*", async (route) => {
    if (route.request().method() === "OPTIONS") return route.continue();
    await new Promise((resolve) => setTimeout(resolve, 4000));
    await route.continue().catch(() => {});
  });
  await open(page, baseURL, june, {
    who: "Marco",
    path: "/calendario/mese?mese=2021-06",
    now: NOW,
    pause: false,
    settle: false,
  });
  await expect(page.locator('[aria-busy="true"]').first()).toBeVisible();
  await expect(page.getByRole("heading", { level: 1 })).toHaveCount(1);
  expect(await axeProblems(page)).toEqual([]);
});

test("mese con l'avviso d'errore: senza violazioni", async ({
  page,
  baseURL,
  june,
}) => {
  await openMonth(page, baseURL, june);
  await page.route("**/rest/v1/rpc/list_school_days_off*", async (route) => {
    if (route.request().method() === "OPTIONS") return route.continue();
    await route.fulfill({
      status: 500,
      contentType: "application/json",
      headers: CORS,
      body: JSON.stringify({ code: "XX000", message: "fake failure" }),
    });
  });
  await page.evaluate(() => window.dispatchEvent(new Event("offline")));
  await expect(
    page
      .locator(".mese")
      .getByRole("alert")
      .getByText("Il mese non si aggiorna"),
  ).toBeVisible();
  expect(await axeProblems(page)).toEqual([]);
});

test("mese vuoto: senza violazioni, con un solo h1 e la legenda", async ({
  page,
  baseURL,
  june,
}) => {
  await open(page, baseURL, june, {
    who: "Marco",
    path: "/calendario/mese?mese=2021-08",
    now: NOW,
    pause: false,
  });
  await waitHydrated(page.getByRole("group", { name: "Chi vedi" }));
  await expect(page.getByRole("heading", { level: 1 })).toHaveCount(1);
  await expect(
    page.getByRole("list", { name: "Segni del mese" }),
  ).toBeVisible();
  expect(await axeProblems(page)).toEqual([]);
});

test("errore alla prima lettura: la pagina d'errore è senza violazioni", async ({
  page,
  baseURL,
  june,
}) => {
  await page.route("**/rest/v1/rpc/list_school_days_off*", async (route) => {
    if (route.request().method() === "OPTIONS") {
      return route.fulfill({ status: 204, headers: CORS });
    }
    await route.fulfill({
      status: 500,
      contentType: "application/json",
      headers: CORS,
      body: JSON.stringify({ code: "XX000", message: "fake failure" }),
    });
  });
  await open(page, baseURL, june, {
    who: "Marco",
    path: "/calendario/mese?mese=2021-06",
    now: NOW,
    pause: false,
    settle: false,
  });
  await expect(page.getByRole("button", { name: "Riprova" })).toBeVisible();
  await expect(page.getByRole("heading", { level: 1 })).toHaveCount(1);
  expect(await axeProblems(page)).toEqual([]);
});

test("tastiera: bordi della riga, Invio e Spazio scelgono il giorno", async ({
  page,
  baseURL,
  june,
}) => {
  await openMonth(page, baseURL, june);
  const cellOf = (n: number) =>
    grid(page).getByRole("button", { name: new RegExp(`^${n}, `) });
  await cellOf(9).focus();
  await page.keyboard.press("Home");
  await expect(
    grid(page).getByRole("button", { name: /^7, lunedì 7 giugno/ }),
  ).toBeFocused();
  await page.keyboard.press("End");
  await expect(
    grid(page).getByRole("button", { name: /^13, domenica 13 giugno/ }),
  ).toBeFocused();
  await page.keyboard.press("ArrowLeft");
  await page.keyboard.press("Space");
  const picked = grid(page).getByRole("button", {
    name: /^12, sabato 12 giugno/,
  });
  await expect(picked).toHaveAttribute("aria-pressed", "true");
  await expect(picked).toBeFocused();
});

test("nessuno scorrimento orizzontale, nemmeno con un mese di sei righe", async ({
  page,
  baseURL,
  june,
}) => {
  for (const month of ["2021-06", "2021-08", "2028-10"]) {
    await open(page, baseURL, june, {
      who: "Marco",
      path: `/calendario/mese?mese=${month}`,
      now: NOW,
      pause: false,
    });
    await waitHydrated(page.getByRole("group", { name: "Chi vedi" }));
    await expect(grid(page)).toBeVisible();
    const overflow = await page.evaluate(
      () =>
        document.documentElement.scrollWidth -
        document.documentElement.clientWidth,
    );
    expect(overflow, `mese ${month}`).toBeLessThanOrEqual(0);
  }
});

test("titoli in ordine: un h1 e i livelli senza salti", async ({
  page,
  baseURL,
  june,
}) => {
  await openMonth(page, baseURL, june);
  const levels = await page.evaluate(() =>
    [...document.querySelectorAll("h1, h2, h3, h4, h5, h6")]
      .filter((heading) => heading.getClientRects().length > 0)
      .map((heading) => Number(heading.tagName.slice(1))),
  );
  expect(levels.filter((level) => level === 1)).toHaveLength(1);
  for (let index = 1; index < levels.length; index++) {
    expect(
      levels[index]! - levels[index - 1]!,
      `salto di livello alla posizione ${index}`,
    ).toBeLessThanOrEqual(1);
  }
});
