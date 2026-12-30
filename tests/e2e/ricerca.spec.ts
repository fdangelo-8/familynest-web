import type { Page } from "@playwright/test";
import {
  dialogOf,
  eventDialogOf,
  fieldOf,
  phraseOf,
} from "../fixtures/aggiungi";
import { addDays, romeDay, setClock } from "../fixtures/casa";
import { LEGACY_AREAS, scanRepo } from "../fixtures/i18n-scan";
import { createEvent } from "../fixtures/impegni";
import { waitHydrated } from "../fixtures/profilo";
import {
  CLOCK,
  T,
  addEventRow,
  addShopping,
  addTodoRow,
  alerts,
  allRows,
  chipTexts,
  d,
  dayText,
  empty,
  emptyTitle,
  expect,
  expectReady,
  failSearch,
  field,
  filterChip,
  filters,
  group,
  groupKinds,
  heading2,
  isMobile,
  openSearch,
  palette,
  pressedChips,
  recentTexts,
  recordSearch,
  rowsOf,
  seedRecents,
  SEARCH_RPC,
  storedRecents,
  surface,
  test,
  titlesOf,
  toast,
  typeSearch,
  type CasaNest,
  type Day,
} from "../fixtures/ricerca";

// Ricerca 2.0 (#544), one test per criterion. The data are the ones of
// docs/specifiche/544-ricerca.md §1, moved to days relative to the real clock:
// the database reads «adesso» from its own clock, so no date is written by
// hand. The browser clock is at T 15:52 (a Tuesday, fixtures/ricerca.ts),
// except where the 3 months window is measured from the real today.

test.use({ locale: "it-IT", timezoneId: "Europe/Rome" });

const PLACE = "Piscina comunale";
const WINDOW = "Cerchi negli ultimi 3 mesi.";
const ERROR_TEXT =
  "Non siamo riusciti a cercare. Controlla la connessione e riprova.";
const OFFLINE_TEXT =
  "Sei offline: la ricerca riparte appena torna la connessione.";
const EMPTY_TEXT =
  "Abbiamo cercato tra impegni, cose da fare, spesa e persone, anche nei mesi passati.";
const CHIPS_7 = ["Tutto 7", "Impegni 4", "Da fare 2", "Spesa 1"];

const onlyPhone = () => test.skip(!isMobile(), "Caso del telefono (390 px)");
const onlyComputer = () => test.skip(isMobile(), "Caso del computer (1280 px)");

const back = (page: Page) =>
  page.getByRole("link", { name: "Indietro", exact: true });

/** E3 is over both for the database and for the browser. */
const E3_DAY: Day = addDays(romeDay(), -18);

/** E1, E2, E3, T1, T2, S1 of the specification. */
async function seed544(nest: CasaNest) {
  const e1 = await createEvent(nest, "Marco", {
    title: "Nuoto Sofia",
    day: T,
    from: "17:00",
    to: "18:30",
    members: ["Sofia"],
    place: PLACE,
    repeat: { kind: "weekly", weekdays: [2] },
    until: d(7),
  });
  const e2 = await createEvent(nest, "Marco", {
    title: "Saggio di nuoto",
    day: d(24),
    from: "15:00",
    to: "16:00",
    members: ["Sofia"],
    place: PLACE,
  });
  const e3 = await createEvent(nest, "Marco", {
    title: "Nuoto libero",
    day: E3_DAY,
    from: "10:00",
    to: "11:00",
    members: ["Marco"],
  });
  await nest.todo("Marco", { title: "Comprare cuffia da nuoto" });
  await nest.todo("Marco", { title: "Iscrizione nuoto", due: d(13) });
  await addShopping(nest, "Occhialini nuoto");
  return { e1, e2, e3 };
}

/** The titles and second lines of CA-8, in order. */
const EVENT_TITLES = [
  "Nuoto Sofia",
  "Nuoto Sofia",
  "Saggio di nuoto",
  "Nuoto libero",
];
const EVENT_LINES = [
  `Oggi, 17:00 · ${PLACE}`,
  `${dayText(d(7))}, 17:00 · ${PLACE}`,
  `${dayText(d(24))}, 15:00 · ${PLACE}`,
  `${dayText(E3_DAY)} · finito`,
];

/** Same day three months before, clamped to the end of the month (as Postgres). */
function threeMonthsBefore(day: Day): Day {
  const year = Number(day.slice(0, 4));
  const month = Number(day.slice(5, 7)) - 1 - 3;
  const last = new Date(Date.UTC(year, month + 1, 0)).getUTCDate();
  return new Date(
    Date.UTC(year, month, Math.min(Number(day.slice(8, 10)), last)),
  )
    .toISOString()
    .slice(0, 10);
}

/** E4 (the day before the window) and E5 (the first day of the window). */
async function seedWindowEvents(nest: CasaNest): Promise<Day> {
  const floor = threeMonthsBefore(romeDay());
  const one = (title: string, day: Day) =>
    createEvent(nest, "Marco", {
      title,
      day,
      from: "10:00",
      to: "11:00",
      members: ["Marco"],
    });
  await one("Nuoto estivo", addDays(floor, -1));
  await one("Nuoto di agosto", floor);
  return floor;
}

/** «Martedì 17 agosto», with the year when it is not the real current one. */
function realDayText(day: Day): string {
  const text = new Intl.DateTimeFormat("it-IT", {
    timeZone: "UTC",
    weekday: "long",
    day: "numeric",
    month: "long",
  }).format(new Date(`${day}T12:00:00Z`));
  const year =
    day.slice(0, 4) === romeDay().slice(0, 4) ? "" : ` ${day.slice(0, 4)}`;
  return `${text.charAt(0).toUpperCase()}${text.slice(1)}${year}`;
}

/** Opens the search with recent searches already in the browser of Marco. */
async function openWithRecents(
  page: Page,
  baseURL: string | undefined,
  nest: CasaNest,
  recents: string[],
) {
  await setClock(page, CLOCK);
  await nest.signIn(page, baseURL, "Marco");
  await seedRecents(page, nest.users["Marco"]!.id, recents);
  await page.goto("/ricerca");
  await expectReady(page);
}

/** From Casa · Spesa, with the lens. */
async function openFromSpesa(
  page: Page,
  baseURL: string | undefined,
  nest: CasaNest,
) {
  await nest.signIn(page, baseURL, "Marco");
  await page.goto("/casa/spesa");
  const lens = page.getByRole("link", { name: "Cerca", exact: true });
  await waitHydrated(lens);
  await lens.click();
  await expect(page).toHaveURL(/\/ricerca$/);
  await expectReady(page);
}

const recentButtons = (page: Page) =>
  page.getByTestId("ricerca-recenti").locator(".riga-lista__titolo");

test("#544 CA-i18n: i testi della Ricerca stanno in messages/it.ts, nessuno nei componenti", () => {
  expect(LEGACY_AREAS).not.toContain("src/components/ricerca");
  expect(
    scanRepo(process.cwd()).filter((finding) =>
      finding.file.startsWith("src/components/ricerca/"),
    ),
  ).toEqual([]);
});

test.describe("prima di scrivere", () => {
  test("#544 CA-1: Indietro, campo con il fuoco, cinque pastiglie senza numeri, riga dei 3 mesi e niente altro", async ({
    page,
    baseURL,
    nest,
  }) => {
    onlyPhone();
    await openSearch(page, baseURL, nest);
    await expect(back(page)).toBeVisible();
    await expect(field(page)).toBeFocused();
    await expect(field(page)).toHaveAttribute("placeholder", "Cerca in casa");
    await expect
      .poll(() => chipTexts(page))
      .toEqual(["Tutto", "Impegni", "Spesa", "Da fare", "Scadenze"]);
    await expect.poll(() => pressedChips(page)).toEqual(["Tutto"]);
    await expect(surface(page).getByText(WINDOW)).toBeVisible();
    await expect(page.getByTestId("ricerca-recenti")).toHaveCount(0);
    for (const gone of [
      "Ricerche recenti",
      "Persone",
      "Prova a cercare",
      "Annulla",
    ]) {
      await expect(page.getByText(gone), gone).toHaveCount(0);
    }
  });

  test("#544 CA-2: le tre ricerche recenti sono pulsanti, dalla più recente", async ({
    page,
    baseURL,
    nest,
  }) => {
    onlyPhone();
    await openWithRecents(page, baseURL, nest, [
      "nuoto",
      "bollo auto",
      "idraulico",
    ]);
    await expect(recentButtons(page)).toHaveText([
      "nuoto",
      "bollo auto",
      "idraulico",
    ]);
    const section = page.getByTestId("ricerca-recenti");
    for (const name of ["nuoto", "bollo auto", "idraulico"]) {
      await expect(section.getByRole("button", { name })).toBeVisible();
    }
  });

  test("#544 CA-3: toccare la recente «nuoto» la scrive nel campo e mostra le pastiglie con i conti", async ({
    page,
    baseURL,
    nest,
  }) => {
    onlyPhone();
    await seed544(nest);
    await openWithRecents(page, baseURL, nest, ["nuoto"]);
    await page
      .getByTestId("ricerca-recenti")
      .getByRole("button", { name: "nuoto" })
      .click();
    await expect(field(page)).toHaveValue("nuoto");
    await expect.poll(() => chipTexts(page)).toEqual(CHIPS_7);
  });

  test("#544 CA-4: «Cancella le ricerche recenti» toglie la sezione; «Annulla» rimette le tre righe", async ({
    page,
    baseURL,
    nest,
  }) => {
    onlyPhone();
    const recents = ["nuoto", "bollo auto", "idraulico"];
    await openWithRecents(page, baseURL, nest, recents);
    await expect(recentButtons(page)).toHaveText(recents);
    await page
      .getByRole("button", { name: "Cancella le ricerche recenti" })
      .click();
    await expect(page.getByTestId("ricerca-recenti")).toHaveCount(0);
    await expect(toast(page)).toContainText("Ricerche recenti cancellate.");
    await toast(page).getByRole("button", { name: "Annulla" }).click();
    await expect(recentButtons(page)).toHaveText(recents);
  });

  test("#544 CA-5: dalla lente di Casa · Spesa, «Indietro» ed Esc riportano a /casa/spesa", async ({
    page,
    baseURL,
    nest,
  }) => {
    onlyPhone();
    await seed544(nest);
    await openFromSpesa(page, baseURL, nest);
    // Also after a search and a chip: the arrow is one step back, not Today.
    await typeSearch(page, "nuoto");
    await filterChip(page, "Impegni").click();
    await back(page).click();
    await expect(page).toHaveURL(/\/casa\/spesa$/);

    const lens = page.getByRole("link", { name: "Cerca", exact: true });
    await waitHydrated(lens);
    await lens.click();
    await expectReady(page);
    await page.keyboard.press("Escape");
    await expect(page).toHaveURL(/\/casa\/spesa$/);
  });

  test("#544 CA-5: aperta dall'indirizzo, «Indietro» ed Esc portano a /oggi", async ({
    page,
    baseURL,
    nest,
  }) => {
    onlyPhone();
    await openSearch(page, baseURL, nest);
    await back(page).click();
    await expect(page).toHaveURL(/\/oggi$/);
    await page.goto("/ricerca");
    await expectReady(page);
    await page.keyboard.press("Escape");
    await expect(page).toHaveURL(/\/oggi$/);
  });

  test("#544 CA-6: «Cancella il testo» svuota il campo, lascia il fuoco e le pastiglie tornano senza numeri", async ({
    page,
    baseURL,
    nest,
  }) => {
    onlyPhone();
    await seed544(nest);
    await openSearch(page, baseURL, nest);
    await typeSearch(page, "nuoto");
    await expect.poll(() => chipTexts(page)).toEqual(CHIPS_7);
    const clear = page.getByRole("button", { name: "Cancella il testo" });
    await clear.click();
    await expect(field(page)).toHaveValue("");
    await expect(field(page)).toBeFocused();
    await expect(clear).toHaveCount(0);
    await expect
      .poll(() => chipTexts(page))
      .toEqual(["Tutto", "Impegni", "Spesa", "Da fare", "Scadenze"]);
  });
});

test.describe("risultati, pastiglie e tre mesi", () => {
  test("#544 CA-7: le pastiglie hanno i conti, dal numero più alto, senza «Scadenze»", async ({
    page,
    baseURL,
    nest,
  }) => {
    onlyPhone();
    await seed544(nest);
    await openSearch(page, baseURL, nest);
    await typeSearch(page, "nuoto");
    await expect.poll(() => chipTexts(page)).toEqual(CHIPS_7);
    await expect(filterChip(page, "Scadenze")).toHaveCount(0);
  });

  test("#544 CA-8: con «Impegni» il titolo conta «4 impegni» e le righe sono in ordine, con i finiti in fondo", async ({
    page,
    baseURL,
    nest,
  }) => {
    onlyPhone();
    await seed544(nest);
    await openSearch(page, baseURL, nest);
    await typeSearch(page, "nuoto");
    await filterChip(page, "Impegni").click();
    await expect(filterChip(page, "Impegni")).toHaveAttribute(
      "aria-pressed",
      "true",
    );
    await expect(heading2(page, "4 impegni")).toBeVisible();
    await expect.poll(() => groupKinds(page)).toEqual(["event"]);
    await expect(titlesOf(page, "event")).toHaveText(EVENT_TITLES);
    await expect(rowsOf(page, "event").locator(".riga-lista__info")).toHaveText(
      EVENT_LINES,
    );
  });

  test("#544 CA-9: la parola è in un mark e i pallini hanno il nome di chi partecipa", async ({
    page,
    baseURL,
    nest,
  }) => {
    onlyPhone();
    await seed544(nest);
    await openSearch(page, baseURL, nest);
    await typeSearch(page, "nuoto");
    await filterChip(page, "Impegni").click();
    const rows = rowsOf(page, "event");
    await expect(rows).toHaveCount(4);
    for (const index of [0, 1, 2, 3]) {
      await expect(rows.nth(index).locator("mark")).toHaveText(/^[Nn]uoto$/);
    }
    for (const [index, who] of ["Sofia", "Sofia", "Sofia", "Marco"].entries()) {
      await expect(
        rows.nth(index).getByRole("img", { name: who, exact: true }),
      ).toHaveCount(1);
    }
  });

  test("#544 CA-10: «Tutto» riporta i gruppi Impegni, Da fare, Spesa con 4, 2 e 1 righe", async ({
    page,
    baseURL,
    nest,
  }) => {
    onlyPhone();
    await seed544(nest);
    await openSearch(page, baseURL, nest);
    await typeSearch(page, "nuoto");
    await filterChip(page, "Impegni").click();
    await filterChip(page, "Tutto").click();
    await expect
      .poll(() => groupKinds(page))
      .toEqual(["event", "todo", "shopping_item"]);
    await expect(page.getByRole("heading", { level: 2 })).toHaveText([
      "Impegni",
      "Da fare",
      "Spesa",
    ]);
    await expect(rowsOf(page, "event")).toHaveCount(4);
    await expect(rowsOf(page, "todo")).toHaveCount(2);
    await expect(rowsOf(page, "shopping_item")).toHaveCount(1);
  });

  test("#544 CA-11: «Nuoto libero» apre il suo giorno, «nuoto» diventa recente e Indietro non torna alla ricerca", async ({
    page,
    baseURL,
    nest,
  }) => {
    onlyPhone();
    const { e3 } = await seed544(nest);
    await openFromSpesa(page, baseURL, nest);
    await typeSearch(page, "nuoto");
    await filterChip(page, "Impegni").click();
    await rowsOf(page, "event").filter({ hasText: "Nuoto libero" }).click();
    await expect(page).toHaveURL(
      new RegExp(`/impegni/${e3}\\?giorno=${E3_DAY}$`),
    );
    await expect
      .poll(() => storedRecents(page, nest.users["Marco"]!.id))
      .toEqual(["nuoto"]);

    const detailBack = page
      .getByRole("link", { name: /Indietro/ })
      .or(page.getByRole("button", { name: /Indietro/ }))
      .first();
    await waitHydrated(detailBack);
    await detailBack.click();
    await expect(page).not.toHaveURL(/\/impegni\//);
    await expect(page).not.toHaveURL(/\/ricerca/);
  });

  test("#544 CA-12: si trova l'impegno del primo giorno dei 3 mesi, non quello del giorno prima", async ({
    page,
    baseURL,
    nest,
  }) => {
    onlyPhone();
    const floor = await seedWindowEvents(nest);
    await openSearch(page, baseURL, nest, { clock: false });
    await typeSearch(page, "nuoto");
    await expect(titlesOf(page, "event")).toHaveText(["Nuoto di agosto"]);
    await expect(rowsOf(page, "event").locator(".riga-lista__info")).toHaveText(
      `${realDayText(floor)} · finito`,
    );
    await expect(surface(page).getByText("Nuoto estivo")).toHaveCount(0);
  });

  test("#544 CA-13: la scadenza del primo giorno dei 3 mesi c'è, quella del giorno prima no", async ({
    page,
    baseURL,
    nest,
  }) => {
    onlyPhone();
    const floor = threeMonthsBefore(romeDay());
    await nest.deadline("Marco", {
      title: "Rinnovo nuoto vecchio",
      due: addDays(floor, -1),
    });
    await nest.deadline("Marco", { title: "Rinnovo nuoto", due: floor });
    await openSearch(page, baseURL, nest, { clock: false });
    await typeSearch(page, "rinnovo");
    await expect(titlesOf(page, "deadline")).toHaveText(["Rinnovo nuoto"]);
    await expect(surface(page).getByText("vecchio")).toHaveCount(0);
  });

  test("#544 CA-14: sotto l'ultimo gruppo c'è «Cerchi negli ultimi 3 mesi.»", async ({
    page,
    baseURL,
    nest,
  }) => {
    await seed544(nest);
    await openSearch(page, baseURL, nest);
    await typeSearch(page, "nuoto");
    await expect(rowsOf(page, "shopping_item")).toHaveCount(1);
    const note = surface(page).getByText(WINDOW);
    await expect(note).toBeVisible();
    const below = await group(page, "shopping_item").evaluate(
      (last, text) =>
        Array.from(document.querySelectorAll("p")).some(
          (p) =>
            p.textContent === text &&
            (last.compareDocumentPosition(p) &
              Node.DOCUMENT_POSITION_FOLLOWING) !==
              0,
        ),
      WINDOW,
    );
    expect(below).toBe(true);
  });

  test("#544 CA-15: «sof» dà la persona «Sofia», la pastiglia «Persone 1» e porta al suo profilo", async ({
    page,
    baseURL,
    nest,
  }) => {
    onlyPhone();
    await openSearch(page, baseURL, nest);
    await typeSearch(page, "sof");
    await expect(heading2(page, "Persone")).toBeVisible();
    await expect(titlesOf(page, "person")).toHaveText(["Sofia"]);
    await expect.poll(() => chipTexts(page)).toEqual(["Tutto 1", "Persone 1"]);
    await rowsOf(page, "person").click();
    await expect(page).toHaveURL(
      new RegExp(`/figli/${nest.members["Sofia"]}$`),
    );
  });

  test("#544 CA-16: «laur» trova Laura e non l'animale «Laurino»; la riga porta a /nest", async ({
    page,
    baseURL,
    nest,
  }) => {
    onlyPhone();
    const { error } = await nest.users["Marco"]!.admin.from(
      "household_members",
    ).insert({
      household_id: nest.householdId,
      kind: "pet",
      name: "Laurino",
      color: "basilico",
    });
    expect(error).toBeNull();
    await openSearch(page, baseURL, nest);
    await typeSearch(page, "laur");
    await expect(titlesOf(page, "person")).toHaveText(["Laura"]);
    await expect(surface(page).getByText("Laurino")).toHaveCount(0);
    await rowsOf(page, "person").click();
    await expect(page).toHaveURL(/\/nest$/);
  });
});

test.describe("nessun risultato", () => {
  test("#544 CA-17: senza risultati niente pastiglie, titolo, testo e le due righe «Aggiungi …»", async ({
    page,
    baseURL,
    nest,
  }) => {
    onlyPhone();
    await openSearch(page, baseURL, nest);
    await typeSearch(page, "idraulico");
    await expect(emptyTitle(page)).toHaveText("Niente con «idraulico»");
    await expect(empty(page)).toContainText(EMPTY_TEXT);
    await expect(filters(page)).toHaveCount(0);
    await expect(
      page.getByRole("button", {
        name: "Aggiungi «idraulico» alle cose da fare",
      }),
    ).toBeVisible();
    await expect(
      page.getByRole("button", {
        name: "Aggiungi «idraulico» come impegno",
      }),
    ).toBeVisible();
  });

  test("#544 CA-18: «alle cose da fare» apre Aggiungi con testo e tipo «Da fare», salva la recente e non crea righe", async ({
    page,
    baseURL,
    nest,
  }) => {
    onlyPhone();
    await openSearch(page, baseURL, nest);
    await typeSearch(page, "idraulico");
    await addTodoRow(page).click();
    await expect(fieldOf(page)).toHaveValue("idraulico");
    await expect(
      dialogOf(page)
        .getByRole("group", { name: "Tipo", exact: true })
        .getByRole("button", { name: "Da fare" }),
    ).toHaveAttribute("aria-pressed", "true");
    await expect
      .poll(() => storedRecents(page, nest.users["Marco"]!.id))
      .toEqual(["idraulico"]);
    expect(await nest.todoRows()).toEqual([]);
  });

  test("#544 CA-19: «come impegno» apre Aggiungi con testo e tipo «Impegno»", async ({
    page,
    baseURL,
    nest,
  }) => {
    onlyPhone();
    await openSearch(page, baseURL, nest);
    await typeSearch(page, "idraulico");
    await addEventRow(page).click();
    await expect(eventDialogOf(page)).toBeVisible();
    await expect(phraseOf(page)).toHaveValue("idraulico");
  });

  test("#544 CA-20: con «Scadenze» scelta a zero le pastiglie restano e c'è «Niente in Scadenze con «nuoto»»", async ({
    page,
    baseURL,
    nest,
  }) => {
    onlyPhone();
    await seed544(nest);
    await openSearch(page, baseURL, nest);
    await filterChip(page, "Scadenze").click();
    await typeSearch(page, "nuoto");
    await expect.poll(() => chipTexts(page)).toEqual([...CHIPS_7, "Scadenze"]);
    await expect.poll(() => pressedChips(page)).toEqual(["Scadenze"]);
    await expect(emptyTitle(page)).toHaveText("Niente in Scadenze con «nuoto»");
    await expect(addTodoRow(page)).toBeVisible();
    await expect(addEventRow(page)).toBeVisible();
  });
});

/** What the browser keeps: storages, IndexedDB records and cached answers. */
function keptInBrowser(page: Page): Promise<string> {
  return page.evaluate(async () => {
    const out: unknown[] = [{ ...localStorage }, { ...sessionStorage }];
    for (const { name } of await indexedDB.databases()) {
      if (!name) continue;
      const db = await new Promise<IDBDatabase>((resolve, reject) => {
        const open = indexedDB.open(name);
        open.onsuccess = () => resolve(open.result);
        open.onerror = () => reject(open.error);
      });
      for (const store of Array.from(db.objectStoreNames)) {
        out.push(
          await new Promise((resolve, reject) => {
            const all = db.transaction(store).objectStore(store).getAll();
            all.onsuccess = () => resolve(all.result);
            all.onerror = () => reject(all.error);
          }),
        );
      }
      db.close();
    }
    for (const name of await caches.keys()) {
      const cache = await caches.open(name);
      for (const request of await cache.keys()) {
        const answer = await cache.match(request);
        out.push(request.url, await answer?.text());
      }
    }
    return JSON.stringify(out);
  });
}

test.describe("errore e senza rete", () => {
  test("#544 CA-21: con un 500 c'è l'avviso con «Riprova»; tolto il guasto compaiono i risultati", async ({
    page,
    baseURL,
    nest,
  }) => {
    await seed544(nest);
    await openSearch(page, baseURL, nest);
    await failSearch(page);
    await typeSearch(page, "nuoto");
    await expect(alerts(page)).toContainText(ERROR_TEXT);
    await expect(allRows(page)).toHaveCount(0);
    await page.unroute(SEARCH_RPC);
    await alerts(page).getByRole("button", { name: "Riprova" }).click();
    await expect(rowsOf(page, "event")).toHaveCount(4);
    if (isMobile()) {
      await expect.poll(() => chipTexts(page)).toEqual(CHIPS_7);
    }
  });

  test("#544 CA-22: senza rete c'è l'avviso; al ritorno la ricerca riparte da sola e niente resta sul telefono", async ({
    page,
    baseURL,
    nest,
  }) => {
    await seed544(nest);
    await openWithRecents(page, baseURL, nest, ["bollo auto"]);
    // A first answer: the members of the Nest are read before the line drops.
    await typeSearch(page, "sof");
    await expect(rowsOf(page, "person")).toHaveCount(1);
    await page.context().setOffline(true);
    await typeSearch(page, "nuoto");
    const notice = surface(page).getByRole("alert").filter({ hasText: /\S/ });
    await expect(notice).toContainText(OFFLINE_TEXT);
    await expect(notice.getByRole("button", { name: "Riprova" })).toBeVisible();
    await expect(allRows(page)).toHaveCount(0);
    await expect.poll(() => recentTexts(page)).toEqual(["bollo auto"]);

    await page.context().setOffline(false);
    await expect(rowsOf(page, "event")).toHaveCount(4);
    await expect(notice).toHaveCount(0);
    if (isMobile()) {
      await expect.poll(() => chipTexts(page)).toEqual(CHIPS_7);
    }
    expect(await keptInBrowser(page)).not.toContain("Nuoto Sofia");
  });
});

test.describe("computer", () => {
  test("#544 CA-27: dalla barra, senza risultati, freccia e Invio su «come impegno» aprono Aggiungi", async ({
    page,
    baseURL,
    nest,
  }) => {
    onlyComputer();
    await nest.signIn(page, baseURL, "Marco");
    await page.goto("/casa/spesa");
    const lens = page.getByRole("link", { name: "Cerca", exact: true });
    await waitHydrated(lens);
    await lens.click();
    await expect(palette(page)).toBeVisible();
    await typeSearch(page, "idraulico");
    await expect(emptyTitle(page)).toHaveText("Niente con «idraulico»");
    await expect(palette(page).getByRole("option")).toHaveText([
      /Aggiungi «idraulico» alle cose da fare/,
      /Aggiungi «idraulico» come impegno/,
    ]);
    await field(page).press("ArrowDown");
    await expect(field(page)).toHaveAttribute(
      "aria-activedescendant",
      (await addEventRow(page).getAttribute("id")) ?? "",
    );
    await field(page).press("Enter");
    await expect(eventDialogOf(page)).toBeVisible();
    await expect(phraseOf(page)).toHaveValue("idraulico");
  });

  test("#544 CA-28: la palette mostra «Nuoto di agosto» con «finito» e non «Nuoto estivo»", async ({
    page,
    baseURL,
    nest,
  }) => {
    onlyComputer();
    await seedWindowEvents(nest);
    await openSearch(page, baseURL, nest, { clock: false });
    await typeSearch(page, "nuoto");
    await expect(titlesOf(page, "event")).toHaveText(["Nuoto di agosto"]);
    await expect(rowsOf(page, "event")).toContainText("· finito");
    await expect(palette(page).getByText("Nuoto estivo")).toHaveCount(0);
  });
});

test.describe("isolamento e privacy", () => {
  test("#544 CA-29: niente del Nest B, né a schermo né nelle risposte di rete", async ({
    page,
    baseURL,
    nest,
    bianchi,
  }) => {
    await seed544(nest);
    await createEvent(bianchi, "Giulia", {
      title: "Nuoto Nest B",
      day: d(2),
      from: "17:00",
      to: "18:00",
      members: ["Giulia"],
    });
    // The other Nest does have its data.
    const { data: theirs } = await bianchi.users["Giulia"]!.client.rpc(
      "search_household",
      { p_text: "nuoto" },
    );
    expect(JSON.stringify(theirs)).toContain("Nuoto Nest B");

    const answers: Promise<string>[] = [];
    page.on("response", (response) => {
      const type = response.request().resourceType();
      if (["script", "stylesheet", "font", "image"].includes(type)) return;
      answers.push(response.text().catch(() => ""));
    });
    await openSearch(page, baseURL, nest);
    await typeSearch(page, "nuoto");
    await expect(rowsOf(page, "event")).toHaveCount(4);
    await expect(surface(page).getByText("Nuoto Nest B")).toHaveCount(0);
    await typeSearch(page, "giulia");
    await expect(emptyTitle(page)).toHaveText("Niente con «giulia»");
    await expect(allRows(page)).toHaveCount(0);

    const bodies = await Promise.all(answers);
    expect(bodies.length).toBeGreaterThan(0);
    for (const body of bodies) {
      expect(body).not.toContain("Nuoto Nest B");
      expect(body).not.toContain("Giulia");
    }
  });

  test("#544 CA-30: il «Solo io» di Laura non c'è e gli impegni restano 4", async ({
    page,
    baseURL,
    nest,
  }) => {
    await seed544(nest);
    await createEvent(nest, "Laura", {
      title: "Nuoto Laura",
      day: d(3),
      from: "18:00",
      to: "19:00",
      members: ["Laura"],
      visibility: "private",
    });
    await openSearch(page, baseURL, nest);
    await typeSearch(page, "nuoto");
    await expect(titlesOf(page, "event")).toHaveText(EVENT_TITLES);
    await expect(surface(page).getByText("Nuoto Laura")).toHaveCount(0);
    if (isMobile()) {
      await expect.poll(() => chipTexts(page)).toEqual(CHIPS_7);
    }
  });

  test("#544 CA-31: il testo cercato non va nell'indirizzo; lo contiene solo il corpo della POST di ricerca", async ({
    page,
    baseURL,
    nest,
  }) => {
    await seed544(nest);
    const sent: { method: string; url: string; body: string }[] = [];
    page.on("request", (request) =>
      sent.push({
        method: request.method(),
        url: request.url(),
        body: request.postData() ?? "",
      }),
    );
    const visited: string[] = [];
    page.on("framenavigated", (frame) => visited.push(frame.url()));
    await openSearch(page, baseURL, nest);
    const search = recordSearch(page);
    await typeSearch(page, "nuoto");
    await expect(rowsOf(page, "event")).toHaveCount(4);
    await field(page).press("Enter");

    expect(search.calls.length).toBeGreaterThan(0);
    expect([page.url(), ...visited].join(" ")).not.toContain("nuoto");
    // On the computer Enter opens the first row: the address still holds no text.
    const withText = sent.filter((r) => /nuoto/i.test(`${r.url} ${r.body}`));
    expect(withText.length).toBeGreaterThan(0);
    for (const request of withText) {
      expect(request.method).toBe("POST");
      expect(request.url).toContain("/rest/v1/rpc/search_household");
      expect(request.url).not.toMatch(/nuoto/i);
    }
  });
});
