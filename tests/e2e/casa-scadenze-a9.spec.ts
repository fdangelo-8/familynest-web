import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import AxeBuilder from "@axe-core/playwright";
import type { Page } from "@playwright/test";
import {
  assigneesOf,
  confirmOf,
  hydrated,
  idsOf,
  toastWith,
} from "../fixtures/aggiungi-casa";
import { waitForAnimationsToEnd } from "../fixtures/animations";
import { dateField, pickDay } from "../fixtures/campi-data-ora";
import {
  addDays,
  alertColor,
  alerts,
  buildNest,
  busy,
  capitalise,
  colorOf,
  column,
  CORS,
  D_ANGELO,
  dateText,
  dayNumber,
  expect,
  isMobileProject,
  monthName,
  romeDay,
  setClock,
  test,
  weekdayName,
  type CasaNest,
  type Day,
} from "../fixtures/casa";
import { scanSource } from "../fixtures/i18n-scan";

// A9 (#542): «Scadenze» and the page of one deadline. One test for every
// acceptance criterion, named after it. Every test has its own throwaway Nest.
//
// Clock: the criteria that only read, or whose writes are faked or not
// date-bound, fix the browser at Wednesday 18 November 2026, 10:00 in Rome.
// «Conferma la prossima» is checked by the database against its own today, so
// those tests (CA-23, CA-24, CA-26, CA-28) keep the real clock and compute the
// dates from it.

test.use({ locale: "it-IT", timezoneId: "Europe/Rome" });

const NOW = new Date("2026-11-18T09:00:00Z");
const PATH = "/casa/scadenze";
const SAVE_FAILED =
  "Non siamo riusciti a salvare. Controlla la connessione e riprova.";
const GONE = "Questa cosa non c'è più";
const NOTE = "Si paga dall'app della banca";

const S1 = "Antiparassitario di Biscotto";
const S2 = "Bollo auto";
const S3 = "Assicurazione casa";
const S4 = "Controllo caldaia";
const S5 = "Contratto della luce";
const S6 = "Tassa rifiuti";
const S7 = "Abbonamento palestra";

// ------------------------------------------------------------------- data

type Spec = {
  title: string;
  due: Day;
  repeat?:
    | "none"
    | "monthly"
    | "every_3_months"
    | "every_6_months"
    | "yearly"
    | "every_n_days";
  days?: number;
  to?: string[];
  about?: string;
  note?: string;
  reminders?: number[];
  priv?: boolean;
};

/** `create_deadline` with the session of `who`, as the sheet does. */
async function create(
  nest: CasaNest,
  spec: Spec,
  who = "Marco",
): Promise<string> {
  const { data, error } = await nest.users[who]!.client.rpc("create_deadline", {
    p_title: spec.title,
    p_due_date: spec.due,
    p_assignee_member_ids: (spec.to ?? []).map((name) => nest.members[name]!),
    p_note: spec.note ?? null,
    p_for_member_id: spec.about ? nest.members[spec.about]! : null,
    p_is_private: spec.priv ?? false,
    p_reminder_days: spec.reminders ?? [30, 7, 1],
    p_recurrence: spec.repeat ?? "none",
    p_recurrence_interval_days: spec.days ?? null,
  });
  if (error) throw new Error("Scadenza di prova non creata");
  return data as string;
}

/** «Dati D» of the issue: S1 ... S5, in this order of creation. */
async function seedD(nest: CasaNest, s1Due: Day = "2026-11-24") {
  return {
    s1: await create(nest, {
      title: S1,
      due: s1Due,
      repeat: "monthly",
      about: "Biscotto",
    }),
    s2: await create(nest, {
      title: S2,
      due: "2026-11-30",
      repeat: "yearly",
      to: ["Marco", "Laura"],
      reminders: [7, 1],
      note: NOTE,
    }),
    s3: await create(nest, {
      title: S3,
      due: "2026-12-10",
      repeat: "yearly",
    }),
    s4: await create(nest, {
      title: S4,
      due: "2027-01-14",
      repeat: "yearly",
    }),
    s5: await create(nest, { title: S5, due: "2027-01-31" }),
  };
}

async function stored(nest: CasaNest, id: string, who = "Marco") {
  const { data, error } = await nest.users[who]!.client.from("deadlines")
    .select(
      "id, title, due_date, note, for_member_id, is_private, reminder_days, recurrence, recurrence_interval_days",
    )
    .eq("id", id)
    .maybeSingle();
  if (error) throw new Error("Lettura della scadenza di prova fallita");
  return data;
}

async function storedByTitle(nest: CasaNest, title: string) {
  const { data, error } = await nest.users["Marco"]!.client.from("deadlines")
    .select(
      "id, title, due_date, for_member_id, reminder_days, recurrence, recurrence_interval_days",
    )
    .eq("title", title);
  if (error) throw new Error("Lettura delle scadenze di prova fallita");
  return data ?? [];
}

// ------------------------------------------------------------------ dates

/** Calendar months; a missing day becomes the last of the month. */
function addMonths(day: Day, months: number): Day {
  const [y, m, d] = day.split("-").map(Number) as [number, number, number];
  const last = new Date(Date.UTC(y, m - 1 + months + 1, 0)).getUTCDate();
  return new Date(Date.UTC(y, m - 1 + months, Math.min(d, last)))
    .toISOString()
    .slice(0, 10);
}

/** «venerdì 18 dicembre», with the year when it is not the one of today. */
function longDay(today: Day, day: Day): string {
  const year =
    day.slice(0, 4) === today.slice(0, 4) ? "" : ` ${day.slice(0, 4)}`;
  return `${weekdayName(day)} ${dayNumber(day)} ${monthName(day)}${year}`;
}

const daysBetween = (from: Day, to: Day) =>
  Math.round((Date.parse(to) - Date.parse(from)) / 86_400_000);

// --------------------------------------------------------------- locators

const col = (page: Page) => column(page, "Scadenze");
const rows = (page: Page) => col(page).getByTestId("scadenza-riga");
const rowOf = (page: Page, title: string) =>
  rows(page).filter({
    has: page.locator(".riga-lista__titolo", { hasText: title }),
  });
const info = (page: Page, title: string) =>
  rowOf(page, title).locator(".riga-lista__info");
const count = (page: Page) => col(page).locator(".titolo-gruppo__conto");
const group = (page: Page, key: "overdue" | "soon" | "later") =>
  col(page).locator(`[data-group="${key}"]`);
const groupTitles = (page: Page) =>
  col(page).getByRole("heading", { level: 3 });
const newButton = (page: Page) =>
  col(page).getByRole("button", { name: "Nuova scadenza" });

const sheet = (page: Page, name = "Nuova scadenza") =>
  page.getByRole("dialog", { name, exact: true });
const what = (page: Page) =>
  sheet(page).getByLabel("Che cosa scade", { exact: true });
const when = (page: Page) => dateField(sheet(page), "Quando");
const addButton = (page: Page) =>
  sheet(page).getByRole("button", { name: "Aggiungi", exact: true });
const repeatHead = (page: Page) =>
  sheet(page).getByRole("button", { name: /^Si ripete/ });

const detail = (page: Page) => page.getByTestId("scadenza-dettaglio");
const detailRow = (page: Page, label: string) =>
  detail(page)
    .locator("li.riga-dato")
    .filter({
      has: page.locator(".riga-dato__etichetta", {
        hasText: new RegExp(`^${label}$`),
      }),
    });
const detailValue = (page: Page, label: string) =>
  detailRow(page, label).locator(".riga-dato__valore-testo");
const h1 = (page: Page) => page.getByRole("heading", { level: 1 });
const markDone = (page: Page) =>
  page.getByRole("button", { name: "Segna come sistemata", exact: true });
const box = (page: Page) => page.getByTestId("riquadro-prossima");
const boxTitle = (page: Page) => box(page).getByRole("heading");
const confirmNext = (page: Page) =>
  page.getByRole("button", { name: "Conferma la prossima", exact: true });
const footerCancel = (page: Page) =>
  page
    .getByTestId("piede-pagina")
    .getByRole("button", { name: "Annulla", exact: true });
const removeButton = (page: Page) =>
  page.getByRole("button", { name: "Elimina la scadenza", exact: true });
const modify = (page: Page) =>
  page
    .getByRole("button", { name: "Modifica", exact: true })
    .or(page.getByRole("link", { name: "Modifica", exact: true }))
    .filter({ visible: true })
    .first();

// ------------------------------------------------------------------- open

async function openList(
  page: Page,
  baseURL: string | undefined,
  nest: CasaNest,
  { who = "Marco", clock = true } = {},
) {
  if (clock) await setClock(page, NOW);
  await nest.signIn(page, baseURL, who);
  await page.goto(PATH);
  await expect(col(page)).toBeVisible({ timeout: 20_000 });
  await expect(busy(page)).toHaveCount(0, { timeout: 20_000 });
}

async function openDeadline(
  page: Page,
  baseURL: string | undefined,
  nest: CasaNest,
  id: string,
  { clock = true } = {},
) {
  if (clock) await setClock(page, NOW);
  await nest.signIn(page, baseURL, "Marco");
  await page.goto(`${PATH}/${id}`);
  await expect(detail(page)).toBeVisible({ timeout: 20_000 });
}

async function openSheet(
  page: Page,
  baseURL: string | undefined,
  nest: CasaNest,
) {
  await openList(page, baseURL, nest);
  await newButton(page).click();
  await expect(what(page)).toBeFocused();
}

/** Answers 500 to the requests whose path matches, preflight excluded. */
async function fail(page: Page, pattern: RegExp) {
  await page.route(pattern, async (route) => {
    if (route.request().method() === "OPTIONS") return route.continue();
    await route.fulfill({
      status: 500,
      contentType: "application/json",
      headers: CORS,
      body: JSON.stringify({ code: "XX000", message: "boom" }),
    });
  });
}

/** The paths of the calls to the database functions seen from now on. */
function rpcCalls(page: Page): string[] {
  const calls: string[] = [];
  page.on("request", (request) => {
    const path = new URL(request.url()).pathname;
    if (request.method() === "POST" && path.includes("/rpc/")) {
      calls.push(path.split("/rpc/")[1]!);
    }
  });
  return calls;
}

// ----------------------------------------------------------------- elenco

test.describe("elenco", () => {
  test("CA-1: «5» accanto a «Scadenze», «Entro un mese» (S1-S3) e «Più avanti» (S4, S5), senza «Scadute»", async ({
    page,
    baseURL,
    casa,
  }) => {
    await seedD(casa);
    await openList(page, baseURL, casa);
    await expect(count(page)).toHaveText("5");
    await expect(groupTitles(page)).toHaveText(["Entro un mese", "Più avanti"]);
    await expect(
      group(page, "soon").locator(".riga-lista__titolo"),
    ).toContainText([S1, S2, S3]);
    await expect(group(page, "soon").getByTestId("scadenza-riga")).toHaveCount(
      3,
    );
    await expect(
      group(page, "later").locator(".riga-lista__titolo"),
    ).toContainText([S4, S5]);
    await expect(group(page, "later").getByTestId("scadenza-riga")).toHaveCount(
      2,
    );
    await expect(group(page, "overdue")).toHaveCount(0);
  });

  test("CA-2: blocchi data e testi sotto i titoli", async ({
    page,
    baseURL,
    casa,
  }) => {
    await seedD(casa);
    await openList(page, baseURL, casa);
    await expect(rows(page)).toHaveCount(5);
    await expect(rows(page).locator(".riga-lista__data-giorno")).toHaveText([
      "mar",
      "lun",
      "gio",
      "gio",
      "dom",
    ]);
    await expect(rows(page).locator(".riga-lista__data-numero")).toHaveText([
      "24",
      "30",
      "10",
      "14",
      "31",
    ]);
    await expect(rows(page).locator(".riga-lista__info")).toHaveText([
      "Tra 6 giorni · ogni mese",
      "Tra 12 giorni · ogni anno",
      "10 dicembre · ogni anno",
      "14 gennaio 2027 · ogni anno",
      "31 gennaio 2027",
    ]);
  });

  test("CA-3: il pallino «B» solo su S1, nessuna nota nelle righe, ogni riga è un link alla sua pagina", async ({
    page,
    baseURL,
    casa,
  }) => {
    const ids = await seedD(casa);
    await openList(page, baseURL, casa);
    await expect(rows(page)).toHaveCount(5);
    await expect(rows(page).locator(".avatar")).toHaveCount(1);
    await expect(rowOf(page, S1).locator(".avatar")).toHaveText("B");
    await expect(rowOf(page, S1)).toContainText(", riguarda Biscotto");
    await expect(col(page)).not.toContainText(NOTE);
    const expected = [ids.s1, ids.s2, ids.s3, ids.s4, ids.s5];
    for (const [index, id] of expected.entries()) {
      await expect(rows(page).nth(index)).toHaveAttribute(
        "href",
        `${PATH}/${id}`,
      );
    }
    await expect(col(page).getByRole("link")).toHaveCount(5);
  });

  test("CA-4: «Oggi», «Domani», «Tra 14 giorni», poi la data; il 19 dicembre è «Più avanti»", async ({
    page,
    baseURL,
    casa,
  }) => {
    const cases: [Day, string][] = [
      ["2026-11-18", "Oggi"],
      ["2026-11-19", "Domani"],
      ["2026-12-02", "Tra 14 giorni"],
      ["2026-12-03", "3 dicembre"],
      ["2026-12-18", "18 dicembre"],
      ["2026-12-19", "19 dicembre"],
    ];
    for (const [due] of cases) await create(casa, { title: due, due });
    await openList(page, baseURL, casa);
    await expect(rows(page).locator(".riga-lista__info")).toHaveText(
      cases.map(([, text]) => text),
    );
    await expect(group(page, "soon").getByTestId("scadenza-riga")).toHaveCount(
      5,
    );
    await expect(group(page, "later").locator(".riga-lista__info")).toHaveText([
      "19 dicembre",
    ]);
  });

  test("CA-5: «Scadute» per prime e in rosso, «7» accanto al titolo, nessun altro rosso", async ({
    page,
    baseURL,
    casa,
  }) => {
    await seedD(casa);
    await create(casa, {
      title: S6,
      due: "2026-11-10",
      repeat: "every_3_months",
    });
    await create(casa, { title: S7, due: "2026-11-17" });
    await openList(page, baseURL, casa);
    await expect(groupTitles(page).first()).toHaveText("Scadute");
    await expect(count(page)).toHaveText("7");
    await expect(info(page, S6)).toHaveText(
      "Scaduta da 8 giorni · ogni 3 mesi",
    );
    await expect(info(page, S7)).toHaveText("Scaduta ieri");
    const red = await alertColor(page);
    for (const title of [S6, S7]) {
      expect(await colorOf(info(page, title).locator("span").first())).toBe(
        red,
      );
    }
    for (const title of [S1, S2, S3, S4, S5]) {
      for (const span of await info(page, title).locator("span").all()) {
        expect(await colorOf(span)).not.toBe(red);
      }
    }
    // The repetition of an overdue one stays grey
    expect(await colorOf(info(page, S6).locator("span").last())).not.toBe(red);
  });

  test("CA-6: a pari data la prima creata sta sopra; la «Solo io» ha il lucchetto e «solo tu»", async ({
    page,
    baseURL,
    casa,
  }) => {
    await create(casa, { title: "Creata per prima", due: "2026-12-01" });
    await create(casa, { title: "Creata per seconda", due: "2026-12-01" });
    await create(casa, {
      title: "Rinnovo passaporto",
      due: "2026-11-30",
      priv: true,
    });
    await openList(page, baseURL, casa);
    await expect(rows(page).locator(".riga-lista__titolo")).toHaveText([
      "Rinnovo passaporto",
      "Creata per prima",
      "Creata per seconda",
    ]);
    await expect(info(page, "Rinnovo passaporto")).toHaveText(
      "Tra 12 giorni · solo tu",
    );
    await expect(
      rowOf(page, "Rinnovo passaporto").getByTestId("lucchetto"),
    ).toBeVisible();
    await expect(
      rowOf(page, "Creata per prima").getByTestId("lucchetto"),
    ).toHaveCount(0);
  });

  test("CA-7: niente «Sistemate quest'anno», chip per persona, «urgente» né «Gli anni scorsi»", async ({
    page,
    baseURL,
    casa,
  }) => {
    await seedD(casa);
    await openList(page, baseURL, casa);
    await expect(rows(page)).toHaveCount(5);
    const main = page.getByRole("main");
    await expect(main).not.toContainText("Sistemate quest'anno");
    await expect(main).not.toContainText(/urgent[ei]/i);
    await expect(main).not.toContainText("Gli anni scorsi");
    await expect(
      main.getByRole("group", { name: "Filtra per persona" }),
    ).toHaveCount(0);
    await expect(col(page).getByRole("button")).toHaveCount(1);
  });

  test("CA-8: il + apre il foglio col fuoco in «Che cosa scade»; dopo Esc il fuoco è sul +", async ({
    page,
    baseURL,
    casa,
  }) => {
    test.skip(!isMobileProject(), "Il + c'è solo sul telefono (390 px)");
    await seedD(casa);
    await openList(page, baseURL, casa);
    await expect(newButton(page)).toHaveClass(/btn-icona--pieno/);
    await newButton(page).click();
    await expect(what(page)).toBeFocused();
    await page.keyboard.press("Escape");
    await expect(sheet(page)).toHaveCount(0);
    await expect(newButton(page)).toBeFocused();
  });

  test("CA-9: Nest senza scadenze: «Nessuna scadenza», nessun numero, il +, nessun link ad Aggiungi", async ({
    page,
    baseURL,
    casa,
  }) => {
    await openList(page, baseURL, casa);
    await expect(
      col(page).getByText("Nessuna scadenza", { exact: true }),
    ).toBeVisible();
    await expect(
      col(page).getByText(
        "Documenti, bollo, assicurazioni, abbonamenti: aggiungili e vedi sempre quanto manca.",
        { exact: true },
      ),
    ).toBeVisible();
    await expect(count(page)).toHaveCount(0);
    await expect(newButton(page)).toBeVisible();
    await expect(col(page).locator('a[href^="/aggiungi"]')).toHaveCount(0);
    await expect(rows(page)).toHaveCount(0);
  });

  test("CA-10: con la lettura rallentata c'è aria-busy, il + si tocca e non c'è «Nessuna scadenza»", async ({
    page,
    baseURL,
    casa,
  }) => {
    await seedD(casa);
    let release: () => void = () => {};
    const gate = new Promise<void>((resolve) => {
      release = resolve;
    });
    await page.route(/\/rest\/v1\/deadlines/, async (route) => {
      await gate;
      await route.continue();
    });
    await setClock(page, NOW);
    await casa.signIn(page, baseURL, "Marco");
    await page.goto(PATH);
    await expect(col(page).locator('[aria-busy="true"]')).toBeVisible({
      timeout: 20_000,
    });
    await expect(
      page.getByText("Nessuna scadenza", { exact: true }),
    ).toHaveCount(0);
    // The skeleton is also in the server's HTML: a tap before React is lost
    await hydrated(newButton(page));
    await newButton(page).click();
    await expect(sheet(page)).toBeVisible();
    release();
    await expect(rows(page)).toHaveCount(5, { timeout: 20_000 });
  });

  test("CA-11: lettura 500: «Riprova» e nessuna riga; tornata la lettura mostra le 5 righe", async ({
    page,
    baseURL,
    casa,
  }) => {
    await seedD(casa);
    await fail(page, /\/rest\/v1\/deadlines/);
    await setClock(page, NOW);
    await casa.signIn(page, baseURL, "Marco");
    await page.goto(PATH);
    const retry = alerts(page).getByRole("button", { name: "Riprova" });
    await expect(retry).toBeVisible({ timeout: 20_000 });
    await expect(rows(page)).toHaveCount(0);
    await page.unrouteAll({ behavior: "ignoreErrors" });
    await retry.click();
    await expect(rows(page)).toHaveCount(5, { timeout: 20_000 });
  });

  test("CA-12: a 1280 la voce «Scadenze» è la pagina corrente, «Nuova scadenza» è sotto l'elenco e apre la finestra", async ({
    page,
    baseURL,
    casa,
  }) => {
    test.skip(isMobileProject(), "Caso a 1280 px");
    await seedD(casa);
    await openList(page, baseURL, casa);
    await expect(
      page
        .getByRole("navigation", { name: "Sezioni di Casa" })
        .getByRole("link", { name: /^Scadenze/ }),
    ).toHaveAttribute("aria-current", "page");
    await expect(groupTitles(page)).toHaveText(["Entro un mese", "Più avanti"]);
    await expect(newButton(page)).toHaveCount(1);
    const last = (await rows(page).last().boundingBox())!;
    const button = (await newButton(page).boundingBox())!;
    expect(button.y).toBeGreaterThanOrEqual(last.y + last.height - 1);
    await newButton(page).click();
    await expect(what(page)).toBeFocused();
    await waitForAnimationsToEnd(page);
    const window = (await sheet(page).boundingBox())!;
    expect(window.width).toBeLessThanOrEqual(562);
    expect(Math.abs(window.x + window.width / 2 - 640)).toBeLessThan(8);
    expect(window.y).toBeGreaterThan(0);
    expect(window.y + window.height).toBeLessThan(800);
  });
});

// ----------------------------------------------------------------- foglio

test.describe("foglio", () => {
  test("CA-13: valori di partenza, «Aggiungi» spento, nessuna scadenza pronta", async ({
    page,
    baseURL,
    casa,
  }) => {
    await openSheet(page, baseURL, casa);
    await expect(what(page)).toHaveValue("");
    await expect(when(page).locator(".campo__valore")).toHaveText("");
    for (const [label, value] of [
      ["Riguarda", "Tutta la casa"],
      ["Avviso", "30 giorni, 7 giorni e 1 giorno prima"],
      ["A chi", "Tutti gli adulti"],
      ["Chi lo vede", "Tutti in casa"],
    ] as const) {
      const row = sheet(page)
        .locator("li.riga-dato")
        .filter({
          has: page.locator(".riga-dato__etichetta", {
            hasText: new RegExp(`^${label}$`),
          }),
        });
      await expect(row.locator(".riga-dato__valore-testo")).toHaveText(value);
    }
    await expect(repeatHead(page)).toHaveAccessibleName(/^Si ripete Mai/);
    await expect(addButton(page)).toBeDisabled();
    for (const ready of [
      "Antiparassitario",
      "Vaccino",
      "Visita di controllo",
    ]) {
      await expect(sheet(page)).not.toContainText(ready);
    }
  });

  test("CA-14: salvare «  Bollo   auto » crea la scadenza annuale, con toast, riga in «Entro un mese» e fuoco sul +", async ({
    page,
    baseURL,
    casa,
  }) => {
    await openSheet(page, baseURL, casa);
    await what(page).fill("  Bollo   auto ");
    await pickDay(when(page), "2026-11-30");
    await repeatHead(page).click();
    await sheet(page).getByText("Ogni anno", { exact: true }).click();
    await addButton(page).click();
    await expect(sheet(page)).toHaveCount(0);
    await expect(
      toastWith(page, "Aggiunta. Bollo auto, 30 novembre."),
    ).toBeVisible();
    await expect(group(page, "soon").locator(".riga-lista__titolo")).toHaveText(
      ["Bollo auto"],
    );
    await expect(newButton(page)).toBeFocused();
    const saved = await storedByTitle(casa, "Bollo auto");
    expect(saved).toHaveLength(1);
    expect(saved[0]).toMatchObject({
      due_date: "2026-11-30",
      recurrence: "yearly",
      reminder_days: [30, 7, 1],
    });
  });

  test("CA-15: al massimo 80 caratteri; soli spazi o senza data «Aggiungi» resta spento; data passata con errore", async ({
    page,
    baseURL,
    casa,
  }) => {
    await openSheet(page, baseURL, casa);
    await what(page).fill("a".repeat(81));
    await expect(what(page)).toHaveValue("a".repeat(80));
    await expect(addButton(page)).toBeDisabled();
    await what(page).fill("     ");
    await pickDay(when(page), "2026-11-17");
    await expect(addButton(page)).toBeDisabled();
    await what(page).fill("Passaporto");
    await addButton(page).click();
    await expect(
      sheet(page).getByText(
        "Questa data è già passata: scegli una data da oggi in poi.",
        { exact: true },
      ),
    ).toBeVisible();
    expect(await casa.deadlineRows()).toHaveLength(0);
  });

  test("CA-16: sei scelte con «Mai»; 45 giorni si salva come every_n_days", async ({
    page,
    baseURL,
    casa,
  }) => {
    await openSheet(page, baseURL, casa);
    await what(page).fill("Filtro");
    await pickDay(when(page), "2026-12-01");
    await repeatHead(page).click();
    const radios = sheet(page).getByRole("radio");
    await expect(radios).toHaveCount(6);
    const names = [
      "Mai",
      "Ogni mese",
      "Ogni 3 mesi",
      "Ogni 6 mesi",
      "Ogni anno",
      "Ogni … giorni",
    ];
    for (const [index, name] of names.entries()) {
      await expect(radios.nth(index)).toHaveAccessibleName(name);
    }
    await expect(radios.first()).toBeChecked();
    await sheet(page)
      .getByRole("textbox", { name: "Numero di giorni" })
      .fill("45");
    await expect(repeatHead(page)).toHaveAccessibleName(
      /^Si ripete Ogni 45 giorni/,
    );
    await addButton(page).click();
    await expect(sheet(page)).toHaveCount(0);
    const saved = await storedByTitle(casa, "Filtro");
    expect(saved[0]).toMatchObject({
      recurrence: "every_n_days",
      recurrence_interval_days: 45,
    });
  });

  for (const value of ["0", "366", "4,5", ""]) {
    test(`CA-16: «Ogni … giorni» con «${value}» dà l'errore e non scrive nulla`, async ({
      page,
      baseURL,
      casa,
    }) => {
      await openSheet(page, baseURL, casa);
      await what(page).fill("Filtro");
      await pickDay(when(page), "2026-12-01");
      await repeatHead(page).click();
      const number = sheet(page).getByRole("textbox", {
        name: "Numero di giorni",
      });
      await number.fill(value);
      // Empty: nothing is typed, the tap on the field makes the choice
      await number.click();
      const calls = rpcCalls(page);
      await addButton(page).click();
      await expect(
        sheet(page).getByText("Scrivi un numero di giorni da 1 a 365.", {
          exact: true,
        }),
      ).toBeVisible();
      await expect(number).toBeFocused();
      expect(calls).toEqual([]);
      expect(await casa.deadlineRows()).toHaveLength(0);
    });
  }

  test("CA-17: «Riguarda» Biscotto si salva e la riga ha il pallino «B»", async ({
    page,
    baseURL,
    casa,
  }) => {
    await openSheet(page, baseURL, casa);
    await what(page).fill("Libretto");
    await pickDay(when(page), "2026-12-01");
    await sheet(page)
      .getByRole("button", { name: "Cambia Riguarda", exact: true })
      .click();
    const pick = sheet(page, "Riguarda");
    await pick.getByRole("radio", { name: "Biscotto", exact: true }).click();
    await pick.getByRole("button", { name: "Fatto", exact: true }).click();
    await expect(pick).toHaveCount(0);
    await addButton(page).click();
    await expect(sheet(page)).toHaveCount(0);
    const saved = await storedByTitle(casa, "Libretto");
    expect(saved[0]!.for_member_id).toBe(casa.members["Biscotto"]);
    await expect(rowOf(page, "Libretto").locator(".avatar")).toHaveText("B");
  });

  test("CA-18: create_deadline 500: il foglio resta con i valori e l'avviso", async ({
    page,
    baseURL,
    casa,
  }) => {
    await openSheet(page, baseURL, casa);
    await what(page).fill("Bollo auto");
    await pickDay(when(page), "2026-11-30");
    await fail(page, /\/rpc\/create_deadline/);
    await addButton(page).click();
    await expect(
      sheet(page).getByRole("alert").filter({ hasText: SAVE_FAILED }),
    ).toBeVisible();
    await expect(what(page)).toHaveValue("Bollo auto");
    await expect(when(page).locator(".campo__valore")).toHaveText(
      "Lunedì 30 novembre",
    );
    await expect(page.getByTestId("toast")).toHaveCount(0);
    expect(await casa.deadlineRows()).toHaveLength(0);
  });
});

// ----------------------------------------------------------------- pagina

test.describe("pagina", () => {
  test("CA-19: la pagina di S2 mostra data, avviso, persone, ripetizione, nota e i due bottoni", async ({
    page,
    baseURL,
    casa,
  }) => {
    const ids = await seedD(casa);
    await openList(page, baseURL, casa);
    await rowOf(page, S2).click();
    await expect(page).toHaveURL(new RegExp(`${PATH}/${ids.s2}$`));
    await expect(h1(page)).toHaveText(S2);
    await expect(detail(page).locator(".impegno__quando")).toHaveText(
      "Lunedì 30 novembre · tra 12 giorni",
    );
    await expect(detailValue(page, "Avviso")).toHaveText(
      "7 giorni e 1 giorno prima",
    );
    await expect(detailValue(page, "A chi")).toHaveText("Marco e Laura");
    await expect(detailRow(page, "A chi").locator(".avatar")).toHaveText([
      "M",
      "L",
    ]);
    await expect(detailValue(page, "Torna")).toHaveText("Ogni anno");
    await expect(detailValue(page, "Nota")).toHaveText(NOTE);
    await expect(removeButton(page)).toBeVisible();
    await expect(markDone(page)).toBeVisible();
    await expect(detailRow(page, "Riguarda")).toHaveCount(0);
    // After a client navigation the list stays in the DOM, hidden: by role
    await expect(page.getByRole("main")).not.toContainText("Gli anni scorsi");
  });

  test("CA-20: S5 senza «Torna», «Nota», «Riguarda», né «Segna come sistemata»; S1 riguarda Biscotto", async ({
    page,
    baseURL,
    casa,
  }) => {
    const ids = await seedD(casa);
    await openDeadline(page, baseURL, casa, ids.s5);
    await expect(h1(page)).toHaveText(S5);
    for (const label of ["Torna", "Nota", "Riguarda"]) {
      await expect(detailRow(page, label)).toHaveCount(0);
    }
    await expect(detailRow(page, "Avviso")).toHaveCount(1);
    await expect(markDone(page)).toHaveCount(0);
    await page.goto(`${PATH}/${ids.s1}`);
    await expect(h1(page)).toHaveText(S1);
    await expect(detailValue(page, "Riguarda")).toHaveText("Biscotto");
  });

  test("CA-21: la freccia indietro torna all'elenco col fuoco sulla riga di S2", async ({
    page,
    baseURL,
    casa,
  }) => {
    await seedD(casa);
    await openList(page, baseURL, casa);
    await rowOf(page, S2).click();
    await expect(h1(page)).toHaveText(S2);
    await page
      .getByRole("link", { name: "Indietro" })
      .or(page.getByRole("button", { name: "Indietro" }))
      .filter({ visible: true })
      .first()
      .click();
    await expect(page).toHaveURL(/\/casa\/scadenze$/);
    await expect(rowOf(page, S2)).toBeFocused();
  });

  test("CA-22: «Segna come sistemata» propone venerdì 18 dicembre senza scrivere", async ({
    page,
    baseURL,
    casa,
  }) => {
    const ids = await seedD(casa);
    await openDeadline(page, baseURL, casa, ids.s1);
    const calls = rpcCalls(page);
    await markDone(page).click();
    await expect(boxTitle(page)).toHaveText("La prossima: venerdì 18 dicembre");
    await expect(boxTitle(page)).toBeFocused();
    await expect(
      box(page).getByRole("button", { name: "Cambia data" }),
    ).toBeVisible();
    await expect(footerCancel(page)).toBeVisible();
    await expect(confirmNext(page)).toBeVisible();
    await expect(markDone(page)).toHaveCount(0);
    expect(calls).toEqual([]);
    expect((await stored(casa, ids.s1))!.due_date).toBe("2026-11-24");
  });

  test("CA-23: «Conferma la prossima» sposta solo la data e offre «Annulla»", async ({
    page,
    baseURL,
    casa,
  }) => {
    const today = romeDay();
    const due = addDays(today, 6);
    const next = addMonths(today, 1);
    const ids = await seedD(casa, due);
    await openDeadline(page, baseURL, casa, ids.s1, { clock: false });
    const before = await stored(casa, ids.s1);
    await markDone(page).click();
    await confirmNext(page).click();
    await expect(detail(page).locator(".impegno__quando")).toHaveText(
      `${capitalise(longDay(today, next))} · tra ${daysBetween(today, next)} giorni`,
    );
    const toast = toastWith(
      page,
      `Sistemata. La prossima è il ${dateText(today, next)}.`,
    );
    await expect(toast).toBeVisible();
    await expect(toast.getByRole("button", { name: "Annulla" })).toBeVisible();
    await expect(box(page)).toHaveCount(0);
    expect(await stored(casa, ids.s1)).toEqual({ ...before, due_date: next });
  });

  test("CA-24: «Annulla» del toast rimette la data di prima", async ({
    page,
    baseURL,
    casa,
  }) => {
    const today = romeDay();
    const due = addDays(today, 6);
    const ids = await seedD(casa, due);
    await openDeadline(page, baseURL, casa, ids.s1, { clock: false });
    await markDone(page).click();
    await confirmNext(page).click();
    await page
      .getByTestId("toast")
      .getByRole("button", { name: "Annulla" })
      .click();
    await expect(detail(page).locator(".impegno__quando")).toHaveText(
      `${capitalise(longDay(today, due))} · tra 6 giorni`,
    );
    await expect
      .poll(async () => (await stored(casa, ids.s1))!.due_date)
      .toBe(due);
  });

  const PROPOSALS: {
    name: string;
    today: string;
    repeat: Spec["repeat"];
    days?: number;
    expected: string;
  }[] = [
    {
      name: "ogni mese il 31/01/2027",
      today: "2027-01-31",
      repeat: "monthly",
      expected: "domenica 28 febbraio",
    },
    {
      name: "ogni 3 mesi il 30/11/2026",
      today: "2026-11-30",
      repeat: "every_3_months",
      expected: "domenica 28 febbraio 2027",
    },
    {
      name: "ogni 6 mesi il 18/11/2026",
      today: "2026-11-18",
      repeat: "every_6_months",
      expected: "martedì 18 maggio 2027",
    },
    {
      name: "ogni anno il 29/02/2028",
      today: "2028-02-29",
      repeat: "yearly",
      expected: "mercoledì 28 febbraio 2029",
    },
    {
      name: "ogni 10 giorni il 18/11/2026",
      today: "2026-11-18",
      repeat: "every_n_days",
      days: 10,
      expected: "sabato 28 novembre",
    },
  ];

  for (const item of PROPOSALS) {
    test(`CA-25: ${item.name} propone ${item.expected}`, async ({
      page,
      baseURL,
      casa,
    }) => {
      const id = await create(casa, {
        title: "Ripetuta",
        due: "2027-03-01",
        repeat: item.repeat,
        days: item.days,
      });
      await openDeadline(page, baseURL, casa, id);
      // The day of the tap, moved only now: the session stays that of NOW
      await page.clock.setSystemTime(new Date(`${item.today}T09:00:00Z`));
      await markDone(page).click();
      await expect(boxTitle(page)).toHaveText(`La prossima: ${item.expected}`);
    });
  }

  test("CA-26: «Cambia data»: oggi non vale; un giorno futuro cambia il riquadro e si salva", async ({
    page,
    baseURL,
    casa,
  }) => {
    const today = romeDay();
    const chosen = addDays(today, 48);
    const ids = await seedD(casa, addDays(today, 6));
    await openDeadline(page, baseURL, casa, ids.s1, { clock: false });
    await markDone(page).click();
    const proposed = await boxTitle(page).textContent();
    await box(page).getByRole("button", { name: "Cambia data" }).click();
    const field = dateField(box(page), "Giorno");
    await pickDay(field, today);
    await box(page)
      .getByRole("button", { name: "Conferma", exact: true })
      .click();
    await expect(
      box(page).getByText("Scegli un giorno dopo oggi.", { exact: true }),
    ).toBeVisible();
    await expect(boxTitle(page)).toHaveText(proposed!);
    await pickDay(field, chosen);
    await box(page)
      .getByRole("button", { name: "Conferma", exact: true })
      .click();
    await expect(boxTitle(page)).toHaveText(
      `La prossima: ${longDay(today, chosen)}`,
    );
    await confirmNext(page).click();
    await expect
      .poll(async () => (await stored(casa, ids.s1))!.due_date)
      .toBe(chosen);
  });

  test("CA-27: «Annulla» del piede chiude il riquadro senza scrivere", async ({
    page,
    baseURL,
    casa,
  }) => {
    const ids = await seedD(casa);
    await openDeadline(page, baseURL, casa, ids.s1);
    const calls = rpcCalls(page);
    await markDone(page).click();
    await expect(box(page)).toBeVisible();
    await footerCancel(page).click();
    await expect(box(page)).toHaveCount(0);
    await expect(markDone(page)).toBeFocused();
    expect(calls).toEqual([]);
    expect((await stored(casa, ids.s1))!.due_date).toBe("2026-11-24");
  });

  test("CA-28: S6 sistemata passa a tre mesi da oggi e «Scadute» sparisce", async ({
    page,
    baseURL,
    casa,
  }) => {
    const today = romeDay();
    const next = addMonths(today, 3);
    await seedD(casa, addDays(today, 6));
    const id = await create(casa, {
      title: S6,
      due: addDays(today, -8),
      repeat: "every_3_months",
    });
    await openList(page, baseURL, casa, { clock: false });
    // The other rows of D have fixed dates: only S6 is followed
    await expect(
      group(page, "overdue").getByTestId("scadenza-riga").filter({
        hasText: S6,
      }),
    ).toHaveCount(1);
    await rowOf(page, S6).click();
    await markDone(page).click();
    await confirmNext(page).click();
    await expect
      .poll(async () => (await stored(casa, id))!.due_date)
      .toBe(next);
    await page.goto(PATH);
    await expect(rowOf(page, S6)).toBeVisible({ timeout: 20_000 });
    await expect(
      group(page, "overdue").getByTestId("scadenza-riga").filter({
        hasText: S6,
      }),
    ).toHaveCount(0);
  });

  test("CA-29: complete_deadline 500: il riquadro resta, avviso, data invariata", async ({
    page,
    baseURL,
    casa,
  }) => {
    const ids = await seedD(casa);
    await openDeadline(page, baseURL, casa, ids.s1);
    await fail(page, /\/rpc\/complete_deadline/);
    await markDone(page).click();
    await confirmNext(page).click();
    await expect(toastWith(page, SAVE_FAILED)).toBeVisible();
    await expect(boxTitle(page)).toHaveText("La prossima: venerdì 18 dicembre");
    expect((await stored(casa, ids.s1))!.due_date).toBe("2026-11-24");
  });

  test("CA-30: «Cambia» di Avviso: tolto «1 giorno» resta {7}, il resto invariato", async ({
    page,
    baseURL,
    casa,
  }) => {
    const ids = await seedD(casa);
    await openDeadline(page, baseURL, casa, ids.s2);
    const before = await stored(casa, ids.s2);
    await page.getByRole("button", { name: "Cambia Avviso" }).click();
    const pick = sheet(page, "Avviso");
    await pick
      .getByRole("button", { name: "1 giorno prima", exact: true })
      .click();
    await pick.getByRole("button", { name: "Salva", exact: true }).click();
    await expect(pick).toHaveCount(0);
    await expect(toastWith(page, "Modifiche salvate.")).toBeVisible();
    await expect(detailValue(page, "Avviso")).toHaveText("7 giorni prima");
    expect(await stored(casa, ids.s2)).toEqual({
      ...before,
      reminder_days: [7],
    });
    expect(await assigneesOf(casa, "Marco", "deadline", ids.s2)).toEqual(
      idsOf(casa, ["Marco", "Laura"]),
    );
  });

  test("CA-31: «Cambia» di A chi lascia solo Marco; in una «Solo io» c'è «Solo tu» senza «Cambia»", async ({
    page,
    baseURL,
    casa,
  }) => {
    const ids = await seedD(casa);
    const mine = await create(casa, {
      title: "Rinnovo passaporto",
      due: "2026-12-20",
      priv: true,
    });
    await openDeadline(page, baseURL, casa, ids.s2);
    await page.getByRole("button", { name: "Cambia A chi" }).click();
    const pick = sheet(page, "A chi");
    await pick.getByRole("button", { name: "Laura", exact: true }).click();
    await pick.getByRole("button", { name: "Salva", exact: true }).click();
    await expect(pick).toHaveCount(0);
    await expect(detailValue(page, "A chi")).toHaveText("Marco");
    expect(await assigneesOf(casa, "Marco", "deadline", ids.s2)).toEqual(
      idsOf(casa, ["Marco"]),
    );
    await page.goto(`${PATH}/${mine}`);
    await expect(detailValue(page, "A chi")).toHaveText("Solo tu");
    await expect(
      page.getByRole("button", { name: "Cambia A chi" }),
    ).toHaveCount(0);
  });

  test("CA-32: «Modifica» di S5 cambia il titolo; il foglio non ha «Elimina»", async ({
    page,
    baseURL,
    casa,
  }) => {
    const ids = await seedD(casa);
    await openDeadline(page, baseURL, casa, ids.s5);
    await modify(page).click();
    const edit = sheet(page, "Modifica scadenza");
    const title = edit.getByLabel("Che cosa scade", { exact: true });
    await expect(title).toHaveValue(S5);
    await expect(edit.getByRole("button", { name: /Elimina/ })).toHaveCount(0);
    await title.fill("Contratto del gas");
    await edit.getByRole("button", { name: "Salva", exact: true }).click();
    await expect(edit).toHaveCount(0);
    await expect(toastWith(page, "Modifiche salvate.")).toBeVisible();
    await expect(h1(page)).toHaveText("Contratto del gas");
    expect((await stored(casa, ids.s5))!.title).toBe("Contratto del gas");
  });

  test("CA-33: «Elimina»: «Annulla» non cambia nulla; confermando S2 sparisce", async ({
    page,
    baseURL,
    casa,
  }) => {
    const ids = await seedD(casa);
    await openDeadline(page, baseURL, casa, ids.s2);
    await removeButton(page).click();
    const confirm = confirmOf(page, S2);
    await expect(confirm).toBeVisible();
    await confirm.getByRole("button", { name: "Annulla" }).click();
    await expect(confirm).toHaveCount(0);
    expect(await stored(casa, ids.s2)).not.toBeNull();
    await removeButton(page).click();
    await confirm
      .getByRole("button", { name: "Elimina la scadenza", exact: true })
      .click();
    await expect(page).toHaveURL(/\/casa\/scadenze$/);
    await expect(toastWith(page, `Eliminato: ${S2}`)).toBeVisible();
    await expect(rows(page)).toHaveCount(4);
    expect(await stored(casa, ids.s2)).toBeNull();
  });

  for (const [name, id] of [
    ["inesistente", "11111111-2222-4333-8444-555555555555"],
    ["non uuid", "non-un-id"],
  ] as const) {
    test(`CA-34: id ${name}: «Questa cosa non c'è più» e «Torna alle scadenze»`, async ({
      page,
      baseURL,
      casa,
    }) => {
      await setClock(page, NOW);
      await casa.signIn(page, baseURL, "Marco");
      await page.goto(`${PATH}/${id}`);
      await expect(page.getByText(GONE, { exact: true })).toBeVisible({
        timeout: 20_000,
      });
      await page.getByRole("link", { name: "Torna alle scadenze" }).click();
      await expect(page).toHaveURL(/\/casa\/scadenze$/);
    });
  }

  test("CA-35: lettura 500: «Riprova» e nessun dato; tornata la lettura mostra la scadenza", async ({
    page,
    baseURL,
    casa,
  }) => {
    const ids = await seedD(casa);
    await fail(page, /\/rest\/v1\/deadlines/);
    await setClock(page, NOW);
    await casa.signIn(page, baseURL, "Marco");
    await page.goto(`${PATH}/${ids.s2}`);
    const retry = page.getByRole("button", { name: "Riprova" });
    await expect(retry).toBeVisible({ timeout: 20_000 });
    await expect(page.getByRole("main")).not.toContainText(S2);
    await expect(page.getByRole("main")).not.toContainText(NOTE);
    await page.unrouteAll({ behavior: "ignoreErrors" });
    await retry.click();
    await expect(h1(page)).toHaveText(S2, { timeout: 20_000 });
  });

  test("CA-36: a 1280×800 barra con «Casa» attiva, colonna centrata e «Conferma la prossima» in vista", async ({
    page,
    baseURL,
    casa,
  }) => {
    test.skip(isMobileProject(), "Caso a 1280 px");
    const ids = await seedD(casa);
    await openDeadline(page, baseURL, casa, ids.s1);
    await markDone(page).click();
    await expect(confirmNext(page)).toBeInViewport({ ratio: 1 });
    await expect(
      page
        .getByRole("navigation", { name: "Navigazione principale" })
        .locator("[aria-current]"),
    ).toHaveText(/Casa/);
    const main = (await page.getByRole("main").boundingBox())!;
    const content = (await detail(page).boundingBox())!;
    expect(content.width).toBeLessThanOrEqual(722);
    const left = content.x - main.x;
    const right = main.x + main.width - (content.x + content.width);
    expect(Math.abs(left - right)).toBeLessThan(4);
  });

  test("#1091: a 1280×800 col testo al 200% «La prossima» ha il fuoco ed è sopra il piede", async ({
    page,
    baseURL,
    casa,
  }) => {
    test.skip(isMobileProject(), "Caso a 1280 px");
    const ids = await seedD(casa);
    await openDeadline(page, baseURL, casa, ids.s1);
    await expect(markDone(page)).toBeVisible();
    await page.addStyleTag({ content: "html { font-size: 200%; }" });
    await markDone(page).click();
    await expect(boxTitle(page)).toBeFocused();
    await expect(boxTitle(page)).toBeInViewport({ ratio: 1 });
    await expect
      .poll(async () => {
        const title = (await boxTitle(page).boundingBox())!;
        const foot = (await page.getByTestId("piede-pagina").boundingBox())!;
        return title.y + title.height - foot.y;
      })
      .toBeLessThanOrEqual(0);
  });

  test("#1091: a 320 col testo al 200% le parole dei pulsanti del piede stanno dentro", async ({
    page,
    baseURL,
    casa,
  }) => {
    test.skip(!isMobileProject(), "Caso su telefono");
    const ids = await seedD(casa);
    await page.setViewportSize({ width: 320, height: 800 });
    await openDeadline(page, baseURL, casa, ids.s1);
    await markDone(page).click();
    await expect(confirmNext(page)).toBeVisible();
    await page.addStyleTag({ content: "html { font-size: 200%; }" });
    for (const button of [footerCancel(page), confirmNext(page)]) {
      // Room left for the text inside the padding of the button
      const spare = await button.evaluate((el) => {
        const style = getComputedStyle(el);
        const room =
          el.clientWidth -
          parseFloat(style.paddingLeft) -
          parseFloat(style.paddingRight);
        const text = el.querySelector(".btn__testo")!;
        return room - text.getBoundingClientRect().width;
      });
      expect(spare).toBeGreaterThanOrEqual(-0.5);
    }
    expect(
      await page.evaluate(
        () => document.documentElement.scrollWidth - window.innerWidth,
      ),
    ).toBeLessThanOrEqual(0);
  });

  test("scadenza tolta mentre è aperta: salvare l'avviso porta a «Questa cosa non c'è più»", async ({
    page,
    baseURL,
    casa,
  }) => {
    const ids = await seedD(casa);
    await openDeadline(page, baseURL, casa, ids.s2);
    const { error } = await casa.users["Marco"]!.client.from("deadlines")
      .delete()
      .eq("id", ids.s2);
    expect(error).toBeNull();
    await page.getByRole("button", { name: "Cambia Avviso" }).click();
    const pick = sheet(page, "Avviso");
    await pick
      .getByRole("button", { name: "1 giorno prima", exact: true })
      .click();
    await pick.getByRole("button", { name: "Salva", exact: true }).click();
    await expect(page.getByText(GONE, { exact: true })).toBeVisible();
  });
});

// ------------------------------------------- isolamento, privacy, a11y

test.describe("isolamento, privacy, accessibilità", () => {
  test("CA-37: Giulia non vede nulla del Nest A, né in pagina né nelle risposte di rete", async ({
    page,
    baseURL,
    casa,
    bianchi,
  }) => {
    const ids = await seedD(casa);
    const bodies: string[] = [];
    // Read before the page gets them: waiting on `response.text()` afterwards
    // hangs when a navigation drops a request.
    await page.route("**/*", async (route) => {
      const type = route.request().resourceType();
      if (!["document", "fetch", "xhr"].includes(type)) return route.fallback();
      const response = await route.fetch();
      bodies.push(await response.text());
      await route.fulfill({ response });
    });
    await setClock(page, NOW);
    await bianchi.signIn(page, baseURL, "Giulia");
    await page.goto(PATH);
    await expect(
      col(page).getByText("Nessuna scadenza", { exact: true }),
    ).toBeVisible({ timeout: 20_000 });
    const seen = [await page.content()];
    await page.goto(`${PATH}/${ids.s2}`);
    await expect(page.getByText(GONE, { exact: true })).toBeVisible({
      timeout: 20_000,
    });
    seen.push(await page.content());
    await page.unrouteAll({ behavior: "ignoreErrors" });
    expect(bodies.length).toBeGreaterThan(0);
    // The id of S2 is the address Giulia typed: it comes back with the page.
    const secrets = [
      S2,
      NOTE,
      "Marco",
      "Laura",
      casa.householdId,
      ...Object.values(casa.members),
      ids.s1,
      ids.s3,
      ids.s4,
      ids.s5,
    ];
    for (const secret of secrets) {
      expect(
        [...seen, ...bodies].filter((text) => text.includes(secret)),
        secret,
      ).toEqual([]);
    }
  });

  test("CA-38: la «Solo io» di Laura per Marco non esiste, né in elenco né alla sua pagina", async ({
    page,
    baseURL,
  }) => {
    const { nest, cleanup } = await buildNest(
      "Casa D'Angelo",
      D_ANGELO.map((member) =>
        member.name === "Laura" ? { ...member, account: true } : member,
      ),
    );
    try {
      const id = await create(
        nest,
        { title: "Regalo di Laura", due: "2026-12-01", priv: true },
        "Laura",
      );
      await create(nest, { title: S3, due: "2026-12-10" });
      await openList(page, baseURL, nest);
      await expect(rows(page)).toHaveCount(1);
      await expect(count(page)).toHaveText("1");
      await expect(page.getByText("Regalo di Laura")).toHaveCount(0);
      await page.goto(`${PATH}/${id}`);
      await expect(page.getByText(GONE, { exact: true })).toBeVisible({
        timeout: 20_000,
      });
      await expect(page.getByText("Regalo di Laura")).toHaveCount(0);
    } finally {
      await cleanup();
    }
  });

  test("CA-39: dopo elenco, pagina e foglio la memoria del browser non ha titoli, note o nomi", async ({
    page,
    baseURL,
    casa,
  }) => {
    await seedD(casa);
    await openList(page, baseURL, casa);
    await rowOf(page, S2).click();
    await expect(h1(page)).toHaveText(S2);
    await modify(page).click();
    await expect(
      sheet(page, "Modifica scadenza").getByLabel("Che cosa scade", {
        exact: true,
      }),
    ).toHaveValue(S2);
    const storage = await page.evaluate(() =>
      JSON.stringify([
        Object.entries(window.localStorage),
        Object.entries(window.sessionStorage),
      ]),
    );
    const cookies = JSON.stringify(await page.context().cookies());
    const all = `${storage}${cookies}`;
    for (const value of [
      S1,
      S2,
      S3,
      S4,
      S5,
      NOTE,
      "Laura",
      "Biscotto",
      "Sofia",
    ]) {
      expect(all, value).not.toContain(value);
      expect(all, value).not.toContain(encodeURIComponent(value));
    }
  });

  test("CA-40: elenco, pagina, riquadro e foglio: un solo h1 visibile e axe senza violazioni gravi", async ({
    page,
    baseURL,
    casa,
  }) => {
    const ids = await seedD(casa);
    const check = async (state: string) => {
      await waitForAnimationsToEnd(page);
      await expect(h1(page).filter({ visible: true }), state).toHaveCount(1);
      const results = await new AxeBuilder({ page }).analyze();
      expect(
        results.violations
          .filter((v) => v.impact === "serious" || v.impact === "critical")
          .map((v) => `${v.id}: ${v.nodes.map((n) => n.target).join(" ")}`),
        state,
      ).toEqual([]);
    };
    await openList(page, baseURL, casa);
    await expect(rows(page)).toHaveCount(5);
    await check("elenco");
    await newButton(page).click();
    await expect(what(page)).toBeFocused();
    // Behind an open dialog the h1 of the page is hidden from the tree
    await waitForAnimationsToEnd(page);
    const inSheet = await new AxeBuilder({ page }).analyze();
    expect(
      inSheet.violations.filter(
        (v) => v.impact === "serious" || v.impact === "critical",
      ),
    ).toEqual([]);
    await page.keyboard.press("Escape");
    await expect(sheet(page)).toHaveCount(0);
    await page.goto(`${PATH}/${ids.s1}`);
    await expect(detail(page)).toBeVisible({ timeout: 20_000 });
    await check("pagina");
    await markDone(page).click();
    await expect(box(page)).toBeVisible();
    await check("riquadro");
  });

  test("CA-i18n: i file dell'area non hanno testi scritti nel codice", () => {
    const folder = "src/components/casa-scadenze";
    const files = [
      ...readdirSync(join(process.cwd(), folder)).map(
        (name) => `${folder}/${name}`,
      ),
      "src/components/ui/NextDueBox/NextDueBox.tsx",
      "src/components/ui/PageFooter/PageFooter.tsx",
      "src/components/ui/RepeatField/RepeatFieldOpen.tsx",
      "src/lib/deadline-recurrence.ts",
    ];
    const findings = files.flatMap((path) =>
      scanSource(readFileSync(join(process.cwd(), path), "utf8"), { path }),
    );
    expect(findings).toEqual([]);
  });
});
