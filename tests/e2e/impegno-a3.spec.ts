import type { Page } from "@playwright/test";
import {
  blockingViolations,
  buttonOf,
  confirmDialog,
  detailPath,
  failRequests,
  fieldOf,
  holdRequests,
  recordBodies,
  RPC_DELETE,
  RPC_READ,
  RPC_UPDATE,
  toastOf,
  expect,
  test,
  type CasaNest,
} from "../fixtures/impegni";
import {
  addDays,
  dayNumber,
  dateText,
  romeDay,
  weekdayName,
} from "../fixtures/casa";
import { instant, textRx, dayLabel } from "../fixtures/impegni";
import { openWeek, weekLinks } from "../fixtures/percorso-impegni";

// Impegno (A3, #536): detail, «Cambia» of the rides, Modifica, delete with
// «Annulla», private events, «Da verificare», states and isolation. Every test
// builds its own throwaway Nests (Casa Bianchi: Giulia and Paolo have an
// account, Leo is a child, Anna an adult without account) and creates its
// events with the session of the author. Days are relative to today and always
// in the future.

test.use({ locale: "it-IT", reducedMotion: "reduce" });
test.describe.configure({ timeout: 120_000 });

const NUOTO = "Nuoto Leo";

/** First day of the series: a week from today, then every week for ten weeks. */
const FIRST = addDays(romeDay(), 7);
const SECOND = addDays(FIRST, 7);
const THIRD = addDays(FIRST, 14);
const UNTIL = addDays(FIRST, 70);

const isoWeekday = (day: string) => {
  const index = new Date(`${day}T12:00:00Z`).getUTCDay();
  return index === 0 ? 7 : index;
};

type Extra = {
  visibility?: "household" | "busy" | "selected";
  place?: string;
  notes?: string;
  escort?: string;
  pickup?: string;
  pickupUndecided?: boolean;
  members: string[];
  repeat?: boolean;
  allDay?: boolean;
  reminder?: number | null;
  unverified?: ("title" | "day" | "time" | "members" | "location")[];
  viewers?: string[];
  title?: string;
  day?: string;
  from?: string;
  to?: string;
  endDay?: string;
};

/** Creates an event with the session of `who`, with the columns of DB-1. */
async function create(
  nest: CasaNest,
  who: string,
  extra: Extra,
): Promise<string> {
  const id = (name: string) => {
    const found = nest.members[name];
    if (!found) throw new Error(`Membro di prova sconosciuto: ${name}`);
    return found;
  };
  const day = extra.day ?? FIRST;
  const user = nest.users[who];
  if (!user) throw new Error(`${who} non ha un account di prova`);
  const { data, error } = await user.client.rpc("create_event", {
    p_title: extra.title ?? NUOTO,
    p_starts_at: instant(day, extra.from ?? "17:00").toISOString(),
    p_ends_at: instant(extra.endDay ?? day, extra.to ?? "18:30").toISOString(),
    p_visibility: extra.visibility ?? "household",
    p_member_ids: extra.members.map(id),
    p_location: extra.place,
    p_notes: extra.notes,
    p_escort_member_id: extra.escort ? id(extra.escort) : undefined,
    p_pickup_member_id: extra.pickup ? id(extra.pickup) : undefined,
    p_pickup_undecided: extra.pickupUndecided,
    p_recurrence: extra.repeat ? "weekly" : "none",
    p_recurrence_weekdays: extra.repeat ? [isoWeekday(day)] : undefined,
    p_recurrence_until: extra.repeat ? UNTIL : undefined,
    p_all_day: extra.allDay,
    p_reminder_minutes_before: extra.reminder ?? undefined,
    p_unverified_fields: extra.unverified,
    p_viewer_ids: extra.viewers?.map(id),
  });
  if (error || typeof data !== "string") {
    throw new Error(`Impegno di prova non creato (${error?.code ?? "?"})`);
  }
  return data;
}

/** The nuoto of the requirements: every week, for Leo, Paolo takes, Giulia picks up. */
function createNuoto(nest: CasaNest, extra: Partial<Extra> = {}) {
  return create(nest, "Giulia", {
    members: ["Leo"],
    escort: "Paolo",
    pickup: "Giulia",
    place: "Piscina comunale",
    notes: "Portare cuffia e ciabatte",
    reminder: 30,
    repeat: true,
    ...extra,
  });
}

async function open(
  page: Page,
  baseURL: string | undefined,
  nest: CasaNest,
  who: string,
  id: string,
  day: string = FIRST,
) {
  await nest.signIn(page, baseURL, who);
  await page.goto(detailPath(id, day));
}

const h1 = (page: Page, name: string | RegExp) =>
  page.getByRole("heading", { level: 1, name });
const h2 = (page: Page, name: string) =>
  page.getByRole("heading", { level: 2, name, exact: true });
const row = (page: Page, testId: string) => page.getByTestId(testId);
const button = (page: Page, name: string) =>
  page.getByRole("button", { name, exact: true });
const editButton = (page: Page) => button(page, "Modifica");
const dialogOf = (page: Page, name: string) =>
  page.getByRole("dialog", { name, exact: true });

/** The phone shape: under 900 px (D8). */
const isPhoneShape = (page: Page) => (page.viewportSize()?.width ?? 0) < 900;
/** The X of a bottom sheet comes first among the buttons of a confirmation, with no text (#830). */
const closeOnPhone = (page: Page) => (isPhoneShape(page) ? [""] : []);

/** The occurrences of `day` that the database still has (Giulia's session). */
async function stillThere(nest: CasaNest, id: string, day: string) {
  const user = nest.users["Giulia"];
  if (!user) throw new Error("Giulia senza account");
  const { data, error } = await user.client.rpc("get_event_occurrence", {
    p_event_id: id,
    p_day: day,
  });
  if (error) throw new Error("Lettura dell'impegno di prova fallita");
  return Array.isArray(data) ? data.length : 0;
}

// ------------------------------------------------------------------ dettaglio

test.describe("dettaglio", () => {
  test("CA-1: titolo, giorno, sezioni e righe nell'ordine", async ({
    page,
    baseURL,
    bianchi,
  }) => {
    const id = await createNuoto(bianchi);
    await open(page, baseURL, bianchi, "Giulia", id, SECOND);
    await expect(h1(page, NUOTO)).toBeVisible();
    await expect(
      page.getByText(textRx(`${dayLabel(SECOND)}, dalle 17:00 alle 18:30`)),
    ).toBeVisible();
    const main = page.getByRole("main");
    await expect(main.getByRole("heading", { level: 2 })).toHaveText([
      "Chi porta e chi riprende",
      "Dettagli",
    ]);
    await expect(row(page, "impegno-riga-porta")).toContainText("Paolo");
    await expect(row(page, "impegno-riga-riprende")).toContainText("Giulia");
    const labels = main
      .locator(".impegno__righe .riga-dato__etichetta")
      .allTextContents();
    expect(await labels).toEqual([
      "Lo porta",
      "Lo riprende",
      "Per chi",
      "Dove",
      "Nota",
      "Chi lo vede",
      "Si ripete",
      "Avviso",
    ]);
    await expect(row(page, "impegno-riga-per-chi")).toContainText("Leo");
    await expect(row(page, "impegno-riga-dove")).toContainText(
      "Piscina comunale",
    );
    await expect(row(page, "impegno-riga-nota")).toContainText(
      "Portare cuffia e ciabatte",
    );
    await expect(row(page, "impegno-riga-chi-lo-vede")).toContainText(
      "Tutti in casa",
    );
    await expect(row(page, "impegno-riga-ripete")).toContainText(
      // «fino al 9 giugno», «fino all'8 marzo»; the year follows when the last
      // day is not in the current year («fino all'8 marzo 2027»).
      /Ogni \S+, fino (al |all')\d+°? \S+( \d{4})?/,
    );
    await expect(row(page, "impegno-riga-avviso")).toContainText(
      "30 minuti prima, a Paolo e a te",
    );
  });

  test("CA-2: «Indicazioni» apre le mappe in un'altra scheda, senza Referer", async ({
    page,
    baseURL,
    bianchi,
  }) => {
    const id = await createNuoto(bianchi);
    await open(page, baseURL, bianchi, "Giulia", id);
    const link = page.getByRole("link", {
      name: "Indicazioni per Piscina comunale, si apre in un'altra scheda",
      exact: true,
    });
    await expect(link).toHaveAttribute(
      "href",
      "https://www.google.com/maps/search/?api=1&query=Piscina%20comunale",
    );
    await expect(link).toHaveAttribute("target", "_blank");
    await expect(link).toHaveAttribute("rel", "noopener noreferrer");
  });

  test("CA-3: un impegno scarno non ha né la sezione dei viaggi né le righe vuote", async ({
    page,
    baseURL,
    bianchi,
  }) => {
    const id = await create(bianchi, "Giulia", {
      members: ["Giulia"],
      title: "Dentista",
    });
    await open(page, baseURL, bianchi, "Giulia", id);
    await expect(h1(page, "Dentista")).toBeVisible();
    await expect(h2(page, "Chi porta e chi riprende")).toHaveCount(0);
    for (const label of ["Dove", "Nota", "Si ripete", "Avviso"]) {
      await expect(
        page.locator(".riga-dato__etichetta", {
          hasText: new RegExp(`^${label}$`),
        }),
      ).toHaveCount(0);
    }
    await expect(row(page, "impegno-riga-chi-lo-vede")).toBeVisible();
  });

  test("CA-4: tutto il giorno", async ({ page, baseURL, bianchi }) => {
    const id = await create(bianchi, "Giulia", {
      members: ["Giulia"],
      title: "Gita",
      allDay: true,
      from: "00:00",
      to: "00:00",
      endDay: addDays(FIRST, 1),
    });
    await open(page, baseURL, bianchi, "Giulia", id);
    await expect(
      page.getByText(textRx(`${dayLabel(FIRST)}, tutto il giorno`)),
    ).toBeVisible();
  });

  test("CA-5: «Da decidere» senza pallino", async ({
    page,
    baseURL,
    bianchi,
  }) => {
    const id = await createNuoto(bianchi, {
      pickup: undefined,
      pickupUndecided: true,
    });
    await open(page, baseURL, bianchi, "Giulia", id);
    const pickup = row(page, "impegno-riga-riprende");
    await expect(pickup).toContainText("Da decidere");
    await expect(pickup.locator(".avatar")).toHaveCount(0);
  });

  test("CA-41: l'ordine del fuoco", async ({ page, baseURL, bianchi }) => {
    const id = await createNuoto(bianchi);
    await open(page, baseURL, bianchi, "Giulia", id);
    await expect(h1(page, NUOTO)).toBeVisible();
    // The order starts from «Indietro», then «Modifica» and the page.
    const back = page
      .getByRole("link", { name: "Indietro", exact: true })
      .or(page.getByRole("button", { name: "Indietro", exact: true }))
      .filter({ visible: true });
    await back.first().focus();
    const names: string[] = [];
    // From 1024 px the bar of the desktop has «Cerca» and «Notifiche» between.
    const shell =
      (page.viewportSize()?.width ?? 0) >= 1024 ? ["Cerca/", "Notifiche"] : [];
    for (let step = 0; step < 5 + shell.length; step++) {
      await page.keyboard.press("Tab");
      names.push(
        await page.evaluate(
          () =>
            document.activeElement?.getAttribute("aria-label") ??
            document.activeElement?.textContent ??
            "",
        ),
      );
    }
    expect(names.map((name) => name.trim())).toEqual([
      ...shell,
      "Modifica",
      "Cambia chi lo porta",
      "Cambia chi lo riprende",
      "Indicazioni per Piscina comunale, si apre in un'altra scheda",
      "Elimina l'impegno",
    ]);
  });
});

// ------------------------------------------------------- chi porta e riprende

test.describe("misure della pagina (#830)", () => {
  test("«Cambia» e «Indicazioni» arrivano al margine destro, senza padding laterale", async ({
    page,
    baseURL,
    bianchi,
  }) => {
    const id = await createNuoto(bianchi);
    await open(page, baseURL, bianchi, "Giulia", id, SECOND);
    await expect(h1(page, NUOTO)).toBeVisible();
    const actions = [
      button(page, "Cambia chi lo porta"),
      page.getByRole("link", { name: /^Indicazioni/ }),
    ];
    for (const action of actions) {
      await expect(action).toHaveCSS("padding-left", "0px");
      await expect(action).toHaveCSS("padding-right", "0px");
    }
    const edge = await page
      .locator(".impegno__righe")
      .first()
      .evaluate((list) => list.getBoundingClientRect().right);
    for (const action of actions) {
      const box = await action.boundingBox();
      expect(Math.round((box?.x ?? 0) + (box?.width ?? 0))).toBe(
        Math.round(edge),
      );
    }
  });

  test("telefono: il titolo sale di 12 px; computer: «Modifica» è a destra della colonna", async ({
    page,
    baseURL,
    bianchi,
  }) => {
    const id = await createNuoto(bianchi);
    await open(page, baseURL, bianchi, "Giulia", id, SECOND);
    await expect(h1(page, NUOTO)).toBeVisible();
    const main = page.getByRole("main");
    if (isPhoneShape(page)) {
      await expect(main).toHaveCSS("padding-top", "8px");
      return;
    }
    const modify = main.getByRole("button", { name: "Modifica", exact: true });
    await expect(modify).toHaveCSS("justify-self", "end");
    const column = await page
      .locator(".impegno")
      .evaluate((node) => node.getBoundingClientRect().right);
    const box = await modify.boundingBox();
    expect(Math.round((box?.x ?? 0) + (box?.width ?? 0))).toBe(
      Math.round(column),
    );
  });
});

test.describe("cambia chi porta e chi riprende", () => {
  test("CA-6: «Fatto» salva solo questa volta", async ({
    page,
    baseURL,
    bianchi,
  }) => {
    const id = await createNuoto(bianchi);
    await open(page, baseURL, bianchi, "Giulia", id, SECOND);
    await button(page, "Cambia chi lo porta").click();
    const sheet = dialogOf(page, "Chi porta e chi riprende");
    await expect(sheet).toBeVisible();
    await sheet
      .getByRole("group", { name: "Lo porta", exact: true })
      .getByRole("button", { name: "Giulia", exact: true })
      .click();
    await buttonOf(sheet, "Fatto").click();
    await expect(sheet).toBeHidden();
    await expect(toastOf(page, "Modifiche salvate")).toBeVisible();
    await expect(row(page, "impegno-riga-porta")).toContainText("Giulia");
    await page.goto(detailPath(id, THIRD));
    await expect(row(page, "impegno-riga-porta")).toContainText("Paolo");
  });

  test("CA-7: «Da decidere» in «Lo riprende»", async ({
    page,
    baseURL,
    bianchi,
  }) => {
    const id = await createNuoto(bianchi);
    await open(page, baseURL, bianchi, "Giulia", id, SECOND);
    await button(page, "Cambia chi lo riprende").click();
    const sheet = dialogOf(page, "Chi porta e chi riprende");
    await sheet
      .getByRole("group", { name: "Lo riprende", exact: true })
      .getByRole("button", { name: "Da decidere", exact: true })
      .click();
    await buttonOf(sheet, "Fatto").click();
    await expect(sheet).toBeHidden();
    await expect(row(page, "impegno-riga-riprende")).toContainText(
      "Da decidere",
    );
    const user = bianchi.users["Giulia"];
    const { data } = await user!.client.rpc("get_event_occurrence", {
      p_event_id: id,
      p_day: SECOND,
    });
    expect(data?.[0]?.pickup_undecided).toBe(true);
    expect(data?.[0]?.pickup_member_id).toBeNull();
  });

  test("CA-8: se il salvataggio non riesce il foglio resta aperto", async ({
    page,
    baseURL,
    bianchi,
  }) => {
    const id = await createNuoto(bianchi);
    await open(page, baseURL, bianchi, "Giulia", id, SECOND);
    await expect(h1(page, NUOTO)).toBeVisible();
    await page.route(RPC_UPDATE, (route) =>
      route.fulfill({ status: 500, body: "{}" }),
    );
    await button(page, "Cambia chi lo porta").click();
    const sheet = dialogOf(page, "Chi porta e chi riprende");
    await sheet
      .getByRole("group", { name: "Lo porta", exact: true })
      .getByRole("button", { name: "Giulia", exact: true })
      .click();
    await buttonOf(sheet, "Fatto").click();
    await expect(
      sheet.getByText(
        "Non riusciamo a salvare le modifiche. Controlla la connessione e riprova.",
        { exact: true },
      ),
    ).toBeVisible();
    await page.unrouteAll();
    await expect(row(page, "impegno-riga-porta")).toContainText("Paolo");
  });

  test("CA-9: chi vede un impegno «Solo io» altrui non ha «Cambia»", async ({
    page,
    baseURL,
    bianchi,
  }) => {
    const id = await createNuoto(bianchi, {
      visibility: "selected",
      viewers: ["Paolo"],
    });
    await open(page, baseURL, bianchi, "Paolo", id);
    await expect(h1(page, NUOTO)).toBeVisible();
    await expect(button(page, "Cambia chi lo porta")).toHaveCount(0);
    await expect(button(page, "Cambia chi lo riprende")).toHaveCount(0);
    await expect(row(page, "impegno-riga-chi-lo-vede")).toContainText(
      "Solo alcune persone",
    );
    await expect(button(page, "Cambia chi lo vede")).toHaveCount(0);
  });
});

// -------------------------------------------------------------------- modifica

test.describe("modifica", () => {
  test("CA-10: si apre «Modifica l'impegno» con i valori", async ({
    page,
    baseURL,
    bianchi,
  }) => {
    const id = await createNuoto(bianchi);
    await open(page, baseURL, bianchi, "Giulia", id, SECOND);
    await editButton(page).click();
    const sheet = dialogOf(page, "Modifica l'impegno");
    await expect(sheet).toBeVisible();
    await expect(fieldOf(sheet, "Titolo")).toHaveValue(NUOTO);
    await expect(fieldOf(sheet, "Dalle")).toHaveValue("17:00");
    await expect(fieldOf(sheet, "Alle")).toHaveValue("18:30");
    await expect(fieldOf(sheet, "Dove")).toHaveValue("Piscina comunale");
    await expect(
      sheet.getByRole("button", { name: "Elimina impegno" }),
    ).toHaveCount(0);
  });

  test("CA-11: il titolo vuoto dà l'errore e non parte nessun salvataggio", async ({
    page,
    baseURL,
    bianchi,
  }) => {
    const id = await create(bianchi, "Giulia", {
      members: ["Giulia"],
      title: "Dentista",
    });
    await open(page, baseURL, bianchi, "Giulia", id);
    await editButton(page).click();
    const sheet = dialogOf(page, "Modifica l'impegno");
    let writes = 0;
    page.on("request", (request) => {
      if (RPC_UPDATE.test(request.url()) && request.method() === "POST") {
        writes += 1;
      }
    });
    await fieldOf(sheet, "Titolo").fill("");
    await buttonOf(sheet, "Salva").click();
    await expect(
      sheet.getByText("Scrivi il titolo dell'impegno.", { exact: true }),
    ).toBeVisible();
    await expect(fieldOf(sheet, "Titolo")).toBeFocused();
    expect(writes).toBe(0);
  });

  test("CA-14: «Salva» senza cambiare niente chiude senza scrivere", async ({
    page,
    baseURL,
    bianchi,
  }) => {
    const id = await createNuoto(bianchi);
    await open(page, baseURL, bianchi, "Giulia", id, SECOND);
    await editButton(page).click();
    const sheet = dialogOf(page, "Modifica l'impegno");
    let writes = 0;
    page.on("request", (request) => {
      if (RPC_UPDATE.test(request.url()) && request.method() === "POST") {
        writes += 1;
      }
    });
    await buttonOf(sheet, "Salva").click();
    await expect(sheet).toBeHidden();
    expect(writes).toBe(0);
  });

  test("CA-15: «Salva solo questo» cambia una volta sola", async ({
    page,
    baseURL,
    bianchi,
  }) => {
    const id = await createNuoto(bianchi);
    await open(page, baseURL, bianchi, "Giulia", id, SECOND);
    await editButton(page).click();
    const sheet = dialogOf(page, "Modifica l'impegno");
    await fieldOf(sheet, "Dove").fill("Piscina nuova");
    await buttonOf(sheet, "Salva").click();
    const choice = confirmDialog(page);
    await expect(choice).toContainText(`Salvare le modifiche a «${NUOTO}»?`);
    await buttonOf(choice, "Salva solo questo").click();
    await expect(toastOf(page, "Modifiche salvate")).toBeVisible();
    await expect(row(page, "impegno-riga-dove")).toContainText("Piscina nuova");
    await page.goto(detailPath(id, THIRD));
    await expect(row(page, "impegno-riga-dove")).toContainText(
      "Piscina comunale",
    );
  });

  test("CA-16: «Salva tutti i prossimi» cambia anche le volte dopo", async ({
    page,
    baseURL,
    bianchi,
  }) => {
    const id = await createNuoto(bianchi);
    await open(page, baseURL, bianchi, "Giulia", id, SECOND);
    await editButton(page).click();
    const sheet = dialogOf(page, "Modifica l'impegno");
    await fieldOf(sheet, "Dove").fill("Piscina nuova");
    await buttonOf(sheet, "Salva").click();
    await buttonOf(confirmDialog(page), "Salva tutti i prossimi").click();
    await expect(toastOf(page, "Modifiche salvate")).toBeVisible();
    // The series is split at the saved day: read the next one by its new id.
    await expect(row(page, "impegno-riga-dove")).toContainText("Piscina nuova");
  });

  test("CA-18: un impegno singolo si salva subito", async ({
    page,
    baseURL,
    bianchi,
  }) => {
    const id = await create(bianchi, "Giulia", {
      members: ["Giulia"],
      title: "Dentista",
    });
    await open(page, baseURL, bianchi, "Giulia", id);
    await editButton(page).click();
    const sheet = dialogOf(page, "Modifica l'impegno");
    await fieldOf(sheet, "Titolo").fill("Dentista nuovo");
    await buttonOf(sheet, "Salva").click();
    await expect(confirmDialog(page)).toHaveCount(0);
    await expect(h1(page, "Dentista nuovo")).toBeVisible();
    await expect(toastOf(page, "Modifiche salvate")).toBeVisible();
  });

  test("CA-19: se il salvataggio non riesce il foglio tiene i valori scritti", async ({
    page,
    baseURL,
    bianchi,
  }) => {
    const id = await create(bianchi, "Giulia", {
      members: ["Giulia"],
      title: "Dentista",
    });
    await open(page, baseURL, bianchi, "Giulia", id);
    await expect(h1(page, "Dentista")).toBeVisible();
    await page.route(RPC_UPDATE, (route) =>
      route.fulfill({ status: 500, body: "{}" }),
    );
    await editButton(page).click();
    const sheet = dialogOf(page, "Modifica l'impegno");
    await fieldOf(sheet, "Titolo").fill("Dentista nuovo");
    await buttonOf(sheet, "Salva").click();
    await expect(
      sheet.getByText(
        "Non riusciamo a salvare le modifiche. Controlla la connessione e riprova.",
        { exact: true },
      ),
    ).toBeVisible();
    await expect(fieldOf(sheet, "Titolo")).toHaveValue("Dentista nuovo");
    await page.unrouteAll();
  });
});

// -------------------------------------------------------------------- elimina

test.describe("elimina", () => {
  test("CA-21 e CA-22: il dialogo, «Annulla» e Esc riportano il fuoco", async ({
    page,
    baseURL,
    bianchi,
  }) => {
    const id = await createNuoto(bianchi);
    await open(page, baseURL, bianchi, "Giulia", id, SECOND);
    const remove = button(page, "Elimina l'impegno");
    await remove.click();
    const dialog = confirmDialog(page);
    await expect(dialog).toHaveAccessibleName(`Eliminare «${NUOTO}»?`);
    // Giulia is who deletes: Leo and Paolo are who would not see it any more.
    await expect(dialog).toHaveAccessibleDescription(
      new RegExp(
        `^Si ripete ogni ${weekdayName(SECOND)}\\. (Leo e Paolo|Paolo e Leo) non lo vedranno più\\. Per qualche secondo potrai annullare\\.$`,
      ),
    );
    await expect(dialog.getByRole("button")).toHaveText([
      ...closeOnPhone(page),
      `Solo ${weekdayName(SECOND)} ${dayNumber(SECOND)}`,
      "Questo e tutti i prossimi",
      "Annulla",
    ]);
    await expect(buttonOf(dialog, "Annulla")).toBeFocused();
    await buttonOf(dialog, "Annulla").click();
    await expect(dialog).toBeHidden();
    await expect(remove).toBeFocused();
    await remove.click();
    await page.keyboard.press("Escape");
    await expect(confirmDialog(page)).toBeHidden();
    await expect(remove).toBeFocused();
    expect(await stillThere(bianchi, id, SECOND)).toBe(1);
  });

  test("CA-23, CA-24: «Solo …» porta al calendario e la richiesta parte dopo 5 secondi", async ({
    page,
    baseURL,
    bianchi,
  }) => {
    const id = await createNuoto(bianchi);
    await open(page, baseURL, bianchi, "Giulia", id, SECOND);
    await button(page, "Elimina l'impegno").click();
    await buttonOf(
      confirmDialog(page),
      `Solo ${weekdayName(SECOND)} ${dayNumber(SECOND)}`,
    ).click();
    await expect(page).toHaveURL(/\/calendario\?settimana=/);
    const toast = toastOf(
      page,
      // The app adds the year when the day is not in the current one.
      `Eliminato ${weekdayName(SECOND)} ${dateText(romeDay(), SECOND)}: ${NUOTO}.`,
    );
    await expect(toast).toBeVisible();
    await expect(toast.getByRole("button", { name: "Annulla" })).toBeVisible();
    // The Calendar already leaves the time out, but nothing has left yet.
    await expect(weekLinks(page, NUOTO)).toHaveCount(0);
    expect(await stillThere(bianchi, id, SECOND)).toBe(1);
    await expect
      .poll(() => stillThere(bianchi, id, SECOND), { timeout: 15_000 })
      .toBe(0);
    expect(await stillThere(bianchi, id, THIRD)).toBe(1);
    await openWeek(page, SECOND);
    await expect(weekLinks(page, NUOTO)).toHaveCount(0);
    await openWeek(page, THIRD);
    await expect(weekLinks(page, NUOTO)).toHaveCount(1);
  });

  test("CA-25: «Annulla» entro 5 secondi non cancella niente", async ({
    page,
    baseURL,
    bianchi,
  }) => {
    const id = await createNuoto(bianchi);
    await open(page, baseURL, bianchi, "Giulia", id, SECOND);
    await button(page, "Elimina l'impegno").click();
    await buttonOf(
      confirmDialog(page),
      `Solo ${weekdayName(SECOND)} ${dayNumber(SECOND)}`,
    ).click();
    const toast = toastOf(page, /Eliminato/);
    await toast.getByRole("button", { name: "Annulla" }).focus();
    await page.keyboard.press("Enter");
    await expect(toast).toBeHidden();
    // The time is back in the Calendar and stays there.
    await expect(weekLinks(page, NUOTO)).toHaveCount(1);
    await page.waitForTimeout(7_000);
    expect(await stillThere(bianchi, id, SECOND)).toBe(1);
    await expect(weekLinks(page, NUOTO)).toHaveCount(1);
  });

  test("CA-26: «Questo e tutti i prossimi»", async ({
    page,
    baseURL,
    bianchi,
  }) => {
    const id = await createNuoto(bianchi);
    await open(page, baseURL, bianchi, "Giulia", id, SECOND);
    await button(page, "Elimina l'impegno").click();
    await buttonOf(confirmDialog(page), "Questo e tutti i prossimi").click();
    // On the phone the button of the sheet sits where the message appears: a
    // pointer over the message stops its count, so it moves away.
    await page.mouse.move(0, 0);
    await expect(toastOf(page, /Eliminato da .* in poi/)).toBeVisible();
    await expect
      .poll(() => stillThere(bianchi, id, SECOND), { timeout: 15_000 })
      .toBe(0);
    expect(await stillThere(bianchi, id, THIRD)).toBe(0);
    expect(await stillThere(bianchi, id, FIRST)).toBe(1);
  });

  test("CA-27: un impegno singolo ha «Elimina» e «Annulla»", async ({
    page,
    baseURL,
    bianchi,
  }) => {
    const id = await create(bianchi, "Giulia", {
      members: ["Giulia", "Paolo"],
      title: "Cena",
    });
    await open(page, baseURL, bianchi, "Giulia", id);
    await button(page, "Elimina l'impegno").click();
    const dialog = confirmDialog(page);
    await expect(dialog).toContainText(
      "Paolo non lo vedrà più. Per qualche secondo potrai annullare.",
    );
    // A single event stays the centered dialog (k3-03), also on the phone.
    await expect(dialog).toHaveClass(/\bdialogo\b/);
    await expect(dialog.getByRole("button")).toHaveText(["Elimina", "Annulla"]);
  });

  test("#830: sul telefono la conferma è un foglio dal basso con la X e «Annulla» sottolineato; dal computer resta il dialogo", async ({
    page,
    baseURL,
    bianchi,
  }) => {
    const id = await createNuoto(bianchi);
    await open(page, baseURL, bianchi, "Giulia", id, SECOND);
    await button(page, "Elimina l'impegno").click();
    const dialog = confirmDialog(page);
    await expect(dialog).toBeVisible();
    await expect(dialog).toHaveAccessibleName(`Eliminare «${NUOTO}»?`);
    if (isPhoneShape(page)) {
      await expect(dialog).toHaveClass(/\bfoglio\b/);
      await expect(
        dialog.getByRole("button", { name: "Chiudi", exact: true }),
      ).toBeVisible();
      await expect(buttonOf(dialog, "Annulla")).toHaveCSS(
        "text-decoration-line",
        "underline",
      );
      await expect(buttonOf(dialog, "Annulla")).toBeFocused();
      await dialog.getByRole("button", { name: "Chiudi", exact: true }).click();
    } else {
      await expect(dialog).toHaveClass(/\bdialogo\b/);
      await expect(
        dialog.getByRole("button", { name: "Chiudi", exact: true }),
      ).toHaveCount(0);
      await buttonOf(dialog, "Annulla").click();
    }
    await expect(dialog).toBeHidden();
    await expect(button(page, "Elimina l'impegno")).toBeFocused();
    expect(await stillThere(bianchi, id, SECOND)).toBe(1);
  });

  test("CA-28: se l'eliminazione fallisce l'impegno resta e il messaggio lo dice", async ({
    page,
    baseURL,
    bianchi,
  }) => {
    const id = await createNuoto(bianchi);
    await open(page, baseURL, bianchi, "Giulia", id, SECOND);
    await expect(h1(page, NUOTO)).toBeVisible();
    await failRequests(page, RPC_DELETE);
    await button(page, "Elimina l'impegno").click();
    await buttonOf(
      confirmDialog(page),
      `Solo ${weekdayName(SECOND)} ${dayNumber(SECOND)}`,
    ).click();
    await expect(
      toastOf(
        page,
        "Non riusciamo a eliminare l'impegno. Controlla la connessione e riprova.",
      ),
    ).toBeVisible({ timeout: 15_000 });
    expect(await stillThere(bianchi, id, SECOND)).toBe(1);
    // The time is back in the Calendar.
    await expect(weekLinks(page, NUOTO)).toHaveCount(1);
    await page.unrouteAll();
  });
});

// --------------------------------------------------------------------- privato

test.describe("privato", () => {
  const call = (nest: CasaNest) =>
    create(nest, "Giulia", {
      members: ["Giulia"],
      title: "Call con Acme",
      visibility: "busy",
      place: "In videochiamata",
      day: addDays(romeDay(), 8),
      from: "16:00",
      to: "17:00",
    });

  test("CA-30: chi l'ha creato vede che cosa vedono gli altri", async ({
    page,
    baseURL,
    bianchi,
  }) => {
    const id = await call(bianchi);
    await open(page, baseURL, bianchi, "Giulia", id, addDays(romeDay(), 8));
    await expect(row(page, "impegno-riga-chi-lo-vede")).toContainText(
      "Solo io",
    );
    await expect(button(page, "Cambia chi lo vede")).toBeVisible();
    await expect(h2(page, "Che cosa vedono gli altri")).toBeVisible();
    const preview = page.getByTestId("impegno-anteprima");
    await expect(preview).toContainText("16:00");
    await expect(preview).toContainText("Occupato · Giulia");
    await expect(preview).toContainText("Fino alle 17:00");
    await expect(
      page.getByText(
        "Paolo, Leo e Anna vedono solo l'orario e la parola «occupato». Titolo, luogo e note restano tuoi. Vale anche per le notifiche.",
        { exact: true },
      ),
    ).toBeVisible();
  });

  /** «Lo porta» of the second time changed to Giulia alone: an exception. */
  async function makeException(page: Page) {
    await button(page, "Cambia chi lo porta").click();
    const rides = dialogOf(page, "Chi porta e chi riprende");
    await rides
      .getByRole("group", { name: "Lo porta", exact: true })
      .getByRole("button", { name: "Giulia", exact: true })
      .click();
    await buttonOf(rides, "Fatto").click();
    await expect(rides).toBeHidden();
    await expect(row(page, "impegno-riga-porta")).toContainText("Giulia");
  }

  /** The question over the sheet: which times change. */
  const askOf = (page: Page) =>
    page.getByRole("alertdialog", {
      name: `Salvare le modifiche a «${NUOTO}»?`,
      exact: true,
    });

  const eventIdOf = (page: Page) =>
    /\/impegni\/([^/?]+)/.exec(page.url())?.[1] ?? "";

  test("#833 su una serie: «Solo da questa volta in poi» divide la serie e non tocca le eccezioni", async ({
    page,
    baseURL,
    bianchi,
  }) => {
    const id = await createNuoto(bianchi, { visibility: "busy" });
    await open(page, baseURL, bianchi, "Giulia", id, SECOND);
    await makeException(page);

    await button(page, "Cambia chi lo vede").click();
    const sheet = dialogOf(page, "Chi lo vede");
    await expect(sheet).toBeVisible();
    await expect(dialogOf(page, "Modifica l'impegno")).toHaveCount(0);
    await sheet.getByRole("radio", { name: "Tutti in casa" }).click();
    await buttonOf(sheet, "Fatto").click();
    const ask = askOf(page);
    await expect(ask).toBeVisible();
    await buttonOf(ask, "Solo da questa volta in poi").click();
    await expect(sheet).toBeHidden();

    await expect(row(page, "impegno-riga-chi-lo-vede")).toContainText(
      "Tutti in casa",
    );
    await page.reload();
    await expect(row(page, "impegno-riga-chi-lo-vede")).toContainText(
      "Tutti in casa",
    );
    // The exception of this time is still there, and so is the rhythm.
    await expect(row(page, "impegno-riga-porta")).toContainText("Giulia");
    await page.goto(detailPath(eventIdOf(page), THIRD));
    await expect(row(page, "impegno-riga-chi-lo-vede")).toContainText(
      "Tutti in casa",
    );
    await expect(row(page, "impegno-riga-porta")).toContainText("Paolo");
    // The time before stays as it was.
    await page.goto(detailPath(id, FIRST));
    await expect(row(page, "impegno-riga-chi-lo-vede")).toContainText(
      "Solo io",
    );
  });

  test("#833 su una serie: «Tutto l'impegno» cambia anche le volte prima e non tocca le eccezioni", async ({
    page,
    baseURL,
    bianchi,
  }) => {
    const id = await createNuoto(bianchi, { visibility: "busy" });
    await open(page, baseURL, bianchi, "Giulia", id, SECOND);
    await makeException(page);

    await button(page, "Cambia chi lo vede").click();
    const sheet = dialogOf(page, "Chi lo vede");
    await sheet.getByRole("radio", { name: "Tutti in casa" }).click();
    await buttonOf(sheet, "Fatto").click();
    await buttonOf(askOf(page), "Tutto l'impegno").click();
    await expect(sheet).toBeHidden();
    await expect(row(page, "impegno-riga-chi-lo-vede")).toContainText(
      "Tutti in casa",
    );
    await expect(row(page, "impegno-riga-porta")).toContainText("Giulia");
    await page.goto(detailPath(id, FIRST));
    await expect(row(page, "impegno-riga-chi-lo-vede")).toContainText(
      "Tutti in casa",
    );
    await expect(row(page, "impegno-riga-porta")).toContainText("Paolo");
  });

  test("#833: «Tutto l'impegno» su una volta spostata da sola resta sul giorno in cui comincia", async ({
    page,
    baseURL,
    bianchi,
  }) => {
    const id = await createNuoto(bianchi, { visibility: "busy" });
    const movedDay = addDays(SECOND, 1);
    const giulia = bianchi.users["Giulia"];
    const paolo = bianchi.members["Paolo"];
    if (!giulia || !paolo) throw new Error("Nest di prova");
    const moved = await giulia.client.rpc("update_event_occurrence", {
      p_event_id: id,
      p_day: SECOND,
      p_title: NUOTO,
      p_starts_at: instant(movedDay, "17:00").toISOString(),
      p_ends_at: instant(movedDay, "18:30").toISOString(),
      p_location: "Piscina comunale",
      p_escort_member_id: paolo,
      p_notes: null,
    });
    expect(moved.error).toBeNull();

    await open(page, baseURL, bianchi, "Giulia", id, movedDay);
    await button(page, "Cambia chi lo vede").click();
    const sheet = dialogOf(page, "Chi lo vede");
    await sheet.getByRole("radio", { name: "Tutti in casa" }).click();
    await buttonOf(sheet, "Fatto").click();
    await buttonOf(askOf(page), "Tutto l'impegno").click();
    await expect(sheet).toBeHidden();
    await expect(row(page, "impegno-riga-chi-lo-vede")).toContainText(
      "Tutti in casa",
    );
    await expect(page).toHaveURL(new RegExp(`giorno=${movedDay}`));
    await expect(
      page.getByText(textRx(`${dayLabel(movedDay)}, dalle 17:00 alle 18:30`)),
    ).toBeVisible();
  });

  test("#833: senza persone scelte «Fatto» non salva; «Annulla» della scelta non cambia niente", async ({
    page,
    baseURL,
    bianchi,
  }) => {
    const id = await createNuoto(bianchi, { visibility: "busy" });
    await open(page, baseURL, bianchi, "Giulia", id, SECOND);
    await button(page, "Cambia chi lo vede").click();
    const sheet = dialogOf(page, "Chi lo vede");
    await sheet.getByRole("radio", { name: "Solo alcune persone" }).click();
    await expect(buttonOf(sheet, "Fatto")).toHaveAttribute(
      "aria-disabled",
      "true",
    );
    await buttonOf(sheet, "Fatto").click({ force: true });
    await expect(askOf(page)).toHaveCount(0);

    await sheet.getByRole("button", { name: "Paolo", exact: true }).click();
    await buttonOf(sheet, "Fatto").click();
    const ask = askOf(page);
    await ask.getByRole("button", { name: "Annulla", exact: true }).click();
    await expect(ask).toBeHidden();
    await expect(sheet).toBeVisible();
    await page.keyboard.press("Escape");
    await expect(sheet).toBeHidden();
    await expect(row(page, "impegno-riga-chi-lo-vede")).toContainText(
      "Solo io",
    );
  });

  test("#833 CA-2: la chiamata porta p_day = giorno aperto (da qui in poi) oppure nullo (tutto)", async ({
    page,
    baseURL,
    bianchi,
  }) => {
    const id = await createNuoto(bianchi, { visibility: "busy" });
    const calls: Record<string, unknown>[] = [];
    page.on("request", (request) => {
      if (
        request.method() === "POST" &&
        /\/rest\/v1\/rpc\/update_event_visibility/.test(request.url())
      ) {
        calls.push(JSON.parse(request.postData() ?? "{}"));
      }
    });
    await open(page, baseURL, bianchi, "Giulia", id, SECOND);

    await button(page, "Cambia chi lo vede").click();
    const first = dialogOf(page, "Chi lo vede");
    // From «Tutti in casa» the author has no «Cambia»: use «Solo alcune persone».
    await first.getByRole("radio", { name: "Solo alcune persone" }).click();
    await first.getByRole("button", { name: "Paolo", exact: true }).click();
    await buttonOf(first, "Fatto").click();
    await buttonOf(askOf(page), "Solo da questa volta in poi").click();
    await expect(first).toBeHidden();
    await expect(row(page, "impegno-riga-chi-lo-vede")).toContainText(
      "Solo alcune persone",
    );
    expect(calls).toHaveLength(1);
    expect(calls[0]).toMatchObject({
      p_event_id: id,
      p_day: SECOND,
      p_visibility: "selected",
    });

    await button(page, "Cambia chi lo vede").click();
    const second = dialogOf(page, "Chi lo vede");
    await second.getByRole("radio", { name: "Solo io" }).click();
    await buttonOf(second, "Fatto").click();
    await buttonOf(askOf(page), "Tutto l'impegno").click();
    await expect(second).toBeHidden();
    await expect(row(page, "impegno-riga-chi-lo-vede")).toContainText(
      "Solo io",
    );
    expect(calls).toHaveLength(2);
    expect(calls[1]).toMatchObject({ p_day: null, p_visibility: "busy" });
  });

  test("#833: errore del server, nessun dato perso", async ({
    page,
    baseURL,
    bianchi,
  }) => {
    const id = await createNuoto(bianchi, { visibility: "busy" });
    await open(page, baseURL, bianchi, "Giulia", id, SECOND);
    await button(page, "Cambia chi lo vede").click();
    const sheet = dialogOf(page, "Chi lo vede");
    await sheet.getByRole("radio", { name: "Tutti in casa" }).click();
    await buttonOf(sheet, "Fatto").click();
    await page.route("**/rest/v1/rpc/update_event_visibility*", (route) =>
      route.fulfill({ status: 500, body: "{}" }),
    );
    const ask = askOf(page);
    await buttonOf(ask, "Tutto l'impegno").click();
    await expect(
      ask.getByText(
        "Non riusciamo a salvare le modifiche. Controlla la connessione e riprova.",
        { exact: true },
      ),
    ).toBeVisible();
    await page.unrouteAll();
    await buttonOf(ask, "Tutto l'impegno").click();
    await expect(sheet).toBeHidden();
    await expect(row(page, "impegno-riga-chi-lo-vede")).toContainText(
      "Tutti in casa",
    );
  });

  test("CA-31: «Tutti in casa» toglie l'anteprima", async ({
    page,
    baseURL,
    bianchi,
  }) => {
    const id = await call(bianchi);
    await open(page, baseURL, bianchi, "Giulia", id, addDays(romeDay(), 8));
    await button(page, "Cambia chi lo vede").click();
    const sheet = dialogOf(page, "Chi lo vede");
    await sheet.getByRole("radio", { name: "Tutti in casa" }).click();
    await buttonOf(sheet, "Fatto").click();
    await expect(sheet).toBeHidden();
    await expect(row(page, "impegno-riga-chi-lo-vede")).toContainText(
      "Tutti in casa",
    );
    await expect(h2(page, "Che cosa vedono gli altri")).toHaveCount(0);
  });
});

// ----------------------------------------------------------------- da verificare

test.describe("da verificare", () => {
  test("CA-35 e CA-36: il riquadro, «Sì, confermo» e il ricaricamento", async ({
    page,
    baseURL,
    bianchi,
  }) => {
    const id = await create(bianchi, "Giulia", {
      members: ["Leo"],
      title: "Pizza",
      unverified: ["time", "members"],
    });
    await open(page, baseURL, bianchi, "Giulia", id, FIRST);
    await expect(
      page.getByText(
        "L'ora e «per chi» li abbiamo dedotti dalla tua frase. Vanno bene?",
      ),
    ).toBeVisible();
    await expect(row(page, "impegno-riga-ora")).toContainText(
      "17:00 · da verificare",
    );
    await expect(row(page, "impegno-riga-per-chi")).toContainText(
      "· da verificare",
    );
    await button(page, "Sì, confermo").click();
    await expect(page.getByTestId("impegno-da-verificare")).toHaveCount(0);
    await expect(row(page, "impegno-riga-ora")).toHaveCount(0);
    await page.reload();
    await expect(h1(page, "Pizza")).toBeVisible();
    await expect(page.getByTestId("impegno-da-verificare")).toHaveCount(0);
    await expect(page.getByText("· da verificare")).toHaveCount(0);
  });
});

// ------------------------------------------------------------ stati e isolamento

test.describe("stati e isolamento", () => {
  test("CA-37: durante la lettura c'è lo scheletro e «Modifica» è spento", async ({
    page,
    baseURL,
    bianchi,
  }) => {
    const id = await createNuoto(bianchi);
    await bianchi.signIn(page, baseURL, "Giulia");
    const release = await holdRequests(page, RPC_READ, "continue");
    await page.goto(detailPath(id, FIRST));
    await expect(page.locator('[aria-busy="true"]')).toBeVisible();
    await expect(editButton(page)).toHaveAttribute("aria-disabled", "true");
    release();
    await expect(h1(page, NUOTO)).toBeVisible();
  });

  test("CA-38: l'errore di lettura e «Riprova»", async ({
    page,
    baseURL,
    bianchi,
  }) => {
    const id = await createNuoto(bianchi);
    await bianchi.signIn(page, baseURL, "Giulia");
    await page.route(RPC_READ, (route) =>
      route.fulfill({ status: 500, body: "{}" }),
    );
    await page.goto(detailPath(id, FIRST));
    await expect(
      page.getByRole("heading", {
        level: 1,
        name: "Questa pagina non si è caricata",
      }),
    ).toBeVisible({ timeout: 30_000 });
    await page.unrouteAll();
    await button(page, "Riprova").click();
    await expect(h1(page, NUOTO)).toBeFocused();
  });

  test("CA-39: l'impegno eliminato altrove", async ({
    page,
    baseURL,
    bianchi,
  }) => {
    const id = await create(bianchi, "Giulia", {
      members: ["Giulia"],
      title: "Dentista",
    });
    await open(page, baseURL, bianchi, "Giulia", id);
    await editButton(page).click();
    const sheet = dialogOf(page, "Modifica l'impegno");
    await fieldOf(sheet, "Titolo").fill("Dentista nuovo");
    const user = bianchi.users["Giulia"];
    await user!.client.rpc("delete_event_occurrence", {
      p_event_id: id,
      p_day: FIRST,
      p_scope: "this",
    });
    await buttonOf(sheet, "Salva").click();
    await expect(
      page.getByRole("heading", {
        level: 1,
        name: "Questo impegno non c'è più",
      }),
    ).toBeVisible();
    await expect(
      page.getByRole("link", { name: "Vai al calendario", exact: true }),
    ).toBeVisible();
    // #830: the text starts at the margin of the page (no side padding) and
    // the icon is quiet, not red.
    const gone = page.getByRole("alert").filter({
      has: page.getByRole("heading", { name: "Questo impegno non c'è più" }),
    });
    await expect(gone).toHaveCSS("padding-left", "0px");
    await expect(gone).toHaveCSS("padding-right", "0px");
    const quiet = await gone
      .locator(".errore-pagina__icona")
      .evaluate((icon) => ({
        icon: getComputedStyle(icon).color,
        secondary: getComputedStyle(
          document.querySelector(".errore-pagina__testo") ?? icon,
        ).color,
      }));
    expect(quiet.icon).toBe(quiet.secondary);
  });

  test("CA-40: un altro Nest non vede nulla", async ({
    page,
    baseURL,
    bianchi,
    casa,
  }) => {
    const id = await createNuoto(bianchi);
    const bodies = recordBodies(page);
    await casa.signIn(page, baseURL, "Marco");
    await page.goto(detailPath(id, FIRST));
    await expect(
      page.getByRole("heading", {
        level: 1,
        name: "Questo impegno non c'è più",
      }),
    ).toBeVisible();
    const seen = `${await page.content()}\n${await bodies()}`;
    for (const secret of [NUOTO, "Piscina comunale", "Giulia", "Paolo"]) {
      expect(seen).not.toContain(secret);
    }
  });

  test("CA-42: nessuna violazione grave nel dettaglio, nel foglio e nel dialogo", async ({
    page,
    baseURL,
    bianchi,
  }) => {
    const id = await createNuoto(bianchi);
    await open(page, baseURL, bianchi, "Giulia", id, SECOND);
    await expect(h1(page, NUOTO)).toBeVisible();
    expect(await blockingViolations(page)).toEqual([]);
    await button(page, "Cambia chi lo porta").click();
    await expect(dialogOf(page, "Chi porta e chi riprende")).toBeVisible();
    expect(await blockingViolations(page)).toEqual([]);
    await page.keyboard.press("Escape");
    await expect(dialogOf(page, "Chi porta e chi riprende")).toBeHidden();
    await button(page, "Elimina l'impegno").click();
    await expect(confirmDialog(page)).toBeVisible();
    expect(await blockingViolations(page)).toEqual([]);
  });
});
