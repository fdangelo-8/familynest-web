import {
  expect,
  test as base,
  type Locator,
  type Page,
  type Route,
} from "@playwright/test";
import {
  buildNest,
  CORS,
  type CasaNest,
  type MemberSpec,
} from "../fixtures/casa";
import {
  createEvent,
  watchNetwork,
  type EventSpec,
} from "../fixtures/calendario";
import { waitHydrated } from "../fixtures/esplora";
import { chooseLens, open, reopen } from "../fixtures/giorno";
import {
  throwawayConfigured,
  throwawaySkipReason,
} from "../fixtures/throwaway-user";

// Calendario · Giorno 2.0 (#538, A5): filter of the people, one column or one
// for each person, blocks, small blocks of the trip, «Alla stessa ora»,
// «Tutto il giorno», states. The data are those of §8 of the specification of
// #537 (the same Nest as the week), in the week 7–13 June 2021 (same days of
// the week as 2027 but in the past: the sign-in of the test lives in real
// time and a clock in the future would make every token look expired).
// «Adesso» is Wednesday 9 June 15:52, Rome.

/** Wednesday 9 June 2021, 15:52 in Rome (CEST, UTC+2) */
const NOW = new Date("2021-06-09T13:52:00Z");
const day = (n: number) => `2021-06-${String(n).padStart(2, "0")}`;
const pathOf = (n: number) => `/calendario/giorno?giorno=${day(n)}`;
const REGION = "Chi è dove, dalle 8:00 alle 23:00";

const MEMBERS: MemberSpec[] = [
  { name: "Marco", kind: "adult", color: "pomodoro", account: true },
  { name: "Laura", kind: "adult", color: "glicine", account: true },
  { name: "Sofia", kind: "child", color: "salvia" },
  { name: "Tommaso", kind: "child", color: "cobalto" },
  { name: "Biscotto", kind: "pet", color: "zafferano" },
  { name: "Miele", kind: "pet", color: "cannella" },
];

const EVENTS: { who: string; spec: EventSpec }[] = [
  {
    who: "Marco",
    spec: {
      title: "Scuola",
      day: day(9),
      from: "8:10",
      to: "12:30",
      participants: ["Sofia", "Tommaso"],
      escort: "Laura",
    },
  },
  {
    who: "Marco",
    spec: {
      title: "Riunione di progetto",
      day: day(9),
      from: "9:30",
      to: "11:00",
      participants: ["Marco"],
      location: "Milano",
    },
  },
  {
    who: "Marco",
    spec: {
      title: "Pranzo con Chiara",
      day: day(9),
      from: "12:30",
      to: "14:00",
      participants: ["Laura"],
    },
  },
  {
    who: "Laura",
    spec: {
      title: "Appuntamento in banca",
      day: day(9),
      from: "15:00",
      to: "16:00",
      participants: ["Laura"],
      visibility: "busy",
    },
  },
  {
    who: "Marco",
    spec: {
      title: "Nuoto Sofia",
      day: day(9),
      from: "17:00",
      to: "18:30",
      participants: ["Sofia"],
      escort: "Laura",
      pickup: "Marco",
    },
  },
  {
    who: "Marco",
    spec: {
      title: "Danza Sofia",
      day: day(10),
      from: "17:00",
      to: "18:00",
      participants: ["Sofia"],
      escortUndecided: true,
    },
  },
  {
    who: "Marco",
    spec: {
      title: "Commercialista",
      day: day(10),
      from: "17:00",
      to: "18:30",
      participants: ["Marco"],
    },
  },
  {
    who: "Marco",
    spec: {
      title: "Calcio Tommaso",
      day: day(10),
      from: "18:00",
      to: "19:00",
      participants: ["Tommaso"],
      escort: "Marco",
    },
  },
  {
    who: "Laura",
    spec: {
      title: "Regalo per Marco",
      day: day(12),
      from: "10:00",
      to: "11:00",
      participants: ["Laura"],
      visibility: "private",
    },
  },
  {
    who: "Marco",
    spec: {
      title: "Giornata al mare",
      day: day(13),
      endDay: day(14),
      from: "0:00",
      to: "0:00",
      participants: ["Marco"],
      allDay: true,
    },
  },
];

/** Ids of the events created for the worker, by title (for the links, CA-12 and CA-15). */
const eventIds = new Map<string, string>();
const detailHref = (title: string, dayOfMonth: number) =>
  `/impegni/${encodeURIComponent(eventIds.get(title)!)}?giorno=${day(dayOfMonth)}`;

/** The Nest of §8, built once for every worker and shared (the tests only read). */
const test = base.extend<object, { week: CasaNest }>({
  week: [
    async ({}, provide) => {
      if (!throwawayConfigured()) {
        await provide(null as unknown as CasaNest);
        return;
      }
      const { nest, cleanup } = await buildNest("Casa Bianchi", MEMBERS);
      try {
        for (const { who, spec } of EVENTS) {
          eventIds.set(spec.title, await createEvent(nest, who, spec));
        }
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

// A5 is the page of the phone shape: on the desktop project the window is too
// low for the computer, which has its own day since A4c (#671, CA-3).
test.beforeEach(async ({ page }, info) => {
  if (info.project.name === "desktop") {
    await page.setViewportSize({ width: 1280, height: 599 });
  }
});

// ------------------------------------------------------------------ helpers

const isMobile = (page: Page) => (page.viewportSize()?.width ?? 0) < 900;
const filter = (page: Page) => page.getByRole("group", { name: "Chi vedi" });
const person = (page: Page, name: string) =>
  filter(page).getByRole("button", { name, exact: true });
const description = (page: Page) => page.getByTestId("descrizione-filtro");
const region = (page: Page) =>
  page.getByRole("region", { name: REGION, exact: true });
const h1 = (page: Page) => page.getByRole("heading", { level: 1 });
const blockTitles = (page: Page) =>
  page.locator(".area-orari .blocco-orario__titolo");
const link = (page: Page, name: string | RegExp) =>
  region(page).getByRole("link", { name });
const heads = (page: Page) => page.getByTestId("testa-colonna");
const viewButton = (page: Page, name: string) =>
  page.getByRole("button", { name, exact: true });

async function openDay(
  page: Page,
  baseURL: string | undefined,
  nest: CasaNest,
  options: {
    path?: string;
    settle?: boolean;
    pause?: boolean;
    who?: string;
  } = {},
) {
  await open(page, baseURL, nest, {
    who: options.who ?? "Marco",
    path: options.path ?? pathOf(9),
    now: NOW,
    settle: options.settle,
    pause: options.pause,
  });
  if (options.settle !== false) await waitHydrated(filter(page));
}

async function titles(page: Page): Promise<string[]> {
  return (await blockTitles(page).allTextContents()).map((text) =>
    text.replace(/\s+/g, " ").trim(),
  );
}

/** Names of the columns whose head holds the horizontal centre of the block. */
async function columnOf(page: Page, block: Locator): Promise<string[]> {
  const box = await block.boundingBox();
  expect(box, "block with a box").not.toBeNull();
  const centre = box!.x + box!.width / 2;
  const found: string[] = [];
  for (const head of await heads(page).all()) {
    const rect = await head.boundingBox();
    if (rect && centre >= rect.x && centre <= rect.x + rect.width) {
      found.push(
        (await head.locator(".giorno-persone__nome").innerText()).trim(),
      );
    }
  }
  return found;
}

/** The first hour label fully inside the scrolling area (CA-20). */
const firstHour = (page: Page) =>
  region(page).evaluate((view) => {
    const box = view.getBoundingClientRect();
    const labels = [...view.querySelectorAll(".colonna-ore__ora")];
    const first = labels.find((label) => {
      const rect = label.getBoundingClientRect();
      // The label is drawn 8 px above its row: its own text is the top 16 px.
      return rect.top >= box.top - 1 && rect.top + 16 <= box.bottom;
    });
    return first?.textContent ?? null;
  });

const READ_EVENTS = "**/rest/v1/rpc/list_calendar_events*";
const READ_OVERLAPS = "**/rest/v1/rpc/list_event_overlaps*";

async function failRoute(page: Page, pattern: string) {
  let failing = true;
  await page.route(pattern, async (route: Route) => {
    if (route.request().method() === "OPTIONS") {
      return route.fulfill({ status: 204, headers: CORS });
    }
    if (!failing) return route.continue();
    return route.fulfill({
      status: 500,
      contentType: "application/json",
      headers: CORS,
      body: JSON.stringify({ code: "XX000", message: "fake failure" }),
    });
  });
  return {
    recover: () => {
      failing = false;
    },
    fail: () => {
      failing = true;
    },
  };
}

// ------------------------------------------------------ testata e navigazione

test.describe("testata e navigazione", () => {
  test("CA-1, CA-17: titolo, testata senza lente, + pieno e linea di adesso", async ({
    page,
    baseURL,
    week,
  }) => {
    await openDay(page, baseURL, week);
    await expect(h1(page)).toHaveText("Mercoledì 9 oggi");
    if (isMobile(page)) {
      const header = page.getByTestId("testata");
      await expect(
        header.getByText("Calendario", { exact: true }),
      ).toBeVisible();
      await expect(header.getByRole("link", { name: "Cerca" })).toBeVisible();
      await expect(
        header.getByRole("link", { name: "Notifiche" }),
      ).toBeVisible();
      await expect(header.getByRole("group")).toHaveCount(0);
      const plus = page
        .getByRole("main")
        .getByRole("link", { name: "Nuovo impegno" });
      await expect(plus).toHaveClass(/btn-icona--pieno/);
      await expect(plus).toHaveAttribute("href", `/aggiungi?giorno=${day(9)}`);
    }
    await expect(page.getByTestId("linea-adesso")).toHaveCount(1);
    await expect(page.locator(".linea-adesso__ora")).toHaveText("15:52");
  });

  test("CA-2, CA-3: frecce, giorno non valido e il selettore", async ({
    page,
    baseURL,
    week,
  }) => {
    await openDay(page, baseURL, week, { pause: false });
    await page.getByRole("button", { name: "Giorno successivo" }).click();
    await expect(page).toHaveURL(new RegExp(`giorno=${day(10)}$`));
    await expect(h1(page)).toHaveText("Giovedì 10 domani");
    await page.getByRole("button", { name: "Giorno precedente" }).click();
    await page.getByRole("button", { name: "Giorno precedente" }).click();
    await expect(h1(page)).toHaveText("Martedì 8 ieri");
    await expect(page.getByTestId("linea-adesso")).toHaveCount(0);
    // No «Oggi» link on a day that is not today, no meta two days away.
    await expect(
      page.getByRole("main").getByRole("link", { name: "Oggi", exact: true }),
    ).toHaveCount(0);
    await page.goto(pathOf(12));
    await expect(h1(page)).toHaveText("Sabato 12");
    // Tapping «Giorno» while on Giorno goes back to today (CA-3).
    await page
      .getByRole("group", { name: "Vista del calendario" })
      .getByRole("button", { name: "Giorno", pressed: true })
      .click();
    await expect(page).toHaveURL(new RegExp(`giorno=${day(9)}$`));
    await expect(h1(page)).toHaveText("Mercoledì 9 oggi");
    // A day that is not valid is today.
    await page.goto("/calendario/giorno?giorno=non-valido");
    await expect(h1(page)).toContainText("oggi");
  });
});

// ---------------------------------------------------------- filtro e viste

test.describe("filtro e viste", () => {
  test("CA-4, CA-5, CA-14: «Tutti» insieme, i blocchi in ordine e i testi", async ({
    page,
    baseURL,
    week,
  }) => {
    await openDay(page, baseURL, week);
    const names = await filter(page)
      .getByRole("button")
      .evaluateAll((buttons) =>
        buttons.map(
          (button) =>
            button.getAttribute("aria-label") ??
            button.textContent?.trim() ??
            "",
        ),
      );
    expect(names).toEqual([
      "Tutti",
      "Marco",
      "Laura",
      "Sofia",
      "Tommaso",
      "Biscotto",
      "Miele",
    ]);
    await expect(person(page, "Tutti")).toHaveAttribute("aria-pressed", "true");
    await expect(description(page)).toHaveText("Tutti e sei, insieme");
    await expect(description(page)).toHaveAttribute("aria-live", "polite");
    await expect(viewButton(page, "Vedi a colonne")).toHaveCount(0);
    await expect(viewButton(page, "Vedi insieme")).toHaveCount(0);
    expect(await titles(page)).toEqual([
      "Scuola",
      "Riunione di progetto",
      "Pranzo con Chiara",
      "Laura ha un impegno",
      "Nuoto Sofia",
      "Liberi insieme",
    ]);
    const meeting = link(page, /Riunione di progetto/);
    await expect(meeting.locator(".blocco-orario__ora")).toHaveText(
      "9:30 – 11:00 · Milano",
    );
    const swim = link(page, /Nuoto Sofia/);
    await expect(swim.locator(".blocco-orario__ora")).toHaveText(
      "17:00 – 18:30",
    );
    await expect(swim.locator(".blocco-orario__viaggio")).toHaveText(
      "La porta Laura, la riprendi tu",
    );
    expect(
      await swim.locator(".pila-avatar .avatar").allTextContents(),
    ).toEqual(["S", "L", "M"]);
    await expect(swim).toHaveAttribute("href", detailHref("Nuoto Sofia", 9));
    await swim.click();
    await expect(page).toHaveURL(
      new RegExp(`${detailHref("Nuoto Sofia", 9).replace("?", "\\?")}$`),
    );
  });

  test("CA-6, CA-7: Laura sola, e il filtro resta passando dalla Settimana", async ({
    page,
    baseURL,
    week,
  }) => {
    await openDay(page, baseURL, week, { pause: false });
    await person(page, "Laura").click();
    await expect(description(page)).toHaveText("Solo Laura, insieme");
    expect(await titles(page)).toEqual([
      "Scuola",
      "Pranzo con Chiara",
      "Laura ha un impegno",
      "Nuoto Sofia",
      "Liberi insieme",
    ]);
    await expect(viewButton(page, "Vedi a colonne")).toHaveCount(0);
    await person(page, "Marco").click();
    await expect(description(page)).toHaveText("Tu e Laura, a colonne");
    await page
      .getByRole("group", { name: "Vista del calendario" })
      .getByRole("link", { name: "Settimana" })
      .click();
    await expect(page).toHaveURL(/\/calendario\?settimana=/);
    await page
      .getByRole("group", { name: "Vista del calendario" })
      .getByRole("link", { name: "Giorno" })
      .click();
    await expect(page).toHaveURL(/\/calendario\/giorno/);
    await expect(person(page, "Marco")).toHaveAttribute("aria-pressed", "true");
    await expect(person(page, "Laura")).toHaveAttribute("aria-pressed", "true");
    await expect(description(page)).toHaveText("Tu e Laura, a colonne");
  });

  test("CA-8, CA-9: due colonne, e il cambio di vista che resta", async ({
    page,
    baseURL,
    week,
  }) => {
    await openDay(page, baseURL, week, { pause: false });
    await person(page, "Marco").click();
    await person(page, "Laura").click();
    await expect(description(page)).toHaveText("Tu e Laura, a colonne");
    await expect(heads(page).locator(".giorno-persone__nome")).toHaveText([
      "Tu",
      "Laura",
    ]);
    expect(await columnOf(page, link(page, /Riunione di progetto/))).toEqual([
      "Tu",
    ]);
    const school = link(page, /Scuola/);
    expect(await columnOf(page, school)).toEqual(["Laura"]);
    await expect(school.locator(".blocco-orario__viaggio")).toHaveText(
      "Li ha portati Laura",
    );
    expect(await columnOf(page, link(page, /Pranzo con Chiara/))).toEqual([
      "Laura",
    ]);
    // «Occupato»: in the column of Laura, not a link.
    const busy = page.locator(".blocco-orario--occupato");
    await expect(busy).toHaveCount(1);
    await expect(busy).toContainText("Occupato");
    await expect(busy).toContainText("15:00 – 16:00");
    await expect(busy.locator("svg.icona")).toHaveCount(0);
    expect(await busy.evaluate((node) => node.tagName)).toBe("DIV");
    // The swim and «Liberi insieme» cross both columns.
    const swimBox = await link(page, /Nuoto Sofia/).boundingBox();
    const areaBox = await page.locator(".area-orari").boundingBox();
    expect(swimBox!.width).toBeGreaterThan(areaBox!.width * 0.9);
    const freeBox = await page.locator(".blocco-orario--insieme").boundingBox();
    expect(freeBox!.width).toBeGreaterThan(areaBox!.width * 0.9);
    await expect(
      page.locator(".blocco-orario--insieme .blocco-orario__ora"),
    ).toHaveText("Dalle 18:30, tutti e due");
    await expect(
      link(page, /Nuoto Sofia/).locator(".blocco-orario__viaggio"),
    ).toHaveText("La porta Laura, la riprendi tu");

    // «Vedi insieme», and the view stays when the day changes.
    await viewButton(page, "Vedi insieme").click();
    await expect(description(page)).toHaveText("Tu e Laura, insieme");
    await expect(viewButton(page, "Vedi a colonne")).toBeVisible();
    await page.getByRole("button", { name: "Giorno successivo" }).click();
    await expect(description(page)).toHaveText("Tu e Laura, insieme");
    // A change of the filter loses the choice.
    await person(page, "Sofia").click();
    await expect(description(page)).toHaveText("Tu, Laura e Sofia, a colonne");
  });

  test("CA-10, CA-11, CA-12, CA-13: quattro colonne, i blocchetti e cinque persone", async ({
    page,
    baseURL,
    week,
  }) => {
    await openDay(page, baseURL, week);
    for (const name of ["Marco", "Laura", "Sofia", "Tommaso"]) {
      await person(page, name).click();
    }
    await expect(description(page)).toHaveText("In quattro, insieme");
    await viewButton(page, "Vedi a colonne").click();
    await expect(description(page)).toHaveText("In quattro, a colonne");
    await expect(heads(page).locator(".giorno-persone__nome")).toHaveText([
      "Tu",
      "Laura",
      "Sofia",
      "Tommaso",
    ]);
    const columnsOf = async (title: string) => {
      const blocks = region(page).locator(".blocco-orario--giorno", {
        hasText: title,
      });
      const found: string[] = [];
      for (const block of await blocks.all()) {
        found.push(...(await columnOf(page, block)));
      }
      return found;
    };
    expect(await columnsOf("Scuola")).toEqual(["Sofia", "Tommaso"]);
    expect(await columnsOf("Nuoto Sofia")).toEqual(["Sofia"]);
    expect(await columnsOf("Liberi insieme")).toEqual(
      expect.not.arrayContaining(["Sofia"]),
    );
    expect(await columnsOf("Liberi insieme")).toEqual(
      expect.not.arrayContaining(["Tommaso"]),
    );
    const carry = (title: string, time: string) =>
      link(page, `Porta, ${title}, ${time}`);
    await expect(carry("Scuola", "8:10")).toBeVisible();
    await expect(carry("Nuoto Sofia", "17:00")).toBeVisible();
    expect(await columnOf(page, carry("Scuola", "8:10"))).toEqual(["Laura"]);
    const pickup = link(page, "Riprendi, Nuoto Sofia, 18:30");
    expect(await columnOf(page, pickup)).toEqual(["Tu"]);
    // The pill marks a moment: it takes the column, it does not share it.
    expect(await pickup.getAttribute("class")).not.toMatch(/parte-/);
    const headBox = (await heads(page).first().boundingBox())!;
    expect((await pickup.boundingBox())!.width).toBeGreaterThan(
      headBox.width * 0.8,
    );
    const swimBox = await link(page, /^Nuoto Sofia/)
      .first()
      .boundingBox();
    const pickupBox = await pickup.boundingBox();
    expect(pickupBox!.y).toBeGreaterThanOrEqual(
      swimBox!.y + swimBox!.height - 1,
    );
    const together = region(page).locator(".blocco-orario--insieme");
    expect(await together.count()).toBe(2);
    const togetherColumns: string[] = [];
    for (const block of await together.all()) {
      togetherColumns.push(...(await columnOf(page, block)));
    }
    expect(togetherColumns.sort()).toEqual(["Laura", "Tu"]);
    // The small block opens the detail of the event.
    await expect(pickup).toHaveAttribute("href", detailHref("Nuoto Sofia", 9));
    await pickup.click();
    await expect(page).toHaveURL(
      new RegExp(`${detailHref("Nuoto Sofia", 9).replace("?", "\\?")}$`),
    );
  });

  test("CA-13: cinque persone, insieme e senza il pulsante della vista", async ({
    page,
    baseURL,
    week,
  }) => {
    await openDay(page, baseURL, week);
    for (const name of ["Marco", "Laura", "Sofia", "Tommaso", "Biscotto"]) {
      await person(page, name).click();
    }
    await expect(description(page)).toHaveText("In cinque, insieme");
    await expect(viewButton(page, "Vedi a colonne")).toHaveCount(0);
    await expect(viewButton(page, "Vedi insieme")).toHaveCount(0);
  });

  test("il filtro non si schiaccia e a colonne la prima ora sta sotto la testa", async ({
    page,
    baseURL,
    week,
  }) => {
    await openDay(page, baseURL, week, { pause: false });
    const bar = (await page.getByTestId("filtro-persone").boundingBox())!;
    const dot = (await person(page, "Marco").boundingBox())!;
    expect(bar.height).toBeGreaterThanOrEqual(dot.height - 0.5);
    expect(dot.y + dot.height).toBeLessThanOrEqual(bar.y + bar.height + 0.5);
    await person(page, "Marco").click();
    await person(page, "Laura").click();
    await expect(heads(page)).toHaveCount(2);
    const underHead = () =>
      region(page).evaluate((view) => {
        const head = view
          .querySelector(".giorno-persone__testa")!
          .getBoundingClientRect();
        const label = view
          .querySelector(".colonna-ore__ora")!
          .parentElement!.children[4]!.getBoundingClientRect();
        return label.top + label.height / 2 >= head.bottom - 0.5;
      });
    // The line of 12:00 (the fifth label) is not under the sticky head.
    await expect.poll(underHead).toBe(true);
  });

  test("CA-35: né l'indirizzo né i depositi hanno persone o la vista; ricaricando tornano i valori di partenza", async ({
    page,
    baseURL,
    week,
  }) => {
    await openDay(page, baseURL, week, { pause: false });
    await person(page, "Marco").click();
    await person(page, "Laura").click();
    await viewButton(page, "Vedi insieme").click();
    const kept = await page.evaluate(() =>
      JSON.stringify([
        window.location.href,
        { ...window.localStorage },
        { ...window.sessionStorage },
      ]),
    );
    for (const id of Object.values(week.members)) {
      expect(kept).not.toContain(id);
    }
    expect(kept).not.toContain("colonne");
    expect(kept).not.toContain("insieme");
    await reopen(page, page.url());
    await waitHydrated(filter(page));
    await expect(description(page)).toHaveText("Tutti e sei, insieme");
  });
});

// ------------------------------------------------------------------- blocchi

test.describe("blocchi", () => {
  test("CA-16: il privato altrui non è un link, senza lucchetto, e i titoli non arrivano", async ({
    page,
    baseURL,
    week,
  }) => {
    const network = watchNetwork(page);
    await openDay(page, baseURL, week);
    const busy = page.locator(".blocco-orario--occupato");
    await expect(busy).toHaveCount(1);
    await expect(busy).toContainText("Laura ha un impegno");
    await expect(busy.locator("a")).toHaveCount(0);
    await expect(busy.locator("svg.icona")).toHaveCount(0);
    expect(await busy.evaluate((node) => node.tagName)).toBe("DIV");
    await person(page, "Marco").click();
    await person(page, "Laura").click();
    await expect(page.locator(".blocco-orario--occupato")).toContainText(
      "Occupato",
    );
    const bodies = await network.bodies();
    for (const secret of ["Appuntamento in banca", "Regalo per Marco"]) {
      expect(bodies, secret).not.toContain(secret);
      expect(await page.content(), secret).not.toContain(secret);
    }
  });

  test("CA-17, CA-18: «Liberi insieme» non c'è con solo Sofia; la linea di adesso non c'è il 10", async ({
    page,
    baseURL,
    week,
  }) => {
    await openDay(page, baseURL, week);
    await person(page, "Sofia").click();
    await expect(page.getByText("Liberi insieme")).toHaveCount(0);
    await reopen(page, pathOf(10));
    await expect(h1(page)).toHaveText("Giovedì 10 domani");
    await expect(page.getByTestId("linea-adesso")).toHaveCount(0);
  });

  test("CA-19: «Tutto il giorno» sta fuori dall'area delle ore", async ({
    page,
    baseURL,
    week,
  }) => {
    await openDay(page, baseURL, week, { path: pathOf(13) });
    const row = page.locator(".giorno__tutto-il-giorno");
    await expect(row).toContainText("Tutto il giorno");
    await expect(
      row.getByRole("link", { name: /Giornata al mare/ }),
    ).toBeVisible();
    // Only «Liberi insieme» is left in the area.
    await expect(
      region(page).locator(".blocco-orario:not(.blocco-orario--insieme)"),
    ).toHaveCount(0);
    expect(await region(page).locator(row).count()).toBe(0);
    await person(page, "Laura").click();
    await expect(row).toHaveCount(0);
  });

  test("CA-20: l'area apre tre ore prima di adesso e la pagina non scorre (390 × 844)", async ({
    page,
    baseURL,
    week,
  }) => {
    test.skip(!isMobile(page), "Solo telefono (390 px)");
    await page.setViewportSize({ width: 390, height: 844 });
    await openDay(page, baseURL, week);
    await expect.poll(() => firstHour(page)).toBe("12:00");
    expect(await page.evaluate(() => window.scrollY)).toBe(0);
    expect(
      await page.evaluate(
        () => document.documentElement.scrollHeight - window.innerHeight,
      ),
    ).toBeLessThanOrEqual(0);
    // The area scrolls on its own and its last hour clears the bottom bar.
    const bar = (await page.getByTestId("barra-basso").boundingBox())!;
    await region(page).evaluate((view) => {
      view.scrollTop = view.scrollHeight;
    });
    const last = (await region(page)
      .locator(".colonna-ore__ora")
      .last()
      .boundingBox())!;
    expect(last.y + last.height).toBeLessThanOrEqual(bar.y + 1);
    expect(await page.evaluate(() => window.scrollY)).toBe(0);
    // Another day: the hour of the first block.
    await reopen(page, pathOf(10));
    await expect(h1(page)).toHaveText("Giovedì 10 domani");
    // Decision of 11/12 (modifiable by Francesco): the area opens with 17:00 at
    // the top or, if the area ends first, scrolled all the way down. At 390 × 844
    // the area ends first, so it must be scrolled all the way down.
    await expect
      .poll(async () =>
        region(page).evaluate(
          (view) => view.scrollHeight - view.clientHeight - view.scrollTop,
        ),
      )
      .toBeLessThanOrEqual(1.5);
    expect(await page.evaluate(() => window.scrollY)).toBe(0);
  });

  test("CA-20: alle 16:00 la prima ora visibile è 13:00 (390 × 844)", async ({
    page,
    baseURL,
    week,
  }) => {
    test.skip(!isMobile(page), "Solo telefono (390 px)");
    await page.setViewportSize({ width: 390, height: 844 });
    await open(page, baseURL, week, {
      who: "Marco",
      path: pathOf(9),
      now: new Date("2021-06-09T14:00:00Z"),
    });
    // The first load happened at 15:58 (the clock is stopped at 16:00 after it):
    // open the page again with the clock at 16:00.
    await reopen(page, pathOf(9));
    await waitHydrated(filter(page));
    await expect.poll(() => firstHour(page)).toBe("13:00");
    expect(await page.evaluate(() => window.scrollY)).toBe(0);
  });
});

// ----------------------------------------------------------------- sovrapposti

test.describe("sovrapposti", () => {
  test("CA-21: insieme, due impegni di Marco nello stesso contorno", async ({
    page,
    baseURL,
    week,
  }) => {
    await openDay(page, baseURL, week, { path: pathOf(10), pause: false });
    await expect(
      page.getByText("Alla stessa ora", { exact: true }),
    ).toHaveCount(1);
    const group = page.getByRole("group", { name: /Alla stessa ora/ });
    await expect(group).toHaveCount(1);
    const first = group.getByRole("link", { name: /Commercialista/ });
    const second = group.getByRole("link", { name: /Calcio Tommaso/ });
    await expect(first).toBeVisible();
    await expect(second).toBeVisible();
    await expect(group.getByRole("link", { name: /Danza Sofia/ })).toHaveCount(
      0,
    );
    expect((await second.boundingBox())!.x).toBeGreaterThan(
      (await first.boundingBox())!.x + 10,
    );
    await expect(link(page, /Danza Sofia/)).toBeVisible();
    // The 9th has none.
    await page.getByRole("button", { name: "Giorno precedente" }).click();
    await expect(h1(page)).toHaveText("Mercoledì 9 oggi");
    await expect(
      page.getByText("Alla stessa ora", { exact: true }),
    ).toHaveCount(0);
  });

  test("CA-22: a colonne, nella colonna di Marco; nessuna etichetta in quella di Laura", async ({
    page,
    baseURL,
    week,
  }) => {
    await openDay(page, baseURL, week, { path: pathOf(10) });
    await person(page, "Marco").click();
    await person(page, "Laura").click();
    const group = page.getByRole("group", { name: /Alla stessa ora/ });
    await expect(group).toHaveCount(1);
    const first = group.getByRole("link", { name: /Commercialista/ });
    const second = group.getByRole("link", { name: /Calcio Tommaso/ });
    expect(await columnOf(page, first)).toEqual(["Tu"]);
    expect((await second.boundingBox())!.x).toBeGreaterThan(
      (await first.boundingBox())!.x + 10,
    );
    await expect(
      page.getByText("Alla stessa ora", { exact: true }),
    ).toHaveCount(1);
    await expect(link(page, /Danza Sofia/)).toHaveCount(0);
  });

  test("CA-23: Tommaso o Laura soli: nessun contorno", async ({
    page,
    baseURL,
    week,
  }) => {
    await openDay(page, baseURL, week, { path: pathOf(10) });
    await person(page, "Tommaso").click();
    await expect(link(page, /Calcio Tommaso/)).toBeVisible();
    await expect(
      page.getByText("Alla stessa ora", { exact: true }),
    ).toHaveCount(0);
    await person(page, "Laura").click();
    await person(page, "Tommaso").click();
    await expect(description(page)).toHaveText("Solo Laura, insieme");
    await expect(
      page.getByText("Alla stessa ora", { exact: true }),
    ).toHaveCount(0);
  });
});

// ------------------------------------------------------------------------ vuoti

test.describe("vuoti", () => {
  test("CA-24: con «Tutti» una giornata tutta libera, senza pulsante", async ({
    page,
    baseURL,
    week,
  }) => {
    await openDay(page, baseURL, week, { path: pathOf(8) });
    await expect(
      page.getByRole("heading", { name: "Una giornata tutta libera" }),
    ).toBeVisible();
    await expect(
      page.getByText(
        "Nessuno aveva impegni ieri. Se hai qualcosa in programma, aggiungilo con il + qui sopra.",
      ),
    ).toBeVisible();
    await expect(
      page.getByRole("link", { name: "Aggiungi un impegno" }),
    ).toHaveCount(0);
  });

  test("CA-25: Marco e Laura, martedì libero", async ({
    page,
    baseURL,
    week,
  }) => {
    await openDay(page, baseURL, week, { path: pathOf(8) });
    await person(page, "Marco").click();
    await person(page, "Laura").click();
    await expect(
      page.getByRole("heading", { name: "Martedì libero, per tutti e due" }),
    ).toBeVisible();
    await expect(
      page.getByText(
        "Nessun impegno per te e Laura. Sofia e Tommaso non hanno niente in programma.",
      ),
    ).toBeVisible();
    await expect(
      page.getByRole("link", { name: "Aggiungi un impegno" }),
    ).toHaveAttribute("href", `/aggiungi?giorno=${day(8)}`);
  });

  test("CA-26: Miele il 9 e Laura il 13", async ({ page, baseURL, week }) => {
    await openDay(page, baseURL, week);
    await person(page, "Miele").click();
    await expect(
      page.getByRole("heading", { name: "Mercoledì libero, per Miele" }),
    ).toBeVisible();
    await expect(
      page.getByText("Nessun impegno per Miele. Gli altri hanno 5 impegni."),
    ).toBeVisible();
    await reopen(page, pathOf(13));
    await waitHydrated(filter(page));
    await person(page, "Laura").click();
    await expect(
      page.getByRole("heading", { name: "Domenica libera, per Laura" }),
    ).toBeVisible();
    await expect(
      page.getByText("Nessun impegno per Laura. Gli altri hanno 1 impegno."),
    ).toBeVisible();
  });
});

// ------------------------------------------------------------- stati ed errori

test.describe("stati ed errori", () => {
  test("CA-27: la lettura trattenuta mostra lo scheletro", async ({
    page,
    baseURL,
    week,
  }) => {
    let release: () => void = () => {};
    const gate = new Promise<void>((resolve) => {
      release = resolve;
    });
    await page.route(READ_EVENTS, async (route) => {
      if (route.request().method() === "OPTIONS") return route.continue();
      await gate;
      await route.continue().catch(() => {});
    });
    await openDay(page, baseURL, week, { settle: false, pause: false });
    const busy = page
      .locator('[aria-busy="true"]')
      .filter({ hasText: "Caricamento in corso" });
    await expect(busy).toBeVisible();
    await expect(h1(page)).toBeVisible();
    await expect(
      page.getByRole("button", { name: "Giorno successivo" }),
    ).toBeVisible();
    await expect(page.locator("a.blocco-orario")).toHaveCount(0);
    release();
    await expect(page.locator('[aria-busy="true"]')).toHaveCount(0);
    await expect(link(page, /Scuola/)).toBeVisible();
  });

  test("CA-28: errore alla prima lettura, la pagina d'errore e «Riprova»", async ({
    page,
    baseURL,
    week,
  }) => {
    const reads = await failRoute(page, READ_EVENTS);
    await openDay(page, baseURL, week, { settle: false, pause: false });
    await expect(
      page.getByRole("heading", { name: "Questa pagina non si è caricata" }),
    ).toBeVisible();
    reads.recover();
    await page.getByRole("button", { name: "Riprova" }).click();
    await expect(link(page, /Scuola/)).toBeVisible();
  });

  test("CA-29: errore dopo una lettura, i blocchi restano e la meta dice quando", async ({
    page,
    baseURL,
    week,
  }) => {
    const reads = await failRoute(page, READ_OVERLAPS);
    reads.recover();
    await openDay(page, baseURL, week);
    await expect(link(page, /Scuola/)).toBeVisible();
    // The first read happened a little before 15:52 (the clock is stopped at
    // 15:52 after the load): read again at 15:52, then fail the next one.
    const reread = page.waitForResponse(
      (response) =>
        response.url().includes("list_event_overlaps") &&
        response.request().method() !== "OPTIONS",
    );
    await page.evaluate(() => window.dispatchEvent(new Event("online")));
    await reread;
    reads.fail();
    await page.evaluate(() => window.dispatchEvent(new Event("online")));
    await expect(
      page.getByText(
        "Non riusciamo ad aggiornare il calendario. Vedi gli impegni salvati alle 15:52.",
      ),
    ).toBeVisible();
    await expect(h1(page)).toContainText("oggi, salvato alle 15:52");
    await expect(link(page, /Scuola/)).toBeVisible();
    await expect(page.getByRole("button", { name: "Riprova" })).toBeVisible();
  });

  test("CA-30: errore di un altro giorno", async ({ page, baseURL, week }) => {
    const reads = await failRoute(page, READ_EVENTS);
    reads.recover();
    await openDay(page, baseURL, week, { pause: false });
    await expect(link(page, /Scuola/)).toBeVisible();
    reads.fail();
    await page.getByRole("button", { name: "Giorno successivo" }).click();
    await expect(
      page.getByText(
        "Non riusciamo a caricare questo giorno. Controlla la connessione e riprova.",
      ),
    ).toBeVisible();
    await expect(page.getByRole("button", { name: "Riprova" })).toBeVisible();
  });
});

// ---------------------------------------------------- computer, tastiera, isolamento

test.describe("computer e tastiera", () => {
  // A4c (#671) replaced the narrow computer page of A5 (old CA-31).
  test("A4c CA-15: a 1280 px il giorno è a colonne, «Tu» per prima; «Io» lascia solo la mia", async ({
    page,
    baseURL,
    week,
  }) => {
    test.skip(isMobile(page), "Solo computer (1280 px)");
    await page.setViewportSize({ width: 1280, height: 800 });
    await open(page, baseURL, week, {
      who: "Marco",
      path: pathOf(9),
      now: NOW,
      lens: "nest",
    });
    await expect(h1(page)).toHaveText("Mercoledì 9");
    await expect(page.getByTestId("barra-laterale")).toBeVisible();
    await expect(
      page.getByRole("main").getByRole("link", { name: "Nuovo impegno" }),
    ).toHaveCount(0);
    const heads = page.locator(".giorno-computer__testa");
    await expect(heads).toHaveCount(6);
    await expect(heads.first()).toContainText("Tu");
    await expect(
      page.getByRole("region", { name: "Le ore del giorno" }),
    ).toBeVisible();
    // The page never scrolls sideways.
    expect(
      await page.evaluate(
        () =>
          document.documentElement.scrollWidth <=
          document.documentElement.clientWidth,
      ),
    ).toBe(true);
    await chooseLens(page, "Io");
    await expect(heads).toHaveCount(1);
  });

  test("A4c: da computer il giorno apre tre ore prima di adesso e «Liberi insieme» tra adulti è un blocco solo", async ({
    page,
    baseURL,
    week,
  }) => {
    test.skip(isMobile(page), "Solo computer");
    // Wide enough for the circles of the people in a row, and low enough for
    // 12:00 to reach the top of the area.
    await page.setViewportSize({ width: 1600, height: 640 });
    await open(page, baseURL, week, {
      who: "Marco",
      path: pathOf(9),
      now: NOW,
      lens: "nest",
    });
    const area = page.getByRole("region", { name: "Le ore del giorno" });
    const columns = area.locator(".giorno-computer__colonna");
    const together = area.locator(".blocco-orario--insieme");
    await expect(columns).toHaveCount(6);
    await expect(
      area.getByRole("link", { name: /Riunione di progetto/ }),
    ).toBeVisible();
    // Rule 9: at 15:52 the area opens at 12:00, not at the first block (8:10).
    await expect
      .poll(() =>
        area.evaluate((node) => {
          const column = node.querySelector<HTMLElement>(
            ".giorno-computer__colonna",
          )!;
          return Math.round(node.scrollTop / (column.offsetHeight / 24));
        }),
      )
      .toBe(12);
    // With children and pets: one block for each adult, no names.
    await expect(together).toHaveCount(2);
    await expect(together.first()).not.toContainText("tutti e");

    // Only adults: one block across the two columns (rule 7).
    const people = page.getByRole("group", { name: "Chi vedo" });
    await people.getByRole("button", { name: "Marco" }).click();
    await people.getByRole("button", { name: "Laura" }).click();
    await expect(columns).toHaveCount(2);
    await expect(together).toHaveCount(1);
    await expect(together).toContainText("Dalle 18:30, tutti e due");
    const block = (await together.boundingBox())!;
    const mine = (await columns.first().boundingBox())!;
    const hers = (await columns.last().boundingBox())!;
    expect(Math.abs(block.x - mine.x)).toBeLessThanOrEqual(8);
    expect(
      Math.abs(block.x + block.width - (hers.x + hers.width)),
    ).toBeLessThanOrEqual(8);
  });

  test("A4c: da computer aprire il pannello e ridimensionare non spostano lo scorrimento delle ore", async ({
    page,
    baseURL,
    week,
  }) => {
    test.skip(isMobile(page), "Solo computer");
    await page.setViewportSize({ width: 1280, height: 640 });
    await open(page, baseURL, week, {
      who: "Marco",
      path: pathOf(9),
      now: NOW,
      lens: "nest",
    });
    const area = page.getByRole("region", { name: "Le ore del giorno" });
    const block = area
      .getByTestId("colonna-Sofia")
      .getByRole("link", { name: /Nuoto Sofia/ });
    await expect(block).toBeVisible();
    const top = () => area.evaluate((node) => Math.round(node.scrollTop));
    await expect.poll(top).toBeGreaterThan(0);
    // Two hours further down than where the area opened.
    await area.evaluate((node) => {
      const column = node.querySelector<HTMLElement>(
        ".giorno-computer__colonna",
      )!;
      node.scrollTop = 14 * (column.offsetHeight / 24);
    });
    const scrolled = await top();

    await block.click();
    await expect(page).toHaveURL(/impegno=/);
    await expect(block).toHaveAttribute("aria-current", "true");
    expect(await top()).toBe(scrolled);
    await page.keyboard.press("Escape");
    await expect(page).not.toHaveURL(/impegno=/);
    expect(await top()).toBe(scrolled);

    await page.setViewportSize({ width: 1600, height: 640 });
    await expect(page.getByRole("group", { name: "Chi vedo" })).toBeVisible();
    expect(await top()).toBe(scrolled);
  });

  test("A4c: da computer, dopo «Riprova» sull'errore della pagina le ore si aprono all'ora giusta", async ({
    page,
    baseURL,
    week,
  }) => {
    test.skip(isMobile(page), "Solo computer");
    await page.setViewportSize({ width: 1280, height: 640 });
    const events = await failRoute(page, READ_EVENTS);
    await open(page, baseURL, week, {
      who: "Marco",
      path: pathOf(9),
      now: NOW,
      lens: "nest",
      settle: false,
    });
    const retry = page.getByRole("button", { name: "Riprova" });
    await expect(retry).toBeVisible();
    await waitHydrated(retry);
    events.recover();
    await retry.click();
    const area = page.getByRole("region", { name: "Le ore del giorno" });
    await expect(
      area.getByRole("link", { name: /Riunione di progetto/ }),
    ).toBeVisible();
    await expect
      .poll(() =>
        area.evaluate((node) => {
          const column = node.querySelector<HTMLElement>(
            ".giorno-computer__colonna",
          )!;
          return Math.round(node.scrollTop / (column.offsetHeight / 24));
        }),
      )
      .toBe(12);
  });

  test("CA-32: con «Io» nel profilo, a 390 px «Tutti» mostra tutti i blocchi", async ({
    page,
    baseURL,
    week,
  }) => {
    test.skip(!isMobile(page), "Solo telefono (390 px)");
    await page.addInitScript(() =>
      window.sessionStorage.setItem("familynest.lens", "io"),
    );
    await openDay(page, baseURL, week);
    expect(await titles(page)).toHaveLength(6);
  });

  test("CA-34: con la sola tastiera si sceglie, si cambia vista e giorno e si apre un blocco", async ({
    page,
    baseURL,
    week,
  }) => {
    await openDay(page, baseURL, week, { pause: false });
    await person(page, "Marco").focus();
    await page.keyboard.press("Enter");
    await person(page, "Laura").focus();
    await page.keyboard.press("Enter");
    await expect(description(page)).toHaveText("Tu e Laura, a colonne");
    const switcher = viewButton(page, "Vedi insieme");
    await switcher.focus();
    await page.keyboard.press("Enter");
    await expect(description(page)).toHaveText("Tu e Laura, insieme");
    await expect(viewButton(page, "Vedi a colonne")).toBeFocused();
    await page.getByRole("button", { name: "Giorno successivo" }).focus();
    await page.keyboard.press("Enter");
    await expect(h1(page)).toHaveText("Giovedì 10 domani");
    await expect(
      page.getByRole("button", { name: "Giorno successivo" }),
    ).toBeFocused();
    await page.getByRole("button", { name: "Giorno precedente" }).focus();
    await page.keyboard.press("Enter");
    await expect(h1(page)).toHaveText("Mercoledì 9 oggi");
    await expect(link(page, /Scuola/)).toBeVisible();
    await region(page).focus();
    await page.keyboard.press("Tab");
    await expect(region(page).locator("a:focus")).toHaveCount(1);
    await link(page, /Nuoto Sofia/).focus();
    await page.keyboard.press("Enter");
    await expect(page).toHaveURL(/\/impegni\/[^?]+\?giorno=2021-06-09$/);
  });

  test("CA-34: il blocchetto «Riprendi» si apre con la tastiera", async ({
    page,
    baseURL,
    week,
  }) => {
    await openDay(page, baseURL, week);
    for (const name of ["Marco", "Laura", "Sofia", "Tommaso"]) {
      await person(page, name).focus();
      await page.keyboard.press("Enter");
    }
    await viewButton(page, "Vedi a colonne").focus();
    await page.keyboard.press("Enter");
    await expect(description(page)).toHaveText("In quattro, a colonne");
    const pickup = link(page, "Riprendi, Nuoto Sofia, 18:30");
    await pickup.focus();
    await expect(pickup).toBeFocused();
    await page.keyboard.press("Enter");
    await expect(page).toHaveURL(
      new RegExp(`${detailHref("Nuoto Sofia", 9).replace("?", "\\?")}$`),
    );
  });

  test("CA-36: Paolo del Nest B vede solo il suo", async ({
    page,
    baseURL,
    week,
  }) => {
    const { nest, cleanup } = await buildNest("Casa Verdi", [
      { name: "Paolo", kind: "adult", color: "pomodoro", account: true },
    ]);
    try {
      await createEvent(nest, "Paolo", {
        title: "Riunione condominio",
        day: day(9),
        from: "20:00",
        to: "21:00",
      });
      const network = watchNetwork(page);
      await open(page, baseURL, nest, {
        who: "Paolo",
        path: pathOf(9),
        now: NOW,
      });
      await waitHydrated(filter(page));
      const names = await filter(page)
        .getByRole("button")
        .evaluateAll((buttons) =>
          buttons.map(
            (button) =>
              button.getAttribute("aria-label") ??
              button.textContent?.trim() ??
              "",
          ),
        );
      expect(names).toEqual(["Tutti", "Paolo"]);
      await expect(description(page)).toHaveText("Solo tu, insieme");
      await expect(link(page, /Riunione condominio/)).toBeVisible();
      const everything = (await network.bodies()) + (await page.content());
      for (const secret of [
        "Marco",
        "Laura",
        "Sofia",
        "Casa Bianchi",
        "Scuola",
      ]) {
        expect(everything, secret).not.toContain(secret);
      }
      // No id of the Nest A either (household, people, events).
      const foreignIds = [
        week.householdId,
        ...Object.values(week.members),
        ...eventIds.values(),
      ];
      for (const id of foreignIds) {
        expect(everything, id).not.toContain(id);
      }
    } finally {
      await cleanup();
    }
  });
});
