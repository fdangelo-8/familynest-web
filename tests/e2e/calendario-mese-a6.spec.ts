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
import { dayArea, openComputer } from "../fixtures/calendario-computer";
import { waitHydrated } from "../fixtures/esplora";
import { open } from "../fixtures/giorno";
import {
  cell,
  cells,
  current,
  daySection,
  dayHeading,
  grid,
  selected,
} from "../fixtures/mese";
import {
  memberId,
  saveOccasion,
  setBirth,
  userOf,
} from "../fixtures/notifiche-compleanni";
import {
  throwawayConfigured,
  throwawaySkipReason,
} from "../fixtures/throwaway-user";

// Calendario · Mese (A6, #539), first part: header, filter, grid with dots and
// signs, legend, loading and errors. The data are those of §8 of the
// specification of #537 (the same Nest as the week and the day) in the week
// 7–13 June 2021 (same days of the week as 2027, but in the past: the sign-in
// of the test lives in real time and a clock in the future would make every
// token look expired), plus the data of A6: a birth date for Sofia, an
// occasion, school closures and a dinner with everyone on 26 June.
// «Adesso» is Wednesday 9 June 15:52, Rome. The grid of June goes from Monday
// 31 May to Sunday 4 July (35 days).

/** Wednesday 9 June 2021, 15:52 in Rome (CEST, UTC+2) */
const NOW = new Date("2021-06-09T13:52:00Z");
const day = (n: number) => `2021-06-${String(n).padStart(2, "0")}`;
const PATH = "/calendario/mese?mese=2021-06";

const MEMBERS: MemberSpec[] = [
  { name: "Marco", kind: "adult", color: "pomodoro", account: true },
  { name: "Laura", kind: "adult", color: "glicine", account: true },
  { name: "Sofia", kind: "child", color: "salvia" },
  { name: "Tommaso", kind: "child", color: "cobalto" },
  { name: "Biscotto", kind: "pet", color: "zafferano" },
  { name: "Miele", kind: "pet", color: "cannella" },
];
const ALL = MEMBERS.map((member) => member.name);
/** The colour class of every person, to read the dots. */
const COLOR_OF: Record<string, string> = Object.fromEntries(
  MEMBERS.map((member) => [member.color, member.name]),
);

const EVENTS: { who: string; spec: EventSpec }[] = [
  {
    who: "Marco",
    spec: {
      title: "Spesa grande",
      day: day(7),
      from: "10:00",
      to: "11:00",
      participants: ["Marco"],
    },
  },
  {
    who: "Marco",
    spec: {
      title: "Corso di inglese",
      day: day(7),
      from: "18:00",
      to: "19:00",
      participants: ["Laura"],
    },
  },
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
    who: "Marco",
    spec: {
      title: "Colloquio di lavoro",
      day: day(11),
      from: "9:00",
      to: "10:00",
      participants: ["Marco"],
      visibility: "busy",
    },
  },
  {
    who: "Laura",
    spec: {
      title: "Impegno di Laura",
      day: day(11),
      from: "15:00",
      to: "16:00",
      participants: ["Laura"],
      visibility: "busy",
    },
  },
  {
    who: "Marco",
    spec: {
      title: "Toelettatura Biscotto",
      day: day(12),
      from: "10:00",
      to: "11:00",
      participants: ["Biscotto"],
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
  {
    who: "Marco",
    spec: {
      title: "Pizza tutti insieme",
      day: day(26),
      from: "20:00",
      to: "22:00",
      participants: ALL,
    },
  },
  // 0:30 in Rome: the day of Rome whatever the time zone of the browser.
  {
    who: "Marco",
    spec: {
      title: "Sveglia presto",
      day: day(3),
      from: "0:30",
      to: "1:30",
      participants: ["Marco"],
    },
  },
  // A month of six rows with the change of the hour (29 October 2028).
  {
    who: "Marco",
    spec: {
      title: "Colazione fuori",
      day: "2028-10-29",
      from: "10:00",
      to: "11:00",
      participants: ["Marco"],
    },
  },
];

/** `save_school_closure` with the session of Marco (RLS applies). */
async function saveClosure(
  nest: CasaNest,
  input: {
    kind: "all_day" | "leaves_early";
    from: string;
    to: string;
    children: string[];
    at?: string;
  },
): Promise<void> {
  const { error } = await userOf(nest, "Marco").client.rpc(
    "save_school_closure",
    {
      p_member_ids: input.children.map((name) => memberId(nest, name)),
      p_starts_on: input.from,
      p_ends_on: input.to,
      p_kind: input.kind,
      p_reason: "Chiusura di prova",
      ...(input.at ? { p_at_time: input.at } : {}),
    },
  );
  if (error) {
    throw new Error(`Chiusura di prova non salvata (${error.code ?? "?"})`);
  }
}

/** The Nest of §8 and of A6, built once for every worker and shared (the tests only read). */
const test = base.extend<object, { june: CasaNest }>({
  june: [
    async ({}, provide) => {
      if (!throwawayConfigured()) {
        await provide(null as unknown as CasaNest);
        return;
      }
      const { nest, cleanup } = await buildNest("Casa Bianchi", MEMBERS);
      try {
        for (const { who, spec } of EVENTS) await createEvent(nest, who, spec);
        await setBirth(nest, "Sofia", "2019-06-20");
        await saveOccasion(nest, "Marco", {
          kind: "birthday",
          title: "nonna Anna",
          on: day(12),
        });
        await saveClosure(nest, {
          kind: "all_day",
          from: day(14),
          to: day(15),
          children: ["Sofia", "Tommaso"],
        });
        await saveClosure(nest, {
          kind: "all_day",
          from: day(18),
          to: day(23),
          children: ["Tommaso"],
        });
        await saveClosure(nest, {
          kind: "leaves_early",
          from: day(16),
          to: day(16),
          children: ["Sofia"],
          at: "12:00",
        });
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

// ------------------------------------------------------------------ helpers

const filter = (page: Page) => page.getByRole("group", { name: "Chi vedi" });
const person = (page: Page, name: string) =>
  filter(page).getByRole("button", { name, exact: true });
const h1 = (page: Page) => page.getByRole("heading", { level: 1 });
const dayCell = (page: Page, n: number) => cell(page, day(n));
/** The error notice of the page (the frame has its own alerts). */
const notice = (page: Page) => page.locator(".mese").getByRole("alert");
const switcher = (page: Page) =>
  page.getByRole("group", { name: "Vista del calendario" });

async function openMonth(
  page: Page,
  baseURL: string | undefined,
  nest: CasaNest,
  options: { path?: string; pause?: boolean; settle?: boolean } = {},
) {
  await open(page, baseURL, nest, {
    who: "Marco",
    path: options.path ?? PATH,
    now: NOW,
    pause: options.pause,
    settle: options.settle,
  });
  if (options.settle !== false) await waitHydrated(filter(page));
}

/** The people with a dot in a cell, in the order of the dots. */
async function dotPeople(target: Locator): Promise<string[]> {
  const classes = await target
    .locator(".griglia-mese__punto")
    .evaluateAll((els) => els.map((el) => el.className));
  return classes.map((name) => {
    const code = /membro-(\w+)/.exec(name)?.[1] ?? "";
    return COLOR_OF[code] ?? code;
  });
}

const otherDots = (target: Locator) => target.locator(".griglia-mese__altri");
const star = (target: Locator) => target.locator(".griglia-mese__stellina");
const redDot = (target: Locator) => target.locator(".griglia-mese__stessa-ora");

async function name(target: Locator): Promise<string> {
  return (await target.getAttribute("aria-label")) ?? "";
}

async function filterTo(page: Page, names: string[]) {
  for (const who of names) await person(page, who).click();
  for (const who of names) {
    await expect(person(page, who)).toHaveAttribute("aria-pressed", "true");
  }
}

// ------------------------------------------------------ testata e navigazione

test.describe("testata e navigazione", () => {
  test("CA-1: titolo, testata senza lente, griglia di 35 giorni", async ({
    page,
    baseURL,
    june,
  }) => {
    await openMonth(page, baseURL, june);
    await expect(h1(page)).toHaveText("Giugno 2021");
    await expect(h1(page).locator(".periodo__anno")).toHaveText("2021");
    if ((page.viewportSize()?.width ?? 0) < 900) {
      const header = page.getByTestId("testata");
      await expect(
        header.getByText("Calendario", { exact: true }),
      ).toBeVisible();
      await expect(header.getByRole("link", { name: "Cerca" })).toBeVisible();
      await expect(
        header.getByRole("link", { name: "Notifiche" }),
      ).toBeVisible();
      await expect(header.getByRole("group")).toHaveCount(0);
    }
    await expect(
      page.getByRole("main").getByRole("link", { name: "Oggi", exact: true }),
    ).toHaveCount(0);
    await expect(
      switcher(page).getByRole("button", { name: "Mese", pressed: true }),
    ).toBeVisible();
    await expect(cells(page)).toHaveCount(35);
    await expect(selected(page)).toHaveCount(1);
    await expect(selected(page)).toHaveAttribute(
      "aria-label",
      /^9, mercoledì 9 giugno/,
    );
    await expect(current(page)).toHaveCount(1);
    await expect(dayHeading(page)).toHaveText("Mercoledì 9");
    await expect(grid(page)).toHaveAttribute("role", "group");
    await expect(grid(page)).toHaveAccessibleName("Giugno 2021");
  });

  test("CA-2, CA-3: frecce, mese non valido", async ({
    page,
    baseURL,
    june,
  }) => {
    await openMonth(page, baseURL, june, { pause: false });
    await page.getByRole("button", { name: "Mese successivo" }).click();
    await expect(page).toHaveURL(/mese=2021-07$/);
    await expect(h1(page)).toHaveText("Luglio 2021");
    await expect(selected(page)).toHaveAttribute(
      "aria-label",
      /^1, giovedì 1 luglio/,
    );
    await page.getByRole("button", { name: "Mese precedente" }).click();
    await expect(h1(page)).toHaveText("Giugno 2021");
    await page.goto("/calendario/mese?mese=2021-13");
    // A month that is not valid is the month of today (June 2021 here).
    await expect(h1(page)).toHaveText("Giugno 2021");
    await expect(page).toHaveURL(/mese=2021-13$/);
  });

  test("CA-4: Giorno e Settimana portano al giorno scelto", async ({
    page,
    baseURL,
    june,
  }) => {
    await openMonth(page, baseURL, june, { pause: false });
    await dayCell(page, 10).click();
    await expect(dayCell(page, 10)).toHaveAttribute("aria-pressed", "true");
    await expect(
      switcher(page).getByRole("link", { name: "Giorno" }),
    ).toHaveAttribute("href", `/calendario/giorno?giorno=${day(10)}`);
    await expect(
      switcher(page).getByRole("link", { name: "Settimana" }),
    ).toHaveAttribute("href", "/calendario?settimana=2021-06-07");
  });

  test("tastiera: una sola sosta nella griglia, le frecce muovono il fuoco", async ({
    page,
    baseURL,
    june,
  }) => {
    await openMonth(page, baseURL, june, { pause: false });
    await expect(grid(page).locator('button[tabindex="0"]')).toHaveCount(1);
    await dayCell(page, 9).focus();
    await page.keyboard.press("ArrowRight");
    await expect(dayCell(page, 10)).toBeFocused();
    await page.keyboard.press("ArrowDown");
    await expect(dayCell(page, 17)).toBeFocused();
    await page.keyboard.press("Home");
    await expect(dayCell(page, 14)).toBeFocused();
    await page.keyboard.press("End");
    await expect(dayCell(page, 20)).toBeFocused();
    await page.keyboard.press("Enter");
    await expect(dayCell(page, 20)).toHaveAttribute("aria-pressed", "true");
    await expect(dayCell(page, 20)).toBeFocused();
  });
});

// ------------------------------------------------------------ puntini e filtro

test.describe("puntini e filtro", () => {
  test("CA-5: «Tutti», le persone di ogni giorno", async ({
    page,
    baseURL,
    june,
  }) => {
    await openMonth(page, baseURL, june);
    expect(await dotPeople(dayCell(page, 9))).toEqual([
      "Marco",
      "Laura",
      "Sofia",
      "Tommaso",
    ]);
    expect(await dotPeople(dayCell(page, 12))).toEqual(["Biscotto"]);
    expect(await dotPeople(dayCell(page, 8))).toEqual([]);
    const crowded = dayCell(page, 26);
    expect(await dotPeople(crowded)).toHaveLength(4);
    await expect(otherDots(crowded)).toHaveCount(1);
    expect(await name(crowded)).toContain(
      "1 impegno: tu, Laura, Sofia, Tommaso, Biscotto e Miele",
    );
    // The dots carry no id of anybody.
    expect(await page.content()).not.toContain("data-membro");
  });

  test("CA-6: il filtro scelto nella Settimana arriva nel mese", async ({
    page,
    baseURL,
    june,
  }) => {
    // «Chi vedi» in the week is of the phone shape: from 900 × 600 the week is
    // the computer page (A4c), checked by the next test.
    if ((page.viewportSize()?.width ?? 0) >= 900) {
      await page.setViewportSize({ width: 899, height: 844 });
    }
    await openMonth(page, baseURL, june, {
      path: "/calendario?settimana=2021-06-07",
      pause: false,
    });
    await filterTo(page, ["Marco", "Laura"]);
    await switcher(page).getByRole("link", { name: "Mese" }).click();
    await expect(h1(page)).toHaveText("Giugno 2021");
    await waitHydrated(filter(page));
    await expect(person(page, "Marco")).toHaveAttribute("aria-pressed", "true");
    await expect(person(page, "Laura")).toHaveAttribute("aria-pressed", "true");
    await expect(dayCell(page, 9).locator(".griglia-mese__punto")).toHaveCount(
      2,
    );
    expect(await dotPeople(dayCell(page, 9))).toEqual(["Marco", "Laura"]);
    expect(await dotPeople(dayCell(page, 12))).toEqual([]);
    expect(await dotPeople(dayCell(page, 13))).toEqual(["Marco"]);
  });

  test("CA-6: da computer il filtro di «Chi vedo» arriva nel mese", async ({
    page,
    baseURL,
    june,
  }) => {
    test.skip((page.viewportSize()?.width ?? 0) < 900, "Solo computer");
    // Wide enough for the circles of the people in a row.
    await page.setViewportSize({ width: 1600, height: 900 });
    await open(page, baseURL, june, {
      who: "Marco",
      path: "/calendario?settimana=2021-06-07",
      now: NOW,
      pause: false,
      lens: "nest",
    });
    const people = page.getByRole("group", { name: "Chi vedo" });
    for (const who of ["Marco", "Laura"]) {
      await people.getByRole("button", { name: who }).click();
      await expect(people.getByRole("button", { name: who })).toHaveAttribute(
        "aria-pressed",
        "true",
      );
    }
    await page
      .getByRole("group", { name: "Vista del calendario" })
      .getByRole("link", { name: "Mese" })
      .click();
    await expect(h1(page)).toHaveText("Giugno 2021");
    await waitHydrated(filter(page));
    await expect(person(page, "Marco")).toHaveAttribute("aria-pressed", "true");
    await expect(person(page, "Laura")).toHaveAttribute("aria-pressed", "true");
    expect(await dotPeople(dayCell(page, 9))).toEqual(["Marco", "Laura"]);
  });

  test("CA-7: con Miele solo la pizza del 26 ha un puntino", async ({
    page,
    baseURL,
    june,
  }) => {
    await openMonth(page, baseURL, june);
    await person(page, "Miele").click();
    await expect(person(page, "Miele")).toHaveAttribute("aria-pressed", "true");
    await expect(grid(page).locator(".griglia-mese__punto")).toHaveCount(1);
    expect(await dotPeople(dayCell(page, 26))).toEqual(["Miele"]);
    await expect(dayCell(page, 9)).toHaveAttribute("aria-pressed", "true");
  });
});

// ---------------------------------------------------------------------- segni

test.describe("segni", () => {
  test("CA-8: ricorrenze, niente scuola, alla stessa ora e legenda", async ({
    page,
    baseURL,
    june,
  }) => {
    await openMonth(page, baseURL, june);
    for (const n of [12, 20]) {
      await expect(star(dayCell(page, n))).toHaveCount(1);
      expect(await name(dayCell(page, n))).toMatch(/una ricorrenza/);
    }
    await expect(grid(page).locator(".griglia-mese__stellina")).toHaveCount(2);
    for (const n of [14, 15, 18, 21, 22, 23]) {
      expect(await name(dayCell(page, n)), `giorno ${n}`).toContain(
        "niente scuola",
      );
      await expect(dayCell(page, n)).toHaveClass(/griglia-mese__cella--scuola/);
    }
    for (const n of [16, 19, 20]) {
      expect(await name(dayCell(page, n)), `giorno ${n}`).not.toContain(
        "niente scuola",
      );
    }
    await expect(redDot(dayCell(page, 10))).toHaveCount(1);
    expect(await name(dayCell(page, 10))).toContain("alla stessa ora");
    await expect(redDot(dayCell(page, 9))).toHaveCount(0);
    const legend = page.getByRole("list", { name: "Segni del mese" });
    await expect(legend.getByRole("listitem")).toHaveText([
      "Ricorrenza",
      "Niente scuola",
      "Alla stessa ora",
    ]);
  });

  test("CA-9: con un filtro restano i segni che servono a organizzarsi", async ({
    page,
    baseURL,
    june,
  }) => {
    await openMonth(page, baseURL, june);
    await filterTo(page, ["Marco", "Laura"]);
    await expect(star(dayCell(page, 12))).toHaveCount(1);
    for (const n of [14, 15]) {
      expect(await name(dayCell(page, n))).toContain("niente scuola");
    }
    await expect(redDot(dayCell(page, 10))).toHaveCount(1);
    await person(page, "Marco").click();
    await expect(redDot(dayCell(page, 10))).toHaveCount(0);
    await person(page, "Laura").click();
    await person(page, "Tommaso").click();
    await expect(person(page, "Tommaso")).toHaveAttribute(
      "aria-pressed",
      "true",
    );
    await expect(redDot(dayCell(page, 10))).toHaveCount(0);
  });

  test("CA-10: «Liberi insieme» e il filtro", async ({
    page,
    baseURL,
    june,
  }) => {
    await openMonth(page, baseURL, june);
    expect(await name(dayCell(page, 9))).toContain("liberi insieme la sera");
    expect(await name(dayCell(page, 8))).not.toContain("liberi insieme");
    await person(page, "Sofia").click();
    await expect(person(page, "Sofia")).toHaveAttribute("aria-pressed", "true");
    await expect(
      grid(page).locator(".griglia-mese__cella--insieme"),
    ).toHaveCount(0);
    await person(page, "Sofia").click();
    await person(page, "Laura").click();
    await expect(person(page, "Laura")).toHaveAttribute("aria-pressed", "true");
    await expect
      .poll(async () => name(dayCell(page, 9)))
      .toContain("liberi insieme la sera");
  });

  test("CA-11: il nome completo del 10", async ({ page, baseURL, june }) => {
    await openMonth(page, baseURL, june);
    await expect(dayCell(page, 10)).toHaveAttribute(
      "aria-label",
      "10, giovedì 10 giugno, 3 impegni: tu, Sofia e Tommaso, alla stessa ora, liberi insieme la sera",
    );
  });

  test("giorni fuori mese: né puntini né segni, ma si scelgono", async ({
    page,
    baseURL,
    june,
  }) => {
    await openMonth(page, baseURL, june);
    const out = cell(page, "2021-05-31");
    await expect(out).toHaveClass(/griglia-mese__cella--fuori/);
    await expect(out.locator(".griglia-mese__punto")).toHaveCount(0);
    await out.click();
    await expect(out).toHaveAttribute("aria-pressed", "true");
    await expect(dayHeading(page)).toHaveText("Lunedì 31 maggio");
  });
});

// ------------------------------------------------------------ giorno scelto

const dayInfo = (page: Page) =>
  daySection(page).locator(".testa-giornata__meta");
const newEvent = (page: Page) =>
  daySection(page).getByRole("link", { name: "Nuovo impegno", exact: true });
const schoolNotice = (page: Page) => daySection(page).locator(".avviso");

/** Presses Tab (or Shift+Tab) until `target` has the focus, never a click. */
async function tabUntil(
  page: Page,
  target: Locator,
  key: "Tab" | "Shift+Tab" = "Tab",
) {
  await expect(target).toBeVisible();
  for (let i = 0; i < 80; i++) {
    if (await target.evaluate((el) => el === document.activeElement)) return;
    await page.keyboard.press(key);
  }
  await expect(target).toBeFocused();
}

const UUID = /[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}/gi;

test.describe("giorno scelto", () => {
  test("CA-1, CA-4: il «+» del giorno scelto", async ({
    page,
    baseURL,
    june,
  }) => {
    await openMonth(page, baseURL, june, { pause: false });
    await expect(dayHeading(page)).toHaveText("Mercoledì 9");
    await dayCell(page, 10).click();
    if ((page.viewportSize()?.width ?? 0) < 900) {
      await expect(newEvent(page)).toHaveClass(/btn-icona--pieno/);
      await expect(newEvent(page)).toHaveAttribute(
        "href",
        `/aggiungi?giorno=${day(10)}`,
      );
    } else {
      // On a computer «Nuovo impegno» is in the top bar.
      await expect(newEvent(page)).toHaveCount(0);
    }
  });

  test("CA-12, CA-18: l'informazione segue il filtro, il giorno resta", async ({
    page,
    baseURL,
    june,
  }) => {
    await openMonth(page, baseURL, june);
    await expect(dayInfo(page)).toHaveText("oggi, 5 impegni");
    await person(page, "Laura").click();
    await expect(dayInfo(page)).toHaveText("oggi, 4 impegni");
    await expect(dayCell(page, 9)).toHaveAttribute("aria-pressed", "true");
    await expect(dayHeading(page)).toHaveText("Mercoledì 9");
  });

  test("CA-13: gli impegni alla stessa ora vanno per primi", async ({
    page,
    baseURL,
    june,
  }) => {
    await openMonth(page, baseURL, june);
    await dayCell(page, 10).click();
    await expect(dayInfo(page)).toHaveText("domani, 3 impegni");
    const group = daySection(page).getByTestId("sovrapposti");
    await expect(group).toContainText("Alla stessa ora");
    await expect(group.locator(".riga-impegno__titolo")).toHaveText([
      "Commercialista",
      "Calcio Tommaso",
    ]);
    await expect(
      daySection(page).locator(".riga-impegno__titolo").nth(2),
    ).toHaveText("Danza Sofia");
    await expect(daySection(page).locator(".riga-adesso")).toHaveCount(0);
  });

  test("CA-14, CA-15: le righe delle ricorrenze, senza età", async ({
    page,
    baseURL,
    june,
  }) => {
    const net = watchNetwork(page);
    await openMonth(page, baseURL, june);
    await dayCell(page, 12).click();
    await expect(dayInfo(page)).toHaveText("una ricorrenza, 1 impegno");
    const occasion = daySection(page).locator(".riga-impegno").first();
    await expect(occasion.locator(".riga-impegno__titolo")).toHaveText(
      "Compleanno di nonna Anna",
    );
    await expect(occasion.locator(".riga-impegno__seconda")).toHaveText(
      "Ricorrenza · ogni anno",
    );
    await expect(occasion.locator(".riga-impegno__ora")).toHaveCount(0);
    await expect(
      daySection(page).getByRole("link", { name: /Compleanno/ }),
    ).toHaveCount(0);
    await expect(
      daySection(page).locator(".riga-impegno__titolo").nth(1),
    ).toHaveText("Toelettatura Biscotto");

    await dayCell(page, 20).click();
    await expect(daySection(page)).toContainText("Compleanno di Sofia");
    // The year shown on the page is 2021: neither the year of birth nor an age.
    // The ids are random hex and may hold «2019» by chance: they are removed.
    const html = (await page.locator("main").innerHTML()).replace(UUID, "");
    expect(html).not.toMatch(/\b\d+ anni\b/);
    expect(html).not.toMatch(/\b2019\b/);
    const bodies = (await net.bodies()).replace(UUID, "");
    // Positive control: the answers that carry the occasions were recorded.
    expect(bodies).toContain("nonna Anna");
    expect(bodies, "rete: età").not.toMatch(/\b\d+ anni\b/);
    expect(bodies, "rete: anno di nascita").not.toMatch(/\b2019\b/);
  });

  test("CA-16, CA-17: l'avviso del giorno senza scuola", async ({
    page,
    baseURL,
    june,
  }) => {
    await openMonth(page, baseURL, june);
    await dayCell(page, 14).click();
    await expect(dayInfo(page)).toHaveText("niente scuola");
    await expect(schoolNotice(page)).toHaveText(
      "Niente scuola per Sofia e Tommaso, anche martedì 15.",
    );
    await dayCell(page, 15).click();
    await expect(schoolNotice(page)).toHaveText(
      "Niente scuola per Sofia e Tommaso.",
    );
    await dayCell(page, 18).click();
    await expect(schoolNotice(page)).toHaveText(
      "Niente scuola per Tommaso, fino a mercoledì 23.",
    );
    await dayCell(page, 22).click();
    await expect(schoolNotice(page)).toHaveText(
      "Niente scuola per Tommaso, anche mercoledì 23.",
    );
    await dayCell(page, 16).click();
    await expect(dayHeading(page)).toHaveText("Mercoledì 16");
    await expect(schoolNotice(page)).toHaveCount(0);
  });

  test("CA-28: solo con la tastiera si cambia mese, si scelgono persone, il 10 e «Commercialista»", async ({
    page,
    baseURL,
    june,
  }) => {
    await openMonth(page, baseURL, june, { pause: false });
    const legend = page.getByRole("list", { name: "Segni del mese" });

    // Change of month: forward and back.
    await tabUntil(page, page.getByRole("button", { name: "Mese successivo" }));
    await page.keyboard.press("Enter");
    await expect(h1(page)).toHaveText("Luglio 2021");
    await expect(page).toHaveURL(/mese=2021-07$/);
    await expect(legend).toBeVisible();
    await tabUntil(
      page,
      page.getByRole("button", { name: "Mese precedente" }),
      "Shift+Tab",
    );
    await page.keyboard.press("Enter");
    await expect(h1(page)).toHaveText("Giugno 2021");
    await expect(legend).toBeVisible();

    // Choice of the people.
    for (const who of ["Marco", "Laura"]) {
      await tabUntil(page, person(page, who));
      await page.keyboard.press("Space");
      await expect(person(page, who)).toHaveAttribute("aria-pressed", "true");
    }
    await expect(dayCell(page, 9).locator(".griglia-mese__punto")).toHaveCount(
      2,
    );

    // The 10 and «Commercialista».
    await tabUntil(page, dayCell(page, 9));
    await page.keyboard.press("ArrowRight");
    await expect(dayCell(page, 10)).toBeFocused();
    await page.keyboard.press("Enter");
    await expect(dayHeading(page)).toHaveText("Giovedì 10");
    await tabUntil(
      page,
      daySection(page).getByRole("link", { name: /Commercialista/ }),
    );
    await page.keyboard.press("Enter");
    await expect(page).toHaveURL(
      new RegExp(`/impegni/[^?]+\\?giorno=${day(10)}$`),
    );
  });

  test("CA-19: «Nuoto Sofia» si apre, l'«Occupato» no", async ({
    page,
    baseURL,
    june,
  }) => {
    await openMonth(page, baseURL, june, { pause: false });
    await expect(
      daySection(page).getByRole("group", { name: /^Laura ha un impegno/ }),
    ).toHaveCount(1);
    await expect(
      daySection(page).getByRole("link", { name: /Laura ha un impegno/ }),
    ).toHaveCount(0);
    const row = daySection(page).getByRole("link", { name: /Nuoto Sofia/ });
    await expect(row).toHaveAttribute(
      "href",
      new RegExp(`^/impegni/[^?]+\\?giorno=${day(9)}$`),
    );
    await row.focus();
    await page.keyboard.press("Enter");
    await expect(page).toHaveURL(
      new RegExp(`/impegni/[^?]+\\?giorno=${day(9)}$`),
    );
  });

  test("CA-20: un giorno senza niente", async ({ page, baseURL, june }) => {
    await openMonth(page, baseURL, june, {
      path: "/calendario/mese?mese=2021-08",
    });
    await expect(dayInfo(page)).toHaveText("niente in programma");
    await expect(daySection(page).locator(".riga-impegno")).toHaveCount(0);
    await expect(schoolNotice(page)).toHaveCount(0);
    // «Nuovo impegno» stays: in the page on a phone, in the top bar otherwise.
    if ((page.viewportSize()?.width ?? 0) < 900) {
      await expect(newEvent(page)).toBeVisible();
      await expect(newEvent(page)).toHaveAttribute(
        "href",
        "/aggiungi?giorno=2021-08-01",
      );
    } else {
      await expect(
        page
          .getByTestId("barra-alto")
          .getByRole("link", { name: "Nuovo impegno", exact: true }),
      ).toBeVisible();
    }
  });
});

// ------------------------------------------- vuoto, caricamento ed errori

const READ_EVENTS = "**/rest/v1/rpc/list_calendar_events*";
const READ_SCHOOL = "**/rest/v1/rpc/list_school_days_off*";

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

test.describe("vuoto, caricamento ed errori", () => {
  test("CA-20: un mese vuoto non ha puntini né segni, ha la legenda", async ({
    page,
    baseURL,
    june,
  }) => {
    await openMonth(page, baseURL, june, {
      path: "/calendario/mese?mese=2021-08",
    });
    await expect(h1(page)).toHaveText("Agosto 2021");
    await expect(grid(page).locator(".griglia-mese__punto")).toHaveCount(0);
    await expect(grid(page).locator(".griglia-mese__stellina")).toHaveCount(0);
    await expect(grid(page).locator(".griglia-mese__stessa-ora")).toHaveCount(
      0,
    );
    await expect(
      grid(page).locator(".griglia-mese__cella--scuola"),
    ).toHaveCount(0);
    await expect(
      page.getByRole("list", { name: "Segni del mese" }),
    ).toBeVisible();
    await expect(dayHeading(page)).toHaveText("Domenica 1");
  });

  test("CA-21: durante la lettura ci sono i numeri e niente segni", async ({
    page,
    baseURL,
    june,
  }) => {
    let release: () => void = () => {};
    const gate = new Promise<void>((resolve) => {
      release = resolve;
    });
    await page.route(READ_EVENTS, async (route: Route) => {
      if (route.request().method() === "OPTIONS") return route.continue();
      await gate;
      await route.continue().catch(() => {});
    });
    await openMonth(page, baseURL, june, { settle: false, pause: false });
    await expect(h1(page)).toHaveText("Giugno 2021");
    await expect(
      page.getByRole("button", { name: "Mese successivo" }),
    ).toBeVisible();
    const numbers = grid(page).locator(
      ".griglia-mese__cella:not(.griglia-mese__cella--fuori) .griglia-mese__numero",
    );
    await expect(numbers).toHaveText(
      Array.from({ length: 30 }, (_, index) => String(index + 1)),
    );
    await expect(grid(page).locator(".griglia-mese__punto")).toHaveCount(0);
    await expect(grid(page).locator(".griglia-mese__stellina")).toHaveCount(0);
    await expect(
      page.getByRole("list", { name: "Segni del mese" }),
    ).toHaveCount(0);
    await expect(selected(page)).toHaveCount(0);
    await expect(
      page
        .locator('[aria-busy="true"]')
        .filter({ hasText: "Caricamento in corso" }),
    ).toHaveCount(1);
    // Before the reading a cell has only its number, its day and «oggi».
    await expect(dayCell(page, 9)).toHaveAttribute(
      "aria-label",
      "9, mercoledì 9 giugno, oggi",
    );
    release();
    await expect(
      page.getByRole("list", { name: "Segni del mese" }),
    ).toBeVisible();
    await expect(page.locator('[aria-busy="true"]')).toHaveCount(0);
  });

  test("errore dopo una lettura: l'avviso resta con il mese di prima", async ({
    page,
    baseURL,
    june,
  }) => {
    await openMonth(page, baseURL, june, { pause: false });
    expect(await dotPeople(dayCell(page, 9))).toHaveLength(4);
    const school = await failRoute(page, READ_SCHOOL);
    await page.evaluate(() => window.dispatchEvent(new Event("offline")));
    const alert = notice(page);
    await expect(alert).toContainText(
      /^Il mese non si aggiorna\. Vedi i giorni com'erano alle \d{1,2}:\d{2}\./,
    );
    // The grid, the signs and the legend stay as they were.
    expect(await dotPeople(dayCell(page, 9))).toHaveLength(4);
    await expect(
      page.getByRole("list", { name: "Segni del mese" }),
    ).toBeVisible();
    school.recover();
    await alert.getByRole("button", { name: "Riprova" }).click();
    await expect(notice(page)).toHaveCount(0);
    await expect(h1(page)).toBeFocused();
  });

  test("CA-22: se la prima lettura fallisce c'è l'errore di pagina con «Riprova»", async ({
    page,
    baseURL,
    june,
  }) => {
    const school = await failRoute(page, READ_SCHOOL);
    await openMonth(page, baseURL, june, { settle: false, pause: false });
    const retry = page.getByRole("button", { name: "Riprova" });
    await expect(retry).toBeVisible();
    await expect(grid(page)).toHaveCount(0);
    const text = (await page.locator("body").textContent()) ?? "";
    for (const detail of ["fake failure", "XX000", "PGRST", "Error:"]) {
      expect(text, `dettaglio tecnico: ${detail}`).not.toContain(detail);
    }
    school.recover();
    await retry.click();
    await expect(grid(page)).toBeVisible();
    await expect(h1(page)).toHaveText("Giugno 2021");
    expect(await dotPeople(dayCell(page, 9))).toHaveLength(4);
    await expect(star(dayCell(page, 12))).toHaveCount(1);
  });

  test("errore di un altro mese: l'avviso e i soli numeri", async ({
    page,
    baseURL,
    june,
  }) => {
    await openMonth(page, baseURL, june, { pause: false });
    const school = await failRoute(page, READ_SCHOOL);
    await page.getByRole("button", { name: "Mese successivo" }).click();
    await expect(h1(page)).toHaveText("Luglio 2021");
    await expect(notice(page)).toContainText(
      "Non riusciamo a caricare questo mese. Controlla la connessione e riprova.",
    );
    await expect(grid(page).locator(".griglia-mese__punto")).toHaveCount(0);
    await expect(
      page.getByRole("list", { name: "Segni del mese" }),
    ).toHaveCount(0);
    // Under the grid only the head of the day: no line of information, no rows.
    await expect(dayHeading(page)).toHaveText("Giovedì 1");
    await expect(daySection(page).locator(".testa-giornata__meta")).toHaveCount(
      0,
    );
    await expect(daySection(page).locator(".riga-impegno")).toHaveCount(0);
    school.recover();
    await notice(page).getByRole("button", { name: "Riprova" }).click();
    await expect(notice(page)).toHaveCount(0);
    await expect(
      page.getByRole("list", { name: "Segni del mese" }),
    ).toBeVisible();
  });
});

// ------------------------------------------- mese lungo e fuso orario

test.describe("mese di 42 giorni e cambio dell'ora", () => {
  // `list_event_overlaps` refuses periods over 42 days and, with rule 9, an
  // error there makes the whole month fail: a month of six rows must read.
  test("ottobre 2028 ha 42 giorni, si legge senza avviso", async ({
    page,
    baseURL,
    june,
  }) => {
    await openMonth(page, baseURL, june, {
      path: "/calendario/mese?mese=2028-10",
    });
    await expect(h1(page)).toHaveText("Ottobre 2028");
    await expect(cells(page)).toHaveCount(42);
    await expect(notice(page)).toHaveCount(0);
    await expect(
      page.getByRole("list", { name: "Segni del mese" }),
    ).toBeVisible();
    // 29 October is the Sunday of the change of the hour (a day of 25 hours).
    expect(await dotPeople(cell(page, "2028-10-29"))).toEqual(["Marco"]);
  });
});

test.describe("fuso orario del browser", () => {
  test.use({ timezoneId: "America/New_York" });

  test("un impegno alle 0:30 di Roma resta sul giorno di Roma", async ({
    page,
    baseURL,
    june,
  }) => {
    await openMonth(page, baseURL, june);
    expect(await dotPeople(dayCell(page, 3))).toEqual(["Marco"]);
    expect(await dotPeople(dayCell(page, 2))).toEqual([]);
    await dayCell(page, 3).click();
    await expect(dayHeading(page)).toHaveText("Giovedì 3");
    await expect(daySection(page)).toContainText("Sveglia presto");
    await expect(daySection(page)).toContainText("0:30");
  });
});

// ------------------------------------------------ privacy e isolamento

const OCCASION_COLUMNS = ["occurs_on", "kind", "title", "member_ids"];
const SCHOOL_COLUMNS = [
  "source",
  "starts_on",
  "ends_on",
  "member_ids",
  "closure_kind",
];

/** The keys of every row the browser got from a function of the database. */
function watchRows(page: Page, fn: string) {
  const keys = new Set<string>();
  const pending: Promise<void>[] = [];
  page.on("response", (response) => {
    if (!response.url().includes(`/rest/v1/rpc/${fn}`)) return;
    if (response.request().method() !== "POST") return;
    pending.push(
      response
        .json()
        .then((rows: unknown) => {
          if (!Array.isArray(rows)) return;
          for (const row of rows) {
            for (const key of Object.keys(row as object)) keys.add(key);
          }
        })
        .catch(() => {}),
    );
  });
  return {
    keys: async () => {
      await Promise.all(pending);
      return [...keys].sort();
    },
  };
}

test.describe("privacy: solo i campi mostrati", () => {
  test("le risposte delle due letture nuove hanno solo le colonne mostrate", async ({
    page,
    baseURL,
    june,
  }) => {
    const occasions = watchRows(page, "list_occasions");
    const school = watchRows(page, "list_school_days_off");
    const net = watchNetwork(page);
    await openMonth(page, baseURL, june);
    await expect(star(dayCell(page, 12))).toHaveCount(1);
    await expect(dayCell(page, 14)).toHaveClass(/griglia-mese__cella--scuola/);
    const occasionKeys = await occasions.keys();
    expect(occasionKeys.length).toBeGreaterThan(0);
    for (const key of occasionKeys) {
      expect(OCCASION_COLUMNS, `list_occasions: ${key}`).toContain(key);
    }
    const schoolKeys = await school.keys();
    expect(schoolKeys.length).toBeGreaterThan(0);
    for (const key of schoolKeys) {
      expect(SCHOOL_COLUMNS, `list_school_days_off: ${key}`).toContain(key);
    }
    const bodies = await net.bodies();
    for (const text of [
      '"age"',
      '"years"',
      '"period_id"',
      '"closure_id"',
      "2019-06-20",
      "Chiusura di prova",
    ]) {
      expect(bodies, `rete: ${text}`).not.toContain(text);
    }
  });

  test("CA-29: né indirizzo né storage hanno id di persone, né la rete titoli riservati", async ({
    page,
    baseURL,
    june,
  }) => {
    const net = watchNetwork(page);
    await openMonth(page, baseURL, june, { pause: false });
    await filterTo(page, ["Marco", "Laura"]);
    await dayCell(page, 12).click();
    await expect(dayHeading(page)).toHaveText("Sabato 12");
    const ids = Object.values(june.members);
    expect(ids.length).toBeGreaterThan(0);
    const stored = await page.evaluate(() =>
      JSON.stringify([{ ...localStorage }, { ...sessionStorage }]),
    );
    for (const id of ids) {
      expect(page.url(), "indirizzo").not.toContain(id);
      expect(stored, "storage").not.toContain(id);
    }
    const bodies = await net.bodies();
    for (const text of [
      "Regalo per Marco",
      "Appuntamento in banca",
      "Impegno di Laura",
      "Chiusura di prova",
    ]) {
      expect(bodies, `rete: ${text}`).not.toContain(text);
    }
  });

  test("righe mascherate: il «Solo io» di un altro non c'è, l'«Occupato» dà il puntino", async ({
    page,
    baseURL,
    june,
  }) => {
    const net = watchNetwork(page);
    await openMonth(page, baseURL, june, { pause: false });
    // 11 June: the «Occupato» of Marco and of Laura.
    expect(await dotPeople(dayCell(page, 11))).toEqual(["Marco", "Laura"]);
    // 12 June: the «Solo io» of Laura is not for Marco.
    expect(await dotPeople(dayCell(page, 12))).toEqual(["Biscotto"]);
    await dayCell(page, 12).click();
    await expect(dayHeading(page)).toHaveText("Sabato 12");
    await expect(page.getByText("Regalo per Marco")).toHaveCount(0);
    await dayCell(page, 11).click();
    await expect(dayHeading(page)).toHaveText("Venerdì 11");
    // The «Occupato» of Laura: a row without title, not a link.
    await expect(
      daySection(page).getByRole("group", { name: /^Laura ha un impegno/ }),
    ).toHaveCount(1);
    await expect(page.getByText("Impegno di Laura")).toHaveCount(0);
    const bodies = await net.bodies();
    for (const text of ["Regalo per Marco", "Impegno di Laura"]) {
      expect(bodies, `rete: ${text}`).not.toContain(text);
    }
  });
});

/**
 * The Nest of the drawing `ap1-24` (#1188): Thursday 17 has its five rows,
 * Thursday 24 the same ones plus two rows of Sofia that cross each other.
 */
const DRAWN_EVENTS: EventSpec[] = [17, 24].flatMap((n): EventSpec[] => [
  {
    title: "Scuola",
    day: day(n),
    from: "8:10",
    to: "12:30",
    participants: ["Sofia", "Tommaso"],
    escort: "Marco",
  },
  {
    title: "Commercialista",
    day: day(n),
    from: "17:00",
    to: "18:30",
    participants: ["Marco"],
  },
  {
    title: "Toelettatura di Biscotto",
    day: day(n),
    from: "17:30",
    to: "18:30",
    participants: ["Biscotto"],
    escort: "Laura",
  },
  {
    title: "Porti Tommaso a calcio",
    day: day(n),
    from: "17:40",
    to: "19:00",
    participants: ["Tommaso"],
    escort: "Marco",
  },
]);

const SOFIA_EVENTS: EventSpec[] = [
  {
    title: "Danza Sofia",
    day: day(24),
    from: "17:15",
    to: "17:50",
    participants: ["Sofia"],
  },
  {
    title: "Musica Sofia",
    day: day(24),
    from: "17:20",
    to: "17:45",
    participants: ["Sofia"],
  },
];

/**
 * The example of #1194: «Ritiro della bici» has no people (the only one left
 * the event) and Marco wrote it. Thursday 10 Laura takes it, Friday 11 she picks
 * it up (CA-5), Tuesday 15 nobody does either (CA-6).
 */
const bikeDay = (
  n: number,
  trip: Pick<EventSpec, "escort" | "pickup">,
): EventSpec[] =>
  (
    [
      ["Riunione", "17:00", "18:00", ["Marco"]],
      ["Ritiro della bici", "17:10", "17:50", []],
      ["Yoga", "17:20", "18:00", ["Laura"]],
      ["Chiamata col dentista", "17:30", "18:30", ["Marco"]],
    ] as const
  ).map(([title, from, to, participants]) => ({
    title,
    day: day(n),
    from,
    to,
    participants: [...participants],
    ...(participants.length === 0 ? trip : {}),
  }));
const BIKE_EVENTS: EventSpec[] = [
  ...bikeDay(10, { escort: "Laura" }),
  ...bikeDay(11, { pickup: "Laura" }),
  ...bikeDay(15, {}),
];
/** The days of CA-1 … CA-5: who takes (10) and who picks up (11). */
const BIKE_TRIPS = [
  { n: 10, heading: "Giovedì 10", what: "«Lo porta»" },
  { n: 11, heading: "Venerdì 11", what: "«Lo riprende» (CA-5)" },
];
const BIKE_PAIRS = [
  ["Riunione", "Chiamata col dentista"],
  ["Ritiro della bici", "Yoga"],
];

const drawnTest = test.extend<object, { drawn: CasaNest }>({
  drawn: [
    async ({}, provide) => {
      if (!throwawayConfigured()) {
        await provide(null as unknown as CasaNest);
        return;
      }
      const { nest, cleanup } = await buildNest(
        "Casa Tavola",
        MEMBERS.filter((member) => member.name !== "Miele"),
      );
      try {
        for (const spec of [...DRAWN_EVENTS, ...SOFIA_EVENTS, ...BIKE_EVENTS]) {
          await createEvent(nest, "Marco", spec);
        }
        await provide(nest);
      } finally {
        await cleanup();
      }
    },
    { scope: "worker", timeout: 240_000 },
  ],
});

const contours = (page: Page) => daySection(page).getByTestId("sovrapposti");
const titlesIn = (target: Locator) => target.locator(".riga-impegno__titolo");
const DRAWN_PAIR = ["Commercialista", "Porti Tommaso a calcio"];

test.describe("contorno «Alla stessa ora» (ap1-24)", () => {
  drawnTest(
    "CA-a, CA-b: un solo contorno e le altre righe dopo",
    async ({ page, baseURL, drawn }) => {
      await openMonth(page, baseURL, drawn);
      await dayCell(page, 17).click();
      await expect(dayHeading(page)).toHaveText("Giovedì 17");
      await expect(contours(page)).toHaveCount(1);
      await expect(contours(page)).toContainText("Alla stessa ora");
      await expect(titlesIn(contours(page))).toHaveText(DRAWN_PAIR);
      await expect(titlesIn(daySection(page))).toHaveText([
        ...DRAWN_PAIR,
        "Scuola",
        "Toelettatura di Biscotto",
        "Liberi insieme",
      ]);
    },
  );

  drawnTest(
    "CA-c: il contorno segue la persona del filtro",
    async ({ page, baseURL, drawn }) => {
      await openMonth(page, baseURL, drawn);
      await dayCell(page, 17).click();
      await expect(dayHeading(page)).toHaveText("Giovedì 17");
      await filterTo(page, ["Marco"]);
      await expect(contours(page)).toHaveCount(1);
      await expect(titlesIn(contours(page))).toHaveText(DRAWN_PAIR);
      // «Marco» off: the filter is «Tutti» again, then only one other person.
      await person(page, "Marco").click();
      const alone: [string, string[]][] = [
        ["Laura", ["Toelettatura di Biscotto", "Liberi insieme"]],
        ["Tommaso", ["Scuola", "Porti Tommaso a calcio"]],
      ];
      for (const [who, titles] of alone) {
        await filterTo(page, [who]);
        await expect(titlesIn(daySection(page))).toHaveText(titles);
        await expect(contours(page)).toHaveCount(0);
        await person(page, who).click();
      }
    },
  );

  drawnTest(
    "CA-d: persone diverse con orari che si incrociano, due contorni",
    async ({ page, baseURL, drawn }) => {
      await openMonth(page, baseURL, drawn);
      await dayCell(page, 24).click();
      await expect(dayHeading(page)).toHaveText("Giovedì 24");
      await expect(contours(page)).toHaveCount(2);
      await expect(titlesIn(contours(page).nth(0))).toHaveText(DRAWN_PAIR);
      await expect(titlesIn(contours(page).nth(1))).toHaveText([
        "Danza Sofia",
        "Musica Sofia",
      ]);
    },
  );

  // The designer (#1187): the group keeps the accessible name it has in Giorno.
  drawnTest(
    "CA-a: il gruppo ha il nome accessibile «Alla stessa ora: …»",
    async ({ page, baseURL, drawn }) => {
      await openMonth(page, baseURL, drawn);
      await dayCell(page, 17).click();
      await expect(dayHeading(page)).toHaveText("Giovedì 17");
      await expect(contours(page)).toHaveCount(1);
      await expect(
        daySection(page).getByRole("group", {
          name: `Alla stessa ora: ${DRAWN_PAIR.join(" e ")}`,
          exact: true,
        }),
      ).toHaveCount(1);
    },
  );

  // Decision 2 of #1187: the week follows the same rule, the group sits where
  // its first row is. Read through the real readers, not by hand.
  drawnTest(
    "CA-a, CA-b, CA-d in Settimana: il gruppo al posto della sua prima riga",
    async ({ page, baseURL, drawn }) => {
      // The list with everybody is the week of the phone: on the computer the
      // lens «Nest» shows the lanes, with no rows to group (A4c #671).
      test.skip(
        (page.viewportSize()?.width ?? 0) >= 900,
        "l'elenco con tutti è la settimana del telefono",
      );
      // No clicks here: the clock can run.
      await open(page, baseURL, drawn, {
        who: "Marco",
        path: "/calendario?settimana=2021-06-14",
        now: NOW,
        pause: false,
      });
      const thursday = (n: number) => page.getByTestId(`giorno-${day(n)}`);
      const events = (n: number) =>
        titlesIn(thursday(n)).filter({ hasNotText: "Liberi insieme" });

      await expect(events(17)).toHaveText([
        "Scuola",
        ...DRAWN_PAIR,
        "Toelettatura di Biscotto",
      ]);
      const first = thursday(17).getByTestId("sovrapposti");
      await expect(first).toHaveCount(1);
      await expect(titlesIn(first)).toHaveText(DRAWN_PAIR);

      await page.goto("/calendario?settimana=2021-06-21");
      await expect(events(24)).toHaveText([
        "Scuola",
        ...DRAWN_PAIR,
        "Danza Sofia",
        "Musica Sofia",
        "Toelettatura di Biscotto",
      ]);
      const groups = thursday(24).getByTestId("sovrapposti");
      await expect(groups).toHaveCount(2);
      await expect(titlesIn(groups.nth(0))).toHaveText(DRAWN_PAIR);
      await expect(titlesIn(groups.nth(1))).toHaveText([
        "Danza Sofia",
        "Musica Sofia",
      ]);
    },
  );

  drawnTest(
    "#1194 CA-1: l'autore di un impegno senza persone non unisce due contorni",
    async ({ page, baseURL, drawn }) => {
      await openMonth(page, baseURL, drawn);
      await dayCell(page, 10).click();
      await expect(dayHeading(page)).toHaveText("Giovedì 10");
      await expect(contours(page)).toHaveCount(2);
      for (const [index, pair] of BIKE_PAIRS.entries()) {
        await expect(titlesIn(contours(page).nth(index))).toHaveText(pair);
        await expect(
          daySection(page).getByRole("group", {
            name: `Alla stessa ora: ${pair.join(" e ")}`,
            exact: true,
          }),
        ).toHaveCount(1);
      }
    },
  );

  drawnTest(
    "#1194 CA-2: in Settimana gli stessi due contorni",
    async ({ page, baseURL, drawn }) => {
      test.skip(
        (page.viewportSize()?.width ?? 0) >= 900,
        "l'elenco con tutti è la settimana del telefono",
      );
      await open(page, baseURL, drawn, {
        who: "Marco",
        path: "/calendario?settimana=2021-06-07",
        now: NOW,
        pause: false,
      });
      for (const { n } of BIKE_TRIPS) {
        const column = page.getByTestId(`giorno-${day(n)}`);
        await expect(
          titlesIn(column).filter({ hasNotText: "Liberi insieme" }),
        ).toHaveText(BIKE_PAIRS.flat());
        const groups = column.getByTestId("sovrapposti");
        await expect(groups).toHaveCount(2);
        for (const [index, pair] of BIKE_PAIRS.entries()) {
          await expect(titlesIn(groups.nth(index))).toHaveText(pair);
        }
      }
    },
  );

  for (const { n, heading, what } of BIKE_TRIPS) {
    drawnTest(
      `#1194 CA-3, CA-4 con ${what}: il filtro di una persona`,
      async ({ page, baseURL, drawn }) => {
        const [marco, laura] = BIKE_PAIRS as [string[], string[]];
        await openMonth(page, baseURL, drawn);
        await dayCell(page, n).click();
        await expect(dayHeading(page)).toHaveText(heading);
        const titles = titlesIn(daySection(page)).filter({
          hasNotText: "Liberi insieme",
        });

        // CA-3: the bike stays in the list, outside the contour; no «Yoga».
        await filterTo(page, ["Marco"]);
        await expect(titles).toHaveText([...marco, "Ritiro della bici"]);
        await expect(contours(page)).toHaveCount(1);
        await expect(titlesIn(contours(page))).toHaveText(marco);

        // CA-4
        await person(page, "Marco").click();
        await filterTo(page, ["Laura"]);
        await expect(titles).toHaveText(laura);
        await expect(contours(page)).toHaveCount(1);
        await expect(titlesIn(contours(page))).toHaveText(laura);
      },
    );
  }

  drawnTest(
    "#1194 CA-5: con «Lo riprende», filtro «Tutti», gli stessi due contorni",
    async ({ page, baseURL, drawn }) => {
      await openMonth(page, baseURL, drawn);
      await dayCell(page, 11).click();
      await expect(dayHeading(page)).toHaveText("Venerdì 11");
      await expect(contours(page)).toHaveCount(2);
      for (const [index, pair] of BIKE_PAIRS.entries()) {
        await expect(titlesIn(contours(page).nth(index))).toHaveText(pair);
        await expect(
          daySection(page).getByRole("group", {
            name: `Alla stessa ora: ${pair.join(" e ")}`,
            exact: true,
          }),
        ).toHaveCount(1);
      }
    },
  );

  drawnTest(
    "#1194 CA-6, CA-7: senza chi porta né riprende, un solo contorno",
    async ({ page, baseURL, drawn }) => {
      await openMonth(page, baseURL, drawn);
      await dayCell(page, 15).click();
      await expect(dayHeading(page)).toHaveText("Martedì 15");
      await expect(contours(page)).toHaveCount(1);
      await expect(titlesIn(contours(page))).toHaveText(BIKE_PAIRS[0]!);
      await expect(
        titlesIn(daySection(page)).filter({ hasNotText: "Liberi insieme" }),
      ).toHaveText([...BIKE_PAIRS[0]!, "Ritiro della bici", "Yoga"]);
    },
  );

  // The designer (#1194): on the computer the red edge already uses the keys of
  // the database, person by person: checked with CA-3 and CA-4, day columns.
  // Since #1190 the edge is on each block in conflict, with no group contour.
  drawnTest(
    "#1194 CA-3, CA-4, CA-5 da computer: il filo rosso sui soli blocchi in conflitto",
    async ({ page, baseURL, drawn }) => {
      test.skip(
        (page.viewportSize()?.width ?? 0) < 900,
        "le colonne per persona sono il giorno da computer",
      );
      for (const { n } of BIKE_TRIPS) {
        await openComputer(page, baseURL, drawn, {
          path: `/calendario/giorno?giorno=${day(n)}`,
        });
        const column = (who: string) =>
          dayArea(page).getByTestId(`colonna-${who}`);
        // The title of the block itself: before any «…» of «alla stessa ora di».
        const block = (who: string, title: string) =>
          column(who).getByRole("link", {
            name: new RegExp(`^[^«]*${title}, `),
          });
        const edge = /(^| )blocco-orario--stessa-ora( |$)/;
        for (const [who, inConflict, outside, absent] of [
          // CA-3: the bike is in Marco's column (he wrote it), without the edge.
          [
            "Marco",
            ["Riunione", "Chiamata col dentista"],
            ["Ritiro della bici"],
            ["Yoga"],
          ],
          // CA-4
          [
            "Laura",
            ["Ritiro della bici", "Yoga"],
            [],
            ["Riunione", "Chiamata col dentista"],
          ],
        ] as const) {
          for (const title of inConflict) {
            await expect(block(who, title)).toHaveClass(edge);
          }
          for (const title of outside) {
            await expect(block(who, title)).toBeVisible();
            await expect(block(who, title)).not.toHaveClass(edge);
          }
          for (const title of absent) {
            await expect(block(who, title)).toHaveCount(0);
          }
          await expect(
            column(who).locator(".blocco-orario--stessa-ora"),
          ).toHaveCount(inConflict.length);
        }
      }
    },
  );

  drawnTest(
    "contorno, stato vuoto: un giorno senza impegni non ha contorni",
    async ({ page, baseURL, drawn }) => {
      await openMonth(page, baseURL, drawn);
      await dayCell(page, 18).click();
      await expect(dayHeading(page)).toHaveText("Venerdì 18");
      await expect(contours(page)).toHaveCount(0);
      await expect(daySection(page)).not.toContainText("Alla stessa ora");
    },
  );

  drawnTest(
    "contorno, isolamento: gli impegni di un altro Nest non fanno conflitto",
    async ({ page, baseURL, drawn }) => {
      test.setTimeout(150_000);
      const { nest: other, cleanup } = await buildNest("Casa Verdi", [
        { name: "Paolo", kind: "adult", color: "zafferano", account: true },
      ]);
      try {
        // In the middle of the two crossing events of Casa Tavola.
        await createEvent(other, "Paolo", {
          title: "Lezione di chitarra",
          day: day(17),
          from: "17:45",
          to: "18:15",
        });
        const net = watchNetwork(page);
        await open(page, baseURL, other, {
          who: "Paolo",
          path: PATH,
          now: NOW,
          pause: false,
        });
        await waitHydrated(filter(page));
        await dayCell(page, 17).click();
        await expect(dayHeading(page)).toHaveText("Giovedì 17");
        await expect(titlesIn(daySection(page))).toHaveText([
          "Lezione di chitarra",
        ]);
        await expect(contours(page)).toHaveCount(0);
        const html = await page.content();
        const bodies = await net.bodies();
        for (const text of [
          "Commercialista",
          "Porti Tommaso a calcio",
          drawn.householdId,
          ...Object.values(drawn.members),
        ]) {
          expect(html, `pagina: ${text}`).not.toContain(text);
          expect(bodies, `rete: ${text}`).not.toContain(text);
        }
      } finally {
        await cleanup();
      }
    },
  );
});

test.describe("isolamento tra Nest", () => {
  test("CA-30: Paolo del Nest B non vede nulla del Nest A", async ({
    page,
    baseURL,
    june,
  }) => {
    test.setTimeout(150_000);
    const { nest: other, cleanup } = await buildNest("Casa Verdi", [
      { name: "Paolo", kind: "adult", color: "zafferano", account: true },
    ]);
    try {
      await createEvent(other, "Paolo", {
        title: "Lezione di chitarra",
        day: day(9),
        from: "10:00",
        to: "11:00",
      });
      const net = watchNetwork(page);
      await open(page, baseURL, other, {
        who: "Paolo",
        path: PATH,
        now: NOW,
        pause: false,
      });
      await waitHydrated(filter(page));
      await expect(filter(page).getByRole("button")).toHaveCount(2);
      await expect(person(page, "Tutti")).toBeVisible();
      await expect(person(page, "Paolo")).toBeVisible();
      await expect(grid(page).locator(".griglia-mese__punto")).toHaveCount(1);
      await expect(
        dayCell(page, 9).locator(".griglia-mese__punto"),
      ).toHaveCount(1);
      await expect(grid(page).locator(".griglia-mese__stellina")).toHaveCount(
        0,
      );
      await expect(
        grid(page).locator(".griglia-mese__cella--scuola"),
      ).toHaveCount(0);

      const forbidden = [
        ...MEMBERS.map((member) => member.name),
        ...EVENTS.map((entry) => entry.spec.title).filter(
          (title) => title !== "Scuola",
        ),
        "nonna Anna",
        "Chiusura di prova",
        "Casa Bianchi",
        june.householdId,
        ...Object.values(june.members),
      ];
      const html = await page.content();
      const bodies = await net.bodies();
      for (const text of forbidden) {
        expect(html, `pagina: ${text}`).not.toContain(text);
        expect(bodies, `rete: ${text}`).not.toContain(text);
      }
    } finally {
      await cleanup();
    }
  });
});
