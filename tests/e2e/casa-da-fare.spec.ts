import AxeBuilder from "@axe-core/playwright";
import { test as plain, type Page } from "@playwright/test";
import {
  addDays,
  alertColor,
  buildNest,
  colorOf,
  column,
  CORS,
  expect,
  isMobileProject,
  pauseClock,
  romeInstant,
  SAVE_FAILED,
  setClock,
  test,
  weekdayIndex,
  weekdayName,
  type CasaNest,
  type Day,
} from "../fixtures/casa";
import { signInAs, skipReason, usersConfigured } from "../fixtures/auth";
import {
  throwawayConfigured,
  throwawaySkipReason,
} from "../fixtures/throwaway-user";
import { statusMessages } from "../fixtures/status";

// Casa · Da fare, A8 (#541): one test for the criteria of the issue that can be
// checked on a throwaway Nest (CA-1 ... CA-39). The accessibility criterion
// (CA-40) is in tests/a11y/casa-da-fare.spec.ts.
//
// The dates of the issue (Wednesday 18 November, data «cb1-10») are kept
// relative: T is the most recent Wednesday at 10:00 in Rome, so the session
// stays valid. The browser clock is set at T and stopped; the toast (5 s) and
// the wait of the rows move only with `page.clock.runFor`. Tests marked with a
// star in the issue (they write `done_at`, accepted only between 30 days ago
// and 5 minutes ahead of the real time) work with the real clock or with a T
// of the last days.

test.use({ locale: "it-IT", timezoneId: "Europe/Rome" });

const PATH = "/casa/da-fare";
const TOAST_MS = 5100;
const SETTLE_MS = 800;

/** The most recent Wednesday (not in the future) at 10:00 in Rome. */
function lastWednesday(now: Date = new Date()): Day {
  const today = new Intl.DateTimeFormat("en-CA", {
    timeZone: "Europe/Rome",
  }).format(now);
  let back = (weekdayIndex(today) - 3 + 7) % 7;
  if (back === 0 && now < romeInstant(today, 10, 0)) back = 7;
  return addDays(today, -back);
}

const T: Day = lastWednesday();
const d = (n: number): Day => addDays(T, n);
const at10 = romeInstant(T, 10, 0);

const MENSA = "Pagare la mensa";
const PARRUCCHIERE = "Prenotare il parrucchiere";
const TESSERA = "Rinnovare la tessera della biblioteca";
const IDRAULICO = "Chiamare l'idraulico";
const GITA = "Firmare il modulo della gita";
const GIACCHE = "Portare le giacche in lavanderia";

// ------------------------------------------------------------------ locators

const col = (page: Page) => column(page, "Da fare");
const titleOf = (page: Page) =>
  col(page).getByRole("heading", { level: 2, name: /^Da fare/ });
const countOf = (page: Page) => titleOf(page).locator(".titolo-gruppo__conto");
const heads = (page: Page) => col(page).locator("h3.titoletto-gruppo");
const rows = (page: Page) => col(page).getByTestId("da-fare-riga");
const rowOf = (page: Page, title: string) =>
  rows(page)
    .filter({ has: page.locator(".riga-lista__titolo", { hasText: title }) })
    .first();
const infoOf = (page: Page, title: string) =>
  rowOf(page, title).locator(".riga-lista__info");
const groupOf = (page: Page, head: string) =>
  col(page)
    .locator("section.gruppo-righe")
    .filter({ has: page.locator("h3", { hasText: head }) });
const view = (page: Page, name: "Per persona" | "Per scadenza") =>
  page
    .getByRole("group", { name: "Come vedi le cose da fare" })
    .getByRole("button", { name, exact: true });
const plus = (page: Page) =>
  col(page).getByRole("button", {
    name: "Aggiungi una cosa da fare",
    exact: true,
  });
const field = (page: Page) =>
  col(page).getByRole("textbox", {
    name: "Aggiungi una cosa da fare",
    exact: true,
  });
const tick = (page: Page, title: string) =>
  page.getByRole("checkbox", { name: `Segna come fatto: ${title}` }).first();
const untick = (page: Page, title: string) =>
  page.getByRole("checkbox", { name: `Rimetti da fare: ${title}` }).first();
const toast = (page: Page) =>
  statusMessages(page).filter({ hasText: "Fatto:" });
const live = (page: Page) => page.getByTestId("spesa-annuncio");
const empty = (page: Page) => col(page).getByTestId("da-fare-vuoto");

/** The things of the issue «Dati cb1-10», created by Marco in this order. */
async function seed(casa: CasaNest): Promise<void> {
  await casa.todo("Marco", { title: MENSA, assignee: "Laura", due: d(2) });
  await casa.todo("Marco", {
    title: PARRUCCHIERE,
    assignee: "Laura",
    forMember: "Tommaso",
    due: d(3),
  });
  await casa.todo("Marco", { title: TESSERA, assignee: "Laura" });
  await casa.todo("Marco", { title: IDRAULICO, assignee: "Marco", due: d(2) });
  await casa.todo("Marco", {
    title: GITA,
    assignee: "Marco",
    forMember: "Sofia",
    due: d(2),
  });
  await casa.todo("Marco", { title: GIACCHE });
}

/** Signs in, opens the page (clock at `time`, then stopped) and waits for the list. */
async function open(
  page: Page,
  baseURL: string | undefined,
  casa: CasaNest,
  options: { time?: Date | null; pause?: boolean; who?: string } = {},
): Promise<void> {
  const { time = at10, pause = true, who = "Marco" } = options;
  if (time) await setClock(page, time);
  await casa.signIn(page, baseURL, who);
  await page.goto(PATH);
  await expect(titleOf(page)).toBeVisible({ timeout: 20_000 });
  await expect(page.locator('[aria-busy="true"]')).toHaveCount(0);
  if (pause && time) await pauseClock(page);
}

/** Makes the requests of a method to the REST path fail with a database error. */
async function fail(
  page: Page,
  pattern: RegExp,
  method: "GET" | "POST" | "PATCH",
): Promise<void> {
  await page.route(pattern, async (route) => {
    if (route.request().method() !== method) {
      await route.continue();
      return;
    }
    await route.fulfill({
      status: 500,
      contentType: "application/json",
      headers: CORS,
      body: JSON.stringify({ code: "XX000", message: "boom internal detail" }),
    });
  });
}

// ------------------------------------------------------- access and structure

plain.describe("accesso", () => {
  plain("senza sessione /casa/da-fare porta a /accesso", async ({ page }) => {
    await page.goto(PATH);
    await expect(page).toHaveURL(/\/accesso$/);
  });

  plain(
    "l'utente C, senza Nest, viene portato su /onboarding",
    async ({ page, baseURL }) => {
      plain.skip(!usersConfigured("C"), skipReason("C"));
      await signInAs(page.context(), baseURL as string, "C");
      await page.goto(PATH);
      await expect(page).toHaveURL(/\/onboarding$/);
    },
  );
});

// ------------------------------------------------------------- per persona

test.describe("per persona", () => {
  test("CA-1, CA-2, CA-3, CA-6: gruppi, righe, testi e pallini", async ({
    page,
    baseURL,
    casa,
  }) => {
    await seed(casa);
    await open(page, baseURL, casa);
    await expect(view(page, "Per persona")).toHaveAttribute(
      "aria-pressed",
      "true",
    );
    await expect(countOf(page)).toHaveText(
      isMobileProject() ? "6" : "6 aperte",
    );
    await expect(heads(page)).toHaveText([
      "Laura · 3",
      "Marco · 2",
      "Di chi capita · 1",
    ]);
    await expect(rows(page).locator(".riga-lista__titolo")).toHaveText([
      MENSA,
      PARRUCCHIERE,
      TESSERA,
      IDRAULICO,
      GITA,
      GIACCHE,
    ]);
    const friday = weekdayName(d(2));
    const saturday = weekdayName(d(3));
    await expect(infoOf(page, MENSA)).toHaveText(`Entro ${friday}`);
    await expect(infoOf(page, PARRUCCHIERE)).toHaveText(
      `Per Tommaso · entro ${saturday}`,
    );
    await expect(infoOf(page, TESSERA)).toHaveCount(0);
    await expect(infoOf(page, IDRAULICO)).toHaveText(`Entro ${friday}`);
    await expect(infoOf(page, GITA)).toHaveText(`Per Sofia · entro ${friday}`);
    await expect(infoOf(page, GIACCHE)).toHaveText("Chi la fa la spunta");
    // Nothing is red: the deadlines are all ahead
    const red = await alertColor(page);
    for (const title of [MENSA, PARRUCCHIERE, IDRAULICO, GITA, GIACCHE]) {
      expect(await colorOf(infoOf(page, title))).not.toBe(red);
    }
    await expect(rowOf(page, MENSA).locator(".avatar")).toHaveText("L");
    await expect(rowOf(page, IDRAULICO).locator(".avatar")).toHaveText("M");
    await expect(rowOf(page, GIACCHE).locator(".avatar")).toHaveCount(0);
    await expect(rowOf(page, MENSA)).toContainText(", tocca a Laura");
  });

  test("CA-4, CA-5: «Entro sabato · chi la fa la spunta» e le scadute in rosso in cima", async ({
    page,
    baseURL,
    casa,
  }) => {
    await seed(casa);
    await casa.todo("Marco", {
      title: "Pagare il bollo",
      assignee: "Marco",
      due: d(-2),
    });
    await casa.todo("Marco", {
      title: "Rinnovare il passaporto",
      assignee: "Marco",
      due: d(-1),
    });
    await open(page, baseURL, casa);
    await expect(
      groupOf(page, "Marco · 4").getByTestId("da-fare-riga").first(),
    ).toContainText("Pagare il bollo");
    await expect(infoOf(page, "Pagare il bollo")).toHaveText(
      `Scaduta ${weekdayName(d(-2))}`,
    );
    await expect(infoOf(page, "Rinnovare il passaporto")).toHaveText(
      "Scaduta ieri",
    );
    const red = await alertColor(page);
    expect(await colorOf(infoOf(page, "Pagare il bollo"))).toBe(red);
  });

  test("CA-4: la cosa di nessuno con una data dice «Entro sabato · chi la fa la spunta»", async ({
    page,
    baseURL,
    casa,
  }) => {
    await casa.todo("Marco", { title: GIACCHE, due: d(3) });
    await open(page, baseURL, casa);
    await expect(infoOf(page, GIACCHE)).toHaveText(
      `Entro ${weekdayName(d(3))} · chi la fa la spunta`,
    );
  });

  test("CA-7: una cosa di due persone sta in tutti e due i gruppi e conta una volta", async ({
    page,
    baseURL,
    casa,
  }) => {
    await seed(casa);
    await casa.todo("Marco", {
      title: "Comprare il regalo",
      assignees: ["Laura", "Marco"],
    });
    await open(page, baseURL, casa);
    await expect(heads(page)).toHaveText([
      "Laura · 4",
      "Marco · 3",
      "Di chi capita · 1",
    ]);
    await expect(countOf(page)).toHaveText(
      isMobileProject() ? "7" : "7 aperte",
    );
  });

  test("CA-8: senza cose di Laura non c'è il suo gruppo", async ({
    page,
    baseURL,
    casa,
  }) => {
    await casa.todo("Marco", { title: MENSA });
    await casa.todo("Marco", { title: TESSERA });
    await casa.todo("Marco", { title: GIACCHE });
    await casa.todo("Marco", { title: IDRAULICO, assignee: "Marco" });
    await open(page, baseURL, casa);
    await expect(heads(page)).toHaveText(["Marco · 1", "Di chi capita · 3"]);
  });

  test("CA-9: nessun chip del filtro per persona", async ({
    page,
    baseURL,
    casa,
  }) => {
    await seed(casa);
    await open(page, baseURL, casa);
    await expect(
      page.getByRole("group", { name: "Filtra per persona" }),
    ).toHaveCount(0);
  });
});

// ------------------------------------------------------------ per scadenza

test.describe("per scadenza", () => {
  test("CA-10, CA-39: il cambio di vista tiene il fuoco, lo annuncia e salva solo la parola", async ({
    page,
    baseURL,
    casa,
  }) => {
    await seed(casa);
    await open(page, baseURL, casa);
    await view(page, "Per scadenza").click();
    await expect(view(page, "Per scadenza")).toHaveAttribute(
      "aria-pressed",
      "true",
    );
    await expect(view(page, "Per scadenza")).toBeFocused();
    await expect(live(page)).toHaveText("Per scadenza, 6 da fare");
    await expect(heads(page)).toHaveText([
      "Questa settimana · 4",
      "Più avanti · 2",
    ]);
    await expect(
      groupOf(page, "Questa settimana").locator(".riga-lista__titolo"),
    ).toHaveText([MENSA, IDRAULICO, GITA, PARRUCCHIERE]);
    await expect(
      groupOf(page, "Più avanti").locator(".riga-lista__titolo"),
    ).toHaveText([TESSERA, GIACCHE]);
    expect(await page.evaluate(() => localStorage.getItem("casa.view"))).toBe(
      "scadenza",
    );
  });

  test("CA-11: una cosa di due persone compare una volta, con tutti e due i pallini", async ({
    page,
    baseURL,
    casa,
  }) => {
    await casa.todo("Marco", {
      title: "Comprare il regalo",
      assignees: ["Laura", "Marco"],
    });
    await open(page, baseURL, casa);
    await view(page, "Per scadenza").click();
    await expect(rows(page)).toHaveCount(1);
    await expect(rows(page).first().locator(".avatar")).toHaveText(["L", "M"]);
  });

  test("CA-12: la vista resta dopo il ricaricamento, non nell'indirizzo; un contesto nuovo parte da «Per persona»", async ({
    page,
    browser,
    baseURL,
    casa,
  }) => {
    await seed(casa);
    await open(page, baseURL, casa, { pause: false });
    await view(page, "Per scadenza").click();
    await page.reload();
    await expect(titleOf(page)).toBeVisible();
    await expect(view(page, "Per scadenza")).toHaveAttribute(
      "aria-pressed",
      "true",
    );
    expect(new URL(page.url()).pathname + new URL(page.url()).search).toBe(
      PATH,
    );
    const context = await browser.newContext({ locale: "it-IT" });
    try {
      await casa.signInContext(context, baseURL, "Marco");
      const other = await context.newPage();
      await other.goto(PATH);
      await expect(titleOf(other)).toBeVisible({ timeout: 20_000 });
      await expect(view(other, "Per persona")).toHaveAttribute(
        "aria-pressed",
        "true",
      );
    } finally {
      await context.close();
    }
  });

  test("CA-18: da «Per scadenza» la cosa aggiunta va in «Più avanti»", async ({
    page,
    baseURL,
    casa,
  }) => {
    test.skip(!isMobileProject(), "Il + c'è solo sul telefono");
    await seed(casa);
    await open(page, baseURL, casa, { pause: false });
    await view(page, "Per scadenza").click();
    await plus(page).click();
    await field(page).fill("Lampadine");
    await field(page).press("Enter");
    await expect(
      groupOf(page, "Più avanti").getByText("Lampadine"),
    ).toBeVisible();
  });
});

// ------------------------------------------------------------ il + e il campo

test.describe("il + e il campo", () => {
  test.beforeEach(() => {
    test.skip(!isMobileProject(), "Il + c'è solo sul telefono (390 px)");
  });

  test("CA-13: il + apre il campo con il fuoco e cambia aria-expanded", async ({
    page,
    baseURL,
    casa,
  }) => {
    await seed(casa);
    await open(page, baseURL, casa);
    await expect(plus(page)).toHaveAttribute("aria-expanded", "false");
    await plus(page).click();
    await expect(plus(page)).toHaveAttribute("aria-expanded", "true");
    await expect(field(page)).toBeFocused();
    await expect(field(page)).toHaveAttribute(
      "placeholder",
      "Cosa c'è da fare?",
    );
  });

  test("CA-14, CA-15: Invio aggiunge in «Di chi capita», svuota e tiene il fuoco; vuoto e 81 caratteri", async ({
    page,
    baseURL,
    casa,
  }) => {
    await seed(casa);
    await open(page, baseURL, casa, { pause: false });
    await plus(page).click();
    // Empty: nothing leaves
    let writes = 0;
    await page.route(/\/rest\/v1\/todos/, async (route) => {
      if (route.request().method() === "POST") writes += 1;
      await route.continue();
    });
    await field(page).press("Enter");
    await field(page).fill("   ");
    await field(page).press("Enter");
    expect(writes).toBe(0);
    await field(page).fill("x".repeat(81));
    await expect(field(page)).toHaveValue("x".repeat(80));
    await field(page).fill("  Comprare   le lampadine ");
    await field(page).press("Enter");
    await expect(field(page)).toHaveValue("");
    await expect(field(page)).toBeFocused();
    await expect(heads(page).last()).toHaveText("Di chi capita · 2");
    await expect(
      groupOf(page, "Di chi capita").locator(".riga-lista__titolo").last(),
    ).toHaveText("Comprare le lampadine");
    await expect(countOf(page)).toHaveText("7");
    await expect
      .poll(async () => {
        const saved = (await casa.todoRows()).find(
          (row) => row.title === "Comprare le lampadine",
        );
        return saved !== undefined;
      })
      .toBe(true);
  });

  test("CA-16: Esc chiude, il fuoco torna sul +, il testo resta per la riapertura", async ({
    page,
    baseURL,
    casa,
  }) => {
    await seed(casa);
    await open(page, baseURL, casa);
    await plus(page).click();
    await field(page).fill("Lampadine");
    await field(page).press("Escape");
    await expect(field(page)).toHaveCount(0);
    await expect(plus(page)).toBeFocused();
    await expect(plus(page)).toHaveAttribute("aria-expanded", "false");
    await plus(page).click();
    await expect(field(page)).toHaveValue("Lampadine");
  });

  test("CA-17: se il server rifiuta, la riga non resta, c'è il messaggio e il testo torna nel campo", async ({
    page,
    baseURL,
    casa,
  }) => {
    await seed(casa);
    await open(page, baseURL, casa, { pause: false });
    await fail(page, /\/rest\/v1\/todos/, "POST");
    await plus(page).click();
    await field(page).fill("Lampadine");
    await field(page).press("Enter");
    await expect(page.getByText(SAVE_FAILED)).toBeVisible();
    await expect(rows(page).filter({ hasText: "Lampadine" })).toHaveCount(0);
    await expect(field(page)).toHaveValue("Lampadine");
    await page.unrouteAll({ behavior: "ignoreErrors" });
  });
});

// --------------------------------------------- spuntare e «Fatte questa settimana»

test.describe("spuntare", () => {
  test("CA-19: la casella si riempie, la riga aspetta, poi va in «Fatte questa settimana»", async ({
    page,
    baseURL,
    casa,
  }) => {
    await seed(casa);
    await open(page, baseURL, casa);
    await tick(page, IDRAULICO).click();
    await expect(untick(page, IDRAULICO)).toHaveAttribute(
      "aria-checked",
      "true",
    );
    await expect(toast(page)).toBeVisible();
    // It stays in its group while it waits
    await expect(groupOf(page, "Marco · 2")).toContainText(IDRAULICO);
    await page.clock.runFor(TOAST_MS);
    await expect(heads(page)).toHaveText([
      "Laura · 3",
      "Marco · 1",
      "Di chi capita · 1",
      "Fatte questa settimana",
    ]);
    await expect(countOf(page)).toHaveText(
      isMobileProject() ? "5" : "5 aperte",
    );
    await expect(
      groupOf(page, "Fatte questa settimana").getByTestId("da-fare-riga"),
    ).toContainText(IDRAULICO);
    await expect(infoOf(page, IDRAULICO).last()).toHaveText(
      "Fatta da te, adesso",
    );
    await expect
      .poll(async () => {
        const row = (await casa.todoRows()).find((r) => r.title === IDRAULICO);
        return row?.done_at !== null && row?.done_at !== undefined;
      })
      .toBe(true);
  });

  test("CA-23: togliere la spunta rimette la cosa nel suo gruppo", async ({
    page,
    baseURL,
    casa,
  }) => {
    await casa.todo("Marco", {
      title: IDRAULICO,
      assignee: "Marco",
      due: d(2),
      doneAt: new Date(),
    });
    await casa.todo("Marco", { title: MENSA, assignee: "Laura", due: d(2) });
    await open(page, baseURL, casa);
    await expect(
      groupOf(page, "Fatte questa settimana").getByTestId("da-fare-riga"),
    ).toContainText(IDRAULICO);
    await untick(page, IDRAULICO).click();
    await page.clock.runFor(SETTLE_MS);
    await expect(heads(page)).toHaveText(["Laura · 1", "Marco · 1"]);
    await expect
      .poll(async () => {
        const row = (await casa.todoRows()).find((r) => r.title === IDRAULICO);
        return row?.done_at ?? null;
      })
      .toBeNull();
  });

  // T1 done by Marco on Monday at 0:30, T5 at 0:40 by an adult who then left
  // the Nest (`done_by_member_id` becomes null, as the foreign key does).
  async function seedMondayDone(casa: CasaNest): Promise<void> {
    const monday = addDays(T, -2);
    await casa.todo("Marco", {
      title: MENSA,
      assignee: "Laura",
      doneAt: romeInstant(monday, 0, 30),
    });
    await casa.todo("Marco", {
      title: GITA,
      assignee: "Marco",
      forMember: "Sofia",
      doneAt: romeInstant(monday, 0, 40),
    });
    const { admin } = casa.users.Marco!;
    const { error } = await admin
      .from("todos")
      .update({ done_by_member_id: null })
      .eq("household_id", casa.householdId)
      .eq("title", GITA);
    expect(error).toBeNull();
  }

  test("CA-20: le fatte stanno in ordine, con «Fatta da te alle 0:30» e «Fatta adesso» per chi è uscito dal Nest", async ({
    page,
    baseURL,
    casa,
  }) => {
    await seedMondayDone(casa);
    const monday = addDays(T, -2);
    await open(page, baseURL, casa, {
      time: new Date(romeInstant(monday, 0, 40).getTime() + 30_000),
    });
    const done = groupOf(page, "Fatte questa settimana");
    await expect(done.locator(".riga-lista__titolo")).toHaveText([MENSA, GITA]);
    await expect(infoOf(page, MENSA)).toHaveText("Fatta da te alle 0:30");
    await expect(infoOf(page, GITA)).toHaveText("Fatta adesso");
    if (isMobileProject()) {
      await expect(rowOf(page, MENSA).locator(".avatar")).toHaveText("L");
    }
  });

  for (const [label, offset] of [
    ["martedì: «ieri»", -1],
    ["mercoledì: il giorno della settimana", 0],
  ] as const) {
    test(`CA-21: ${label}`, async ({ page, baseURL, casa }) => {
      await seedMondayDone(casa);
      const monName = weekdayName(addDays(T, -2));
      await open(page, baseURL, casa, {
        time: romeInstant(addDays(T, offset), 10, 0),
      });
      if (offset === -1) {
        await expect(infoOf(page, MENSA)).toHaveText("Fatta da te, ieri");
        await expect(infoOf(page, GITA)).toHaveText("Fatta ieri");
      } else {
        await expect(infoOf(page, MENSA)).toHaveText(`Fatta da te, ${monName}`);
        await expect(infoOf(page, GITA)).toHaveText(`Fatta ${monName}`);
      }
    });
  }

  test("CA-22: le cose fatte prima di lunedì non si leggono e non ci sono nella risposta", async ({
    page,
    baseURL,
    casa,
  }) => {
    const monday = romeInstant(addDays(T, -2), 0, 0);
    await casa.todo("Marco", {
      title: MENSA,
      assignee: "Laura",
      doneAt: new Date(monday.getTime() - 60 * 60 * 1000),
    });
    await casa.todo("Marco", { title: IDRAULICO, assignee: "Marco" });
    const bodies: string[] = [];
    page.on("response", async (response) => {
      if (response.url().includes("/rest/v1/todos")) {
        bodies.push(await response.text().catch(() => ""));
      }
    });
    await open(page, baseURL, casa);
    await expect(rows(page)).toHaveCount(1);
    await expect(page.getByText("Fatte questa settimana")).toHaveCount(0);
    expect(bodies.join("")).not.toContain(MENSA);
  });

  test("CA-24: se il server rifiuta la spunta la casella torna vuota e c'è il messaggio", async ({
    page,
    baseURL,
    casa,
  }) => {
    await seed(casa);
    await open(page, baseURL, casa, { pause: false });
    await fail(page, /\/rest\/v1\/todos/, "PATCH");
    await tick(page, MENSA).click();
    await expect(page.getByText(SAVE_FAILED)).toBeVisible();
    await expect(tick(page, MENSA)).toHaveAttribute("aria-checked", "false");
    await expect(groupOf(page, "Laura · 3")).toContainText(MENSA);
    await page.unrouteAll({ behavior: "ignoreErrors" });
  });

  test("Extra (come oggi): dopo 5 secondi il toast sparisce e la riga sta in «Fatte questa settimana», anche dopo il ricaricamento", async ({
    page,
    baseURL,
    casa,
  }) => {
    await seed(casa);
    await open(page, baseURL, casa);
    await tick(page, MENSA).click();
    await expect(toast(page)).toBeVisible();
    await page.clock.runFor(TOAST_MS);
    await expect(toast(page)).toHaveCount(0);
    const done = () =>
      groupOf(page, "Fatte questa settimana").getByTestId("da-fare-riga");
    await expect(done()).toContainText(MENSA);
    await expect
      .poll(async () => {
        const row = (await casa.todoRows()).find((r) => r.title === MENSA);
        return row?.done_at ?? null;
      })
      .not.toBeNull();
    // A paused clock freezes the timers of the new document: let it run.
    await page.clock.resume();
    await page.goto(PATH);
    await expect(titleOf(page)).toBeVisible({ timeout: 20_000 });
    await expect(done()).toContainText(MENSA);
    await expect(infoOf(page, MENSA)).toContainText("Fatta da te");
  });

  test("una cosa fatta da un altro adulto meno di un minuto fa dice «Fatta da Paolo alle …», non «Fatta adesso»", async ({
    page,
    baseURL,
    bianchi,
  }) => {
    const title = "Rinnovare il passaporto";
    // TEMPORARY (#1338): as if the test started 10 seconds after midnight.
    const today = new Intl.DateTimeFormat("en-CA", {
      timeZone: "Europe/Rome",
    }).format(new Date());
    const doneAt = new Date(romeInstant(today, 0, 0).getTime() - 10_000);
    await bianchi.todo("Paolo", { title, assignee: "Paolo", doneAt });
    await open(page, baseURL, bianchi, {
      who: "Giulia",
      time: new Date(doneAt.getTime() + 10_000),
    });
    await expect(infoOf(page, title)).toHaveText(
      /^Fatta da Paolo alle \d{1,2}:\d{2}$/,
    );
  });

  test("Extra (come oggi): «Annulla» rimette la riga al suo posto, il numero torna 6 e il database non cambia", async ({
    page,
    baseURL,
    casa,
  }) => {
    await seed(casa);
    await open(page, baseURL, casa);
    await tick(page, MENSA).click();
    await toast(page).getByRole("button", { name: "Annulla" }).click();
    await expect(toast(page)).toHaveCount(0);
    await expect(tick(page, MENSA)).toHaveAttribute("aria-checked", "false");
    await expect(groupOf(page, "Laura · 3")).toContainText(MENSA);
    await expect(countOf(page)).toHaveText(
      isMobileProject() ? "6" : "6 aperte",
    );
    // Nothing else is announced: no second toast.
    await expect(statusMessages(page).filter({ hasText: /\S/ })).toHaveCount(0);
    await expect
      .poll(async () => {
        const row = (await casa.todoRows()).find((r) => r.title === MENSA);
        return row?.done_at ?? null;
      })
      .toBeNull();
    // A paused clock freezes the timers of the new document: let it run.
    await page.clock.resume();
    await page.goto(PATH);
    await expect(titleOf(page)).toBeVisible({ timeout: 20_000 });
    await expect(groupOf(page, "Laura · 3")).toContainText(MENSA);
    await expect(page.getByText("Fatte questa settimana")).toHaveCount(0);
  });
});

// ------------------------------------------------------------ «Niente da fare»

test.describe("niente da fare", () => {
  test("CA-25: tutto fatto oggi: il riquadro, nessun numero, nessun gruppo, tre righe fatte", async ({
    page,
    baseURL,
    casa,
  }) => {
    for (const title of [MENSA, IDRAULICO, GITA]) {
      await casa.todo("Marco", { title, doneAt: new Date() });
    }
    await open(page, baseURL, casa, { time: null });
    await expect(empty(page)).toBeVisible();
    await expect(empty(page)).toContainText("Niente da fare");
    await expect(empty(page)).toContainText(
      isMobileProject()
        ? "Avete chiuso tutto. Le cose nuove si aggiungono con il + qui sopra."
        : "Avete chiuso tutto. Le cose nuove si aggiungono dal campo qui sopra.",
    );
    await expect(countOf(page)).toHaveCount(0);
    await expect(heads(page)).toHaveText(["Fatte questa settimana"]);
    await expect(rows(page)).toHaveCount(3);
    await expect(view(page, "Per persona")).toBeVisible();
    if (isMobileProject()) await expect(plus(page)).toBeVisible();
  });

  test("CA-26: nessuna cosa in tutto: il solo invito, nessuna sezione delle fatte, nessun link a /aggiungi", async ({
    page,
    baseURL,
    casa,
  }) => {
    await open(page, baseURL, casa);
    for (const name of ["Per persona", "Per scadenza"] as const) {
      await view(page, name).click();
      await expect(empty(page)).toHaveText(
        isMobileProject()
          ? "Niente da fareLe cose nuove si aggiungono con il + qui sopra."
          : "Niente da fareLe cose nuove si aggiungono dal campo qui sopra.",
      );
      await expect(empty(page)).not.toContainText("Avete chiuso tutto");
      await expect(page.getByText("Fatte questa settimana")).toHaveCount(0);
      await expect(col(page).locator('a[href^="/aggiungi"]')).toHaveCount(0);
    }
  });

  test("CA-27: con un solo adulto il testo comincia con «Hai chiuso tutto.»", async ({
    page,
    baseURL,
  }) => {
    test.skip(!throwawayConfigured(), throwawaySkipReason);
    const { nest, cleanup } = await buildNest("Casa Sola", [
      { name: "Marco", kind: "adult", color: "pomodoro", account: true },
    ]);
    try {
      await nest.todo("Marco", { title: IDRAULICO, doneAt: new Date() });
      await open(page, baseURL, nest, { time: null });
      await expect(empty(page)).toContainText("Hai chiuso tutto.");
    } finally {
      await cleanup();
    }
  });

  test("CA-28: spuntata l'ultima, compare il riquadro e il fuoco va al titolo «Da fare»", async ({
    page,
    baseURL,
    casa,
  }) => {
    await casa.todo("Marco", {
      title: IDRAULICO,
      assignee: "Marco",
      due: d(2),
    });
    await open(page, baseURL, casa);
    await tick(page, IDRAULICO).click();
    await page.clock.runFor(TOAST_MS);
    await expect(empty(page)).toBeVisible();
    await expect(titleOf(page)).toBeFocused();
  });
});

// ------------------------------------------------------------------- stati

test.describe("stati", () => {
  test("CA-29: lettura lenta: contenitore aria-busy, il + si tocca, niente «Niente da fare»", async ({
    page,
    baseURL,
    casa,
  }) => {
    test.skip(!isMobileProject(), "Il + c'è solo sul telefono (390 px)");
    await seed(casa);
    let release: () => void = () => undefined;
    const gate = new Promise<void>((resolve) => {
      release = resolve;
    });
    await page.route(/\/rest\/v1\/todos\?/, async (route) => {
      if (route.request().method() === "GET") await gate;
      await route.continue();
    });
    await casa.signIn(page, baseURL, "Marco");
    await page.goto(PATH);
    await expect(page.locator('[aria-busy="true"]').first()).toBeVisible();
    await expect(plus(page)).toBeEnabled();
    await expect(page.getByText("Niente da fare")).toHaveCount(0);
    release();
    await expect(heads(page).first()).toHaveText("Laura · 3");
  });

  test("CA-30: lettura che fallisce: errore con «Riprova», poi i gruppi (telefono); le voci di Casa restano (computer)", async ({
    page,
    baseURL,
    casa,
  }) => {
    await seed(casa);
    await fail(page, /\/rest\/v1\/todos\?/, "GET");
    await casa.signIn(page, baseURL, "Marco");
    await page.goto(PATH);
    if (isMobileProject()) {
      await expect(
        page.getByText("Questa pagina non si è caricata"),
      ).toBeVisible({
        timeout: 20_000,
      });
      await expect(
        page.getByRole("group", { name: "Sezione della casa" }),
      ).toBeVisible();
      await expect(view(page, "Per persona")).toBeVisible();
      await expect(heads(page)).toHaveCount(0);
    } else {
      await expect(
        page.getByText(
          "Non riusciamo a caricare le cose da fare. Controlla la connessione e riprova.",
        ),
      ).toBeVisible({ timeout: 20_000 });
      await expect(
        page.getByRole("navigation", { name: "Sezioni di Casa" }),
      ).toBeVisible();
    }
    await page.unrouteAll({ behavior: "ignoreErrors" });
    await page.getByRole("button", { name: "Riprova" }).click();
    await expect(heads(page).first()).toHaveText("Laura · 3");
  });

  test("CA-31: senza rete l'avviso «Sei senza rete.» e la riga «In attesa di connessione»; tornata la rete parte", async ({
    page,
    baseURL,
    casa,
  }) => {
    test.skip(!isMobileProject(), "Il + c'è solo sul telefono (390 px)");
    await seed(casa);
    await open(page, baseURL, casa, { time: null });
    await page.context().setOffline(true);
    await plus(page).click();
    await field(page).fill("Lampadine");
    await field(page).press("Enter");
    await expect(page.getByText("Sei senza rete.")).toBeVisible();
    await expect(page.getByRole("button", { name: "Riprova" })).toHaveCount(0);
    await expect(infoOf(page, "Lampadine")).toContainText(
      "Chi la fa la spunta · in attesa di connessione",
    );
    await page.context().setOffline(false);
    await expect(page.getByText("Sei senza rete.")).toHaveCount(0);
    await expect
      .poll(async () =>
        (await casa.todoRows()).some((row) => row.title === "Lampadine"),
      )
      .toBe(true);
  });

  test("CA-32: toccare il titolo porta all'indirizzo di modifica", async ({
    page,
    baseURL,
    casa,
  }) => {
    await seed(casa);
    await open(page, baseURL, casa, { pause: false });
    const id = (await casa.todoRows()).find((row) => row.title === MENSA)!.id;
    await rowOf(page, MENSA)
      .getByRole("button", { name: `Modifica: ${MENSA}` })
      .click();
    await expect(page).toHaveURL(
      new RegExp(`/aggiungi\\?tipo=da-fare&modifica=${id}`),
    );
  });
});

// ----------------------------------------------------------------- computer

test.describe("computer", () => {
  test.beforeEach(() => {
    test.skip(isMobileProject(), "Caso a 1280 px");
  });

  test("CA-33: voci di Casa a sinistra, titolo con «6 aperte», nessun +, campo sempre aperto", async ({
    page,
    baseURL,
    casa,
  }) => {
    await seed(casa);
    await open(page, baseURL, casa);
    const nav = page.getByRole("navigation", { name: "Sezioni di Casa" });
    await expect(nav.getByRole("link", { name: /^Spesa/ })).toBeVisible();
    await expect(nav.getByRole("link", { name: /^Da fare/ })).toHaveAttribute(
      "aria-current",
      "page",
    );
    await expect(nav.getByRole("link", { name: /^Da fare/ })).toContainText(
      "6 aperte",
    );
    await expect(nav.getByRole("link", { name: /^Scadenze/ })).toBeVisible();
    await expect(
      page.getByRole("group", { name: "Sezione della casa" }),
    ).toHaveCount(0);
    await expect(countOf(page)).toHaveText("6 aperte");
    await expect(plus(page)).toHaveCount(0);
    await expect(field(page)).toBeVisible();
    await expect(heads(page)).toHaveText([
      "Laura · 3",
      "Marco · 2",
      "Di chi capita · 1",
    ]);
  });

  test("CA-34: il tasto N porta il fuoco nel campo; nel campo scrive «n»", async ({
    page,
    baseURL,
    casa,
  }) => {
    await seed(casa);
    await open(page, baseURL, casa);
    await page.getByRole("heading", { level: 2, name: /^Da fare/ }).click();
    await page.keyboard.press("n");
    await expect(field(page)).toBeFocused();
    await page.keyboard.press("n");
    await expect(field(page)).toHaveValue("n");
  });

  test("CA-35: tutto fatto: la riga fatta non ha il pallino e la voce dice «Niente da fare»", async ({
    page,
    baseURL,
    casa,
  }) => {
    await casa.todo("Marco", {
      title: MENSA,
      assignee: "Laura",
      doneAt: new Date(),
    });
    await open(page, baseURL, casa, { time: null });
    await expect(rows(page)).toHaveCount(1);
    await expect(rows(page).first().locator(".avatar")).toHaveCount(0);
    await expect(
      page
        .getByRole("navigation", { name: "Sezioni di Casa" })
        .getByRole("link", { name: /^Da fare/ }),
    ).toContainText("Niente da fare");
    await expect(empty(page)).toContainText("dal campo qui sopra.");
  });
});

// -------------------------------------------------------- isolamento e privacy

test.describe("isolamento e privacy", () => {
  test("CA-36, CA-37: un altro Nest non vede né nomi né titoli né l'id; la cosa «Solo io» di Paolo resta sua", async ({
    page,
    baseURL,
    casa,
    bianchi,
  }) => {
    await seed(casa);
    await bianchi.todo("Paolo", { title: "Cosa privata di Paolo", priv: true });
    await bianchi.todo("Giulia", {
      title: "Spesa del sabato",
      assignee: "Giulia",
    });
    const bodies: string[] = [];
    page.on("response", async (response) => {
      if (response.url().includes("/rest/v1/")) {
        bodies.push(await response.text().catch(() => ""));
      }
    });
    await open(page, baseURL, bianchi, { who: "Giulia", pause: false });
    await expect(heads(page)).toHaveText(["Giulia · 1"]);
    const seen = [await page.content(), ...bodies].join("\n");
    for (const word of [
      MENSA,
      IDRAULICO,
      GITA,
      "Laura",
      "Marco",
      "Sofia",
      "Tommaso",
      casa.householdId,
    ]) {
      expect(seen).not.toContain(word);
    }
    expect(seen).not.toContain("Cosa privata di Paolo");
  });

  test("Extra (come oggi): via API Giulia non legge, non segna fatta e non cambia la cosa «Solo io» di Paolo", async ({
    bianchi,
  }) => {
    const id = await bianchi.todo("Paolo", {
      title: "Prenotare il ristorante",
      priv: true,
      assignee: "Paolo",
      due: d(1),
    });
    const giulia = bianchi.users["Giulia"]!.client;
    const read = await giulia.from("todos").select("id").eq("id", id);
    expect(read.error).toBeNull();
    expect(read.data).toHaveLength(0);
    const done = await giulia
      .from("todos")
      .update({ done_at: new Date().toISOString() }, { count: "exact" })
      .eq("id", id);
    expect(done.count ?? 0).toBe(0);
    const renamed = await giulia
      .from("todos")
      .update({ title: "Cambiata" }, { count: "exact" })
      .eq("id", id);
    expect(renamed.count ?? 0).toBe(0);
    const row = (await bianchi.todoRows()).find((r) => r.id === id);
    expect(row?.title).toBe("Prenotare il ristorante");
    expect(row?.done_at).toBeNull();
  });

  test("CA-38: la cosa «Solo io» di Marco affidata a lui è nel suo gruppo con il lucchetto e «Solo tu»", async ({
    page,
    baseURL,
    casa,
  }) => {
    await casa.todo("Marco", {
      title: "Cosa mia",
      assignee: "Marco",
      priv: true,
    });
    await open(page, baseURL, casa, { pause: false });
    await expect(groupOf(page, "Marco · 1")).toContainText("Cosa mia");
    await expect(
      rowOf(page, "Cosa mia").locator(".riga-lista__lucchetto"),
    ).toBeVisible();
    await expect(infoOf(page, "Cosa mia")).toHaveText("Solo tu");
  });
});

// ------------------------------------------------------------ accessibilità

test.describe("accessibilità", () => {
  for (const width of [390, 700, 1280]) {
    test(`CA-40: a ${width} px un solo h1 e nessuna violazione serious o critical, con il campo aperto e nello stato «Niente da fare»`, async ({
      page,
      baseURL,
      casa,
    }) => {
      test.skip(isMobileProject(), "Le tre larghezze si impostano qui");
      await page.setViewportSize({ width, height: 900 });
      await seed(casa);
      await open(page, baseURL, casa, { pause: false });
      const check = async () => {
        await expect(page.getByRole("heading", { level: 1 })).toHaveCount(1);
        const results = await new AxeBuilder({ page }).analyze();
        expect(
          results.violations.filter((v) =>
            ["serious", "critical"].includes(v.impact ?? ""),
          ),
        ).toEqual([]);
      };
      await check();
      if (width < 900) await plus(page).click();
      await expect(field(page)).toBeVisible();
      await check();
      // Everything done: «Niente da fare» with the done rows.
      const { client } = casa.users.Marco!;
      for (const row of await casa.todoRows()) {
        await client
          .from("todos")
          .update({ done_at: new Date().toISOString() })
          .eq("id", row.id);
      }
      await page.reload();
      await expect(empty(page)).toBeVisible({ timeout: 20_000 });
      await check();
    });
  }
});
