import { capitalise, setClock, weekdayName } from "../fixtures/casa";
import { createEvent, type EventSpec } from "../fixtures/impegni";
import {
  alertWith,
  assign,
  at,
  bell,
  day,
  EMPTY,
  expect,
  failRequests,
  holdRequests,
  isMobileProject,
  loaded,
  markAllButton,
  newRows,
  notificationRows,
  open,
  PATH,
  REST_NOTIFICATIONS,
  retime,
  rowOf,
  rows,
  runJob,
  section,
  stamp,
  subOf,
  summaryRows,
  test,
  toast,
  unreadCount,
  reload,
  RPC_MARK_READ,
  type CasaNest,
} from "../fixtures/notifiche";

// Notifiche (#39, redrawn by #543), list, states, read and unread, bell:
// CA-22 ... CA-32 and CA-56. The clock of the browser is on T, the most recent
// Tuesday. Every test builds its own throwaway Nest. «Read» and «unread» show
// in «In casa», filled here with changes of time made by Paolo.

test.use({ locale: "it-IT", timezoneId: "Europe/Rome" });

const FIRMARE = "Firmare autorizzazione gita";
const ERROR_TITLE = "Questa pagina non si è caricata";
const ERROR_TEXT =
  "Controlla la connessione e riprova. Se il problema resta, torna a Oggi.";

/** Paolo moves an event with Giulia: a row of «In casa» for her. */
async function moved(
  nest: CasaNest,
  title: string,
  createdAt: Date,
  readAt?: Date,
): Promise<void> {
  const spec: EventSpec = {
    title,
    day: day(2),
    from: "17:00",
    to: "18:00",
    members: ["Giulia"],
  };
  const id = await createEvent(nest, "Paolo", spec);
  await retime(nest, "Paolo", id, spec, { from: "18:00", to: "19:00" });
  await stamp(nest, { event_id: id }, { createdAt, readAt });
}

test.describe("elenco", () => {
  test("CA-22: le righe vanno dalla più recente; quelle di «In casa» dicono quando sono arrivate", async ({
    page,
    baseURL,
    nest,
  }) => {
    await assign(nest, "Cosa uno", { when: at(0, "14:20") });
    await assign(nest, "Cosa due", { when: at(-1, "08:00") });
    await moved(nest, "Nuoto", at(-1, "19:05"));
    await moved(nest, "Calcio", at(-3, "12:00"));
    await open(page, baseURL, nest, "Giulia", { time: at(0, "15:00") });

    await expect(section(page, "tocca").getByTestId("notifica")).toContainText([
      "Cosa uno",
      "Cosa due",
    ]);
    const home = section(page, "casa").getByTestId("notifica");
    await expect(home).toContainText(["Nuoto", "Calcio"]);
    await expect(subOf(home.nth(0))).toHaveText("Ieri, 19:05");
    await expect(subOf(home.nth(1))).toHaveText(
      `${capitalise(weekdayName(day(-3)))}, 12:00`,
    );
  });

  test("CA-23: «N da leggere», il pallino e «Da leggere.» solo sulle non lette", async ({
    page,
    baseURL,
    nest,
  }) => {
    await moved(nest, "Nuoto", at(-1, "09:00"));
    await moved(nest, "Calcio", at(-1, "10:00"));
    await moved(nest, "Danza", at(-2, "09:00"), at(-2, "20:00"));
    await open(page, baseURL, nest, "Giulia", { time: at(0, "15:00") });

    await expect(
      page.getByRole("heading", { level: 2, name: "In casa, 2 da leggere" }),
    ).toBeVisible();
    await expect(newRows(page)).toHaveCount(2);
    await expect(page.locator(".notifica__punto")).toHaveCount(2);
    await expect(rowOf(page, "Danza").getByText("Da leggere.")).toHaveCount(0);
  });

  test("CA-24: si vedono le notifiche degli ultimi 30 giorni e la pulizia toglie le più vecchie dal database", async ({
    page,
    baseURL,
    nest,
  }) => {
    await assign(nest, "Cosa vecchia", { when: at(-31, "12:00") });
    await assign(nest, "Cosa recente", { when: at(-29, "12:00") });
    await open(page, baseURL, nest, "Giulia");

    await expect(rows(page)).toHaveCount(1);
    await expect(rowOf(page, "Cosa recente")).toHaveCount(1);
    await expect(rowOf(page, "Cosa vecchia")).toHaveCount(0);

    expect(await runJob(nest, "purge", at(0, "12:00"))).toBe(1);
    const left = await notificationRows(nest, "Giulia");
    expect(left).toHaveLength(1);
    expect(new Date(left[0]?.created_at ?? "").getTime()).toBe(
      at(-29, "12:00").getTime(),
    );
  });
});

test.describe("stati", () => {
  test("CA-25 (vuoto): senza notifiche c'è «Niente di nuovo», senza riepilogo, sezioni e piede", async ({
    page,
    baseURL,
    solo,
  }) => {
    await open(page, baseURL, solo, "Rita");

    await expect(
      page.getByRole("heading", { level: 2, name: EMPTY }),
    ).toBeVisible();
    await expect(
      page.getByText(
        "Qui arrivano gli avvisi degli impegni, le scadenze e quello che gli altri cambiano in casa.",
      ),
    ).toBeVisible();
    await expect(rows(page)).toHaveCount(0);
    await expect(summaryRows(page)).toHaveCount(0);
    await expect(page.getByRole("heading", { level: 2 })).toHaveCount(1);
    await expect(markAllButton(page)).toHaveCount(0);
  });

  test("CA-26 (caricamento): scheletri con «Caricamento in corso», e l'intestazione è già quella giusta", async ({
    page,
    baseURL,
    nest,
  }) => {
    await assign(nest, FIRMARE, { when: at(0, "09:00") });
    await setClock(page, at(0, "12:00"));
    await nest.signIn(page, baseURL, "Giulia");
    const release = await holdRequests(page, REST_NOTIFICATIONS, "GET");
    await page.goto(PATH);

    // Two containers can coexist for an instant (loading.tsx and the page).
    const group = page
      .locator('[aria-busy="true"][aria-live="polite"]')
      .first();
    await expect(group).toBeVisible();
    await expect(group).toContainText("Caricamento in corso");
    await expect(
      page.getByRole("heading", { level: 1, name: "Notifiche" }),
    ).toBeVisible();
    if (isMobileProject()) {
      await expect(
        page.getByRole("link", { name: "Impostazioni delle notifiche" }),
      ).toBeVisible();
    }
    await expect(markAllButton(page)).toHaveCount(0);

    release();
    await loaded(page);
    await expect(rowOf(page, FIRMARE)).toBeVisible();
  });

  test("CA-27 (errore): se la lettura risponde 500 c'è l'errore di pagina, e «Riprova» mostra l'elenco", async ({
    page,
    baseURL,
    nest,
  }) => {
    await assign(nest, FIRMARE, { when: at(0, "09:00") });
    await setClock(page, at(0, "12:00"));
    await nest.signIn(page, baseURL, "Giulia");
    const restore = await failRequests(
      page,
      REST_NOTIFICATIONS,
      "GET",
      "server",
    );
    await page.goto(PATH);
    await loaded(page);

    await expect(page.getByText(ERROR_TITLE)).toBeVisible();
    await expect(page.getByText(ERROR_TEXT)).toBeVisible();
    await expect(page.getByRole("button", { name: "Riprova" })).toBeVisible();
    await expect(
      page.getByRole("link", { name: "Torna a Oggi" }),
    ).toHaveAttribute("href", "/oggi");
    await expect(rows(page)).toHaveCount(0);
    await expect(page.getByText("boom")).toHaveCount(0);
    // The frame stays: the settings on mobile, the bell on desktop.
    if (isMobileProject()) {
      await expect(
        page.getByRole("link", { name: "Impostazioni delle notifiche" }),
      ).toBeVisible();
    } else {
      await expect(bell(page)).toBeVisible();
    }

    await restore();
    await page.getByRole("button", { name: "Riprova" }).click();
    await expect(rowOf(page, FIRMARE)).toBeVisible();
    await expect(page.getByText(ERROR_TITLE)).toHaveCount(0);
  });

  test("CA-56: aprendo la pagina senza rete si vede l'errore di pagina e nessuna riga", async ({
    page,
    baseURL,
    nest,
  }) => {
    await assign(nest, FIRMARE, { when: at(0, "09:00") });
    await setClock(page, at(0, "12:00"));
    await nest.signIn(page, baseURL, "Giulia");
    await failRequests(page, /\/rest\/v1\//, "GET", "network");
    await failRequests(page, /\/rest\/v1\//, "POST", "network");
    await page.goto(PATH);
    await loaded(page);

    await expect(page.getByText(ERROR_TITLE)).toBeVisible();
    await expect(page.getByText(ERROR_TEXT)).toBeVisible();
    await expect(page.getByRole("button", { name: "Riprova" })).toBeVisible();
    await expect(
      page.getByRole("link", { name: "Torna a Oggi" }),
    ).toBeVisible();
    await expect(rows(page)).toHaveCount(0);
  });
});

test.describe("letta e non letta", () => {
  test("CA-28: la campanella conta le nuove, la pagina le mostra col pallino e alla visita dopo sono lette", async ({
    page,
    baseURL,
    nest,
  }) => {
    await moved(nest, "Nuoto", at(-1, "09:00"));
    await moved(nest, "Calcio", at(-1, "10:00"));
    await open(page, baseURL, nest, "Giulia", { path: "/oggi", pause: false });

    const counted = page.getByRole("link", { name: "Notifiche, 2 nuove" });
    await expect(counted).toBeVisible();
    await expect(counted.locator(".btn-icona__punto")).toHaveCount(1);

    await counted.click();
    await expect(page).toHaveURL(/\/notifiche$/);
    await expect(rows(page)).toHaveCount(2);
    await expect(newRows(page)).toHaveCount(2);

    // Opening the page marks them read; wait for it before the next visit.
    await expect.poll(() => unreadCount(nest, "Giulia")).toBe(0);
    await reload(page);
    await expect(rows(page)).toHaveCount(2);
    await expect(newRows(page)).toHaveCount(0);

    await page.goto("/oggi");
    await loaded(page);
    const quiet = page.getByRole("link", { name: "Notifiche", exact: true });
    await expect(quiet).toBeVisible();
    await expect(quiet.locator(".btn-icona__punto")).toHaveCount(0);
  });

  test("CA-29: una notifica nata dopo l'apertura compare alla visita dopo, col pallino; quella di prima no", async ({
    page,
    baseURL,
    nest,
  }) => {
    await moved(nest, "Nuoto", at(-1, "09:00"));
    await open(page, baseURL, nest, "Giulia", { pause: false });
    await expect(newRows(page)).toContainText(["Nuoto"]);
    await expect.poll(() => unreadCount(nest, "Giulia")).toBe(0);

    await moved(nest, "Calcio", at(-1, "10:00"));
    await reload(page);
    await expect(rows(page)).toHaveCount(2);
    await expect(newRows(page)).toHaveCount(1);
    await expect(newRows(page)).toContainText(["Calcio"]);
  });

  test("CA-30: «Segna tutte come lette» toglie subito pallini, «3 da leggere» e pallino della campanella", async ({
    page,
    baseURL,
    nest,
  }) => {
    test.skip(isMobileProject(), "Il bottone c'è solo a 1280 px");
    for (const [title, time] of [
      ["Nuoto", "09:00"],
      ["Calcio", "10:00"],
      ["Danza", "11:00"],
    ] as const) {
      await moved(nest, title, at(-1, time));
    }
    await open(page, baseURL, nest, "Giulia");

    await expect(newRows(page)).toHaveCount(3);
    await expect(
      page.getByRole("heading", { level: 2, name: "In casa, 3 da leggere" }),
    ).toBeVisible();
    await expect(
      page.getByRole("link", { name: "Notifiche, 3 nuove" }),
    ).toBeVisible();

    const button = markAllButton(page);
    await expect(button).toBeEnabled();
    await button.click();

    await expect(newRows(page)).toHaveCount(0);
    await expect(
      page.getByRole("heading", { level: 2, name: "In casa", exact: true }),
    ).toBeVisible();
    const quiet = page.getByRole("link", { name: "Notifiche", exact: true });
    await expect(quiet).toBeVisible();
    await expect(quiet.locator(".btn-icona__punto")).toHaveCount(0);
    await expect(button).toHaveAttribute("aria-disabled", "true");
    await expect(button).toBeFocused();
    await expect(
      page.getByRole("status").filter({
        hasText: "Tutte le notifiche sono segnate come lette.",
      }),
    ).toHaveCount(1);
    await expect(toast(page)).toHaveCount(0);
    await expect.poll(() => unreadCount(nest, "Giulia")).toBe(0);
  });

  test("CA-31 (errore): se il salvataggio non riesce i pallini restano, compare l'avviso e il bottone torna attivo con il fuoco", async ({
    page,
    baseURL,
    nest,
  }) => {
    test.skip(isMobileProject(), "Il bottone c'è solo a 1280 px");
    await moved(nest, "Nuoto", at(-1, "09:00"));
    await moved(nest, "Calcio", at(-1, "10:00"));
    await open(page, baseURL, nest, "Giulia");
    await expect(newRows(page)).toHaveCount(2);

    const button = markAllButton(page);
    const restore = await failRequests(page, RPC_MARK_READ, "POST", "server");
    await button.click();

    await expect(
      alertWith(
        page,
        "Non siamo riusciti a segnare le notifiche come lette per un problema nostro. Riprova tra qualche minuto.",
      ),
    ).toBeVisible();
    await expect(newRows(page)).toHaveCount(2);
    await expect(button).toBeEnabled();
    await expect(button).not.toHaveAttribute("aria-disabled", "true");
    await expect(button).toBeFocused();

    await restore();
    await failRequests(page, RPC_MARK_READ, "POST", "network");
    await button.click();
    await expect(
      alertWith(
        page,
        "Non siamo riusciti a segnare le notifiche come lette. Controlla la connessione e riprova.",
      ),
    ).toBeVisible();
    await expect(newRows(page)).toHaveCount(2);
    await expect(button).toBeFocused();
  });

  test("CA-32: a 390 c'è il link alle impostazioni in alto e non «Segna tutte»; a 1280 c'è il piede e la campanella è la pagina corrente", async ({
    page,
    baseURL,
    nest,
  }) => {
    await assign(nest, FIRMARE, { when: at(0, "09:00") });
    await open(page, baseURL, nest, "Giulia");

    await expect(page).toHaveTitle("FamilyNest · Notifiche");
    await expect(page.getByRole("heading", { level: 1 })).toHaveText(
      "Notifiche",
    );
    if (isMobileProject()) {
      await expect(markAllButton(page)).toHaveCount(0);
      await expect(
        page.getByRole("link", { name: "Impostazioni delle notifiche" }),
      ).toHaveAttribute("href", "/impostazioni/notifiche");
    } else {
      await expect(markAllButton(page)).toBeVisible();
      await expect(
        page
          .getByRole("main")
          .getByRole("link", { name: "Impostazioni", exact: true }),
      ).toHaveAttribute("href", "/impostazioni/notifiche");
      await expect(
        page.getByRole("link", { name: "Notifiche", exact: true }),
      ).toHaveAttribute("aria-current", "page");
    }
  });
});
