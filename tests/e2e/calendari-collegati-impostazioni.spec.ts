import type { Page } from "@playwright/test";
import {
  GOOGLE,
  SAVE_ERROR,
  alerts,
  at,
  calendarRow,
  eventBlocks,
  expect,
  expectSwitch,
  failCalendarWrites,
  linkFromPage,
  needsFake,
  openAccount,
  openCalendars,
  openDay,
  rowChoice,
  rowSummary,
  rowSwitch,
  test,
  tomorrow,
  visibilityButton,
  waitHydrated,
  withEvents,
  withLinker,
  type Linker,
} from "../fixtures/calendari-collegati";

// «Calendari collegati» (#34, parte 1; sola lettura con A12, #545): gli
// interruttori «Porta …» (CA-12 ... CA-14), i calendari di sola lettura e il
// blocco «Come si vede …». Fornitore finto, utenti usa e getta; gli orari sono
// sempre calcolati dal giorno in cui gira il test.

test.use({ locale: "it-IT", timezoneId: "Europe/Rome" });
test.describe.configure({ timeout: 90_000 });

const TENNIS = "Tennis con Luca";

/** U linked to the standard Google, on the page of the account. */
async function linked(
  ctx: Linker,
  page: Page,
  events: Parameters<typeof withEvents>[1] = {},
) {
  await ctx.prepare(withEvents(GOOGLE, events));
  await ctx.signIn(page);
  await linkFromPage(page, "google");
  return openAccount(page, "google");
}

/** Back on the account page after visiting another page. */
async function reopen(page: Page) {
  await openCalendars(page);
  return openAccount(page, "google");
}

const tennisEvents = (day: string) => ({
  tennis: [
    {
      id: "tennis-1",
      title: TENNIS,
      startsAt: at(day, 18),
      endsAt: at(day, 19, 30),
    },
  ],
});

test.describe("interruttori", () => {
  test("CA-12: accendere «Porta Tennis» lo mostra acceso, lo conserva e porta l'impegno in /calendario", async ({
    page,
    baseURL,
  }) => {
    needsFake();
    await withLinker(baseURL, async (u) => {
      const day = tomorrow();
      const main = await linked(u, page, tennisEvents(day));
      const row = calendarRow(main, "Tennis");
      await expect(rowSummary(row)).toHaveText("Non portato");
      await waitHydrated(rowSwitch(row, "Tennis"));
      await rowSwitch(row, "Tennis").click();
      await expectSwitch(row, "Tennis", true);
      await expect(rowSummary(row)).toHaveText(
        "Gli altri vedono solo «occupato»",
      );

      await u.waitForEvents(TENNIS, 1);
      const again = calendarRow(await reopen(page), "Tennis");
      await expectSwitch(again, "Tennis", true);

      await openDay(page, day);
      await expect(eventBlocks(page, TENNIS)).toHaveCount(1);
    });
  });

  test("CA-13: spegnere «Porta Tennis» toglie l'impegno da /calendario e dal database, e «Annulla» lo riaccende", async ({
    page,
    baseURL,
  }) => {
    needsFake();
    await withLinker(baseURL, async (u) => {
      const day = tomorrow();
      const main = await linked(u, page, tennisEvents(day));
      const row = calendarRow(main, "Tennis");
      await waitHydrated(rowSwitch(row, "Tennis"));
      await rowSwitch(row, "Tennis").click();
      await expectSwitch(row, "Tennis", true);
      await u.waitForEvents(TENNIS, 1);

      const same = calendarRow(await reopen(page), "Tennis");
      await waitHydrated(rowSwitch(same, "Tennis"));
      await rowSwitch(same, "Tennis").click();
      await expectSwitch(same, "Tennis", false);
      await expect(rowSummary(same)).toHaveText("Non portato");
      await expect(
        page.getByRole("button", { name: "Annulla", exact: true }),
      ).toBeVisible();

      await u.waitForEvents(TENNIS, 0);
      await openDay(page, day);
      await expect(eventBlocks(page, TENNIS)).toHaveCount(0);
    });
  });

  test("CA-14: se il salvataggio dell'interruttore fallisce, l'interruttore torna spento e compare l'errore", async ({
    page,
    baseURL,
  }) => {
    needsFake();
    await withLinker(baseURL, async (u) => {
      const main = await linked(u, page);
      const row = calendarRow(main, "Tennis");
      await waitHydrated(rowSwitch(row, "Tennis"));
      await failCalendarWrites(page);
      await rowSwitch(row, "Tennis").click();

      await expect(alerts(page).filter({ hasText: SAVE_ERROR })).toBeVisible();
      await expectSwitch(row, "Tennis", false);
      await expect(rowSummary(row)).toHaveText("Non portato");
    });
  });

  test("CA-15: un calendario di sola lettura sul servizio si porta come gli altri", async ({
    page,
    baseURL,
  }) => {
    needsFake();
    await withLinker(baseURL, async (u) => {
      const main = await linked(u, page);
      const row = calendarRow(main, "Festività in Italia");
      await waitHydrated(rowSwitch(row, "Festività in Italia"));
      const directions = async () =>
        (await u.calendars()).map((c) => `${c.name} ${c.direction}`).sort();
      const before = await directions();
      await rowSwitch(row, "Festività in Italia").click();
      await expectSwitch(row, "Festività in Italia", true);
      await expect(rowSummary(row)).toHaveText(
        "Gli altri vedono solo «occupato»",
      );
      // The app never writes a direction (#545).
      expect(await directions()).toEqual(before);
    });
  });
});

test.describe("come si vede un calendario", () => {
  test("CA-5 (#545): toccare una riga la sceglie, il segmento salva al tocco e resta dopo il ricaricamento", async ({
    page,
    baseURL,
  }) => {
    needsFake();
    await withLinker(baseURL, async (u) => {
      const main = await linked(u, page);
      const tennis = calendarRow(main, "Tennis");
      await waitHydrated(rowSwitch(tennis, "Tennis"));
      // With one calendar on there is nothing to choose.
      await expect(rowChoice(calendarRow(main, "Personale"))).toHaveCount(0);
      await rowSwitch(tennis, "Tennis").click();
      await expectSwitch(tennis, "Tennis", true);

      await rowChoice(tennis).click();
      await expect(rowChoice(tennis)).toHaveAttribute("aria-pressed", "true");
      await visibilityButton(page, "Tennis", "Con il titolo").click();
      await expect(rowSummary(tennis)).toHaveText("Gli altri vedono il titolo");
      await expect
        .poll(
          async () =>
            (await u.calendars()).find((c) => c.name === "Tennis")?.visibility,
        )
        .toBe("household");
      // «Personale» keeps its own choice.
      expect(
        (await u.calendars()).find((c) => c.name === "Personale")?.visibility,
      ).toBe("busy");

      const again = await reopen(page);
      await expect(rowSummary(calendarRow(again, "Tennis"))).toHaveText(
        "Gli altri vedono il titolo",
      );
    });
  });

  test("CA-20: se il salvataggio del segmento fallisce torna com'era e compare l'errore", async ({
    page,
    baseURL,
  }) => {
    needsFake();
    await withLinker(baseURL, async (u) => {
      await linked(u, page);
      const title = visibilityButton(page, "Personale", "Con il titolo");
      const busy = visibilityButton(page, "Personale", "Solo «occupato»");
      await waitHydrated(title);
      await failCalendarWrites(page);
      await title.click();

      await expect(alerts(page).filter({ hasText: SAVE_ERROR })).toBeVisible();
      await expect(busy).toHaveAttribute("aria-pressed", "true");
      await expect(title).toHaveAttribute("aria-pressed", "false");
    });
  });

  test("senza calendari accesi il blocco non c'è", async ({
    page,
    baseURL,
  }) => {
    needsFake();
    await withLinker(baseURL, async (u) => {
      const main = await linked(u, page);
      const row = calendarRow(main, "Personale");
      await waitHydrated(rowSwitch(row, "Personale"));
      await expect(
        page.getByRole("group", { name: "Come si vede «Personale»" }),
      ).toBeVisible();
      await rowSwitch(row, "Personale").click();
      await expectSwitch(row, "Personale", false);
      await expect(
        page.getByRole("group", { name: /^Come si vede/ }),
      ).toHaveCount(0);
    });
  });
});

test.describe("computer e telefono", () => {
  test("senza rete gli interruttori e i segmenti restano raggiungibili e non fanno niente", async ({
    page,
    baseURL,
    context,
  }) => {
    needsFake();
    await withLinker(baseURL, async (u) => {
      const main = await linked(u, page);
      const row = calendarRow(main, "Tennis");
      await waitHydrated(rowSwitch(row, "Tennis"));
      await context.setOffline(true);
      await expect(page.getByRole("main")).toContainText("Sei offline.");
      await expect(rowSwitch(row, "Tennis")).toHaveAttribute(
        "aria-disabled",
        "true",
      );
      await rowSwitch(row, "Tennis").click({ force: true });
      await expectSwitch(row, "Tennis", false);
      await expect(
        visibilityButton(page, "Personale", "Con il titolo"),
      ).toHaveAttribute("aria-disabled", "true");
      await context.setOffline(false);
    });
  });
});
