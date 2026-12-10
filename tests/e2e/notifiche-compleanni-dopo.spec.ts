import AxeBuilder from "@axe-core/playwright";
import {
  alertRows,
  AGE,
  capitalDay,
  d,
  dAt,
  expect,
  laterButton,
  nonnaAnnaAlert,
  openAt,
  prepareLink,
  refuseSnooze,
  RPC_SNOOZE,
  runBirthdays,
  expectSentence,
  sofiaAlert,
  test,
  userOf,
  withPageAt,
} from "../fixtures/notifiche-compleanni";
import {
  alertWith,
  failRequests,
  reload,
  rows,
  textOf,
  toast,
} from "../fixtures/notifiche";

// Notifiche (#715, PR #728): «Prepara la lista» e «Dopo», CA-10 ... CA-14 e
// CA-25 (accessibilità). «Dopo» è giudicato dal database con l'orologio vero:
// per questo D è oggi (CA-17 e CA-18 della DB-11b #716 sono in
// notifiche-compleanni-stati.spec.ts).

test.use({ locale: "it-IT", timezoneId: "Europe/Rome" });

const GONE = "Questo avviso non si può più rimandare.";
const NETWORK =
  "Non siamo riusciti a rimandare l'avviso. Controlla la connessione e riprova.";
const SERVER =
  "Non siamo riusciti a rimandare l'avviso per un problema nostro. Riprova tra qualche minuto.";

test.describe("«Dopo» sull'avviso del compleanno di un figlio", () => {
  test("CA-10: «Dopo» toglie il bottone, porta il fuoco su «Prepara la lista», mostra il toast e scrive snoozed_at", async ({
    page,
    baseURL,
    casa,
  }) => {
    await sofiaAlert(casa);
    await openAt(page, baseURL, casa, "Marco", 0);

    const row = rows(page).first();
    await expect(laterButton(row)).toBeVisible();
    await laterButton(row).click();

    await expect(toast(page)).toHaveText("Te lo ricordiamo tra una settimana.");
    await expect(laterButton(row)).toHaveCount(0);
    await expect(prepareLink(row)).toBeFocused();
    await expect
      .poll(async () => {
        const [alert] = await alertRows(casa, "Marco");
        return alert?.snoozed_at ?? null;
      })
      .not.toBeNull();

    await reload(page, { paused: true });
    await expect(rows(page)).toHaveCount(1);
    await expect(prepareLink(rows(page).first())).toBeVisible();
    await expect(laterButton(rows(page).first())).toHaveCount(0);
  });

  test("CA-11: con 23 giorni rimasti la riga ha «Prepara la lista» e non ha «Dopo»", async ({
    page,
    baseURL,
    casa,
  }) => {
    await sofiaAlert(casa);
    await openAt(page, baseURL, casa, "Marco", 7);

    const row = rows(page).first();
    await expectSentence(
      row,
      `Tra 23 giorni Sofia compie ${AGE} anni. ${capitalDay(d(7), d(30))}.`,
    );
    await expect(prepareLink(row)).toBeVisible();
    await expect(laterButton(row)).toHaveCount(0);
  });

  test("CA-12: l'avviso a 23 giorni creato dal job dopo «Dopo» ha «Prepara la lista» e non ha «Dopo»", async ({
    browser,
    viewport,
    baseURL,
    casa,
  }) => {
    await sofiaAlert(casa);
    const [first] = await alertRows(casa, "Marco");
    const { error } = await userOf(casa, "Marco").client.rpc(
      "snooze_child_birthday_alert",
      { p_notification_id: first!.id },
    );
    expect(error).toBeNull();
    // The job of D + 7 finds the birthday 23 days away and sends the alert again.
    await runBirthdays(casa, dAt(7, "09:00"));
    await expect
      .poll(async () => (await alertRows(casa, "Marco")).length)
      .toBe(2);

    await withPageAt(
      browser,
      viewport,
      baseURL,
      casa,
      "Marco",
      dAt(7, "12:00"),
      async (page) => {
        const again = rows(page).filter({ hasText: "Tra 23 giorni" });
        // The first alert (put off) and the new one both say 23 days now:
        // neither of them has «Dopo».
        await expect(again).toHaveCount(2);
        for (const row of await again.all()) {
          await expectSentence(
            row,
            `Tra 23 giorni Sofia compie ${AGE} anni. ${capitalDay(d(7), d(30))}.`,
          );
          await expect(prepareLink(row)).toBeVisible();
          await expect(laterButton(row)).toHaveCount(0);
        }
      },
    );
  });

  test("CA-13: se il database risponde 55000 «Dopo» sparisce e sotto la sezione c'è «Questo avviso non si può più rimandare.»", async ({
    page,
    baseURL,
    casa,
  }) => {
    await sofiaAlert(casa);
    await refuseSnooze(page);
    await openAt(page, baseURL, casa, "Marco", 0);

    const row = rows(page).first();
    await laterButton(row).click();

    await expect(alertWith(page, GONE)).toBeVisible();
    await expect(laterButton(row)).toHaveCount(0);
    await expect(prepareLink(row)).toBeVisible();
    // Nothing was written: the answer was only simulated.
    const [alert] = await alertRows(casa, "Marco");
    expect(alert?.snoozed_at).toBeNull();
  });

  test("CA-14 (errore): con rete assente o risposta 500 compare l'avviso giusto e «Dopo» resta con il fuoco", async ({
    page,
    baseURL,
    casa,
  }) => {
    await sofiaAlert(casa);
    await openAt(page, baseURL, casa, "Marco", 0);
    const row = rows(page).first();

    let restore = await failRequests(page, RPC_SNOOZE, "POST", "network");
    await laterButton(row).click();
    await expect(alertWith(page, NETWORK)).toBeVisible();
    await expect(laterButton(row)).toBeVisible();
    await expect(laterButton(row)).toBeFocused();
    await restore();

    restore = await failRequests(page, RPC_SNOOZE, "POST", "server");
    await laterButton(row).click();
    await expect(alertWith(page, SERVER)).toBeVisible();
    await expect(page.getByText("boom")).toHaveCount(0);
    await expect(laterButton(row)).toBeVisible();
    await expect(laterButton(row)).toBeFocused();
    await restore();

    const [alert] = await alertRows(casa, "Marco");
    expect(alert?.snoozed_at).toBeNull();
  });

  test("CA-25: le righe di CA-1 e CA-6 non hanno violazioni axe gravi e i bottoni sono descritti dal testo della riga", async ({
    page,
    baseURL,
    casa,
  }) => {
    await sofiaAlert(casa);
    await nonnaAnnaAlert(casa);
    // The clock keeps running: axe needs the page to answer.
    await openAt(page, baseURL, casa, "Marco", 0, { pause: false });
    await expect(rows(page)).toHaveCount(2);

    const sofiaRow = rows(page).filter({ hasText: "Sofia" });
    const textId = await textOf(sofiaRow).getAttribute("id");
    expect(textId).toBeTruthy();
    await expect(prepareLink(sofiaRow)).toHaveAttribute(
      "aria-describedby",
      textId!,
    );
    await expect(laterButton(sofiaRow)).toHaveAttribute(
      "aria-describedby",
      textId!,
    );

    const results = await new AxeBuilder({ page }).analyze();
    expect(
      results.violations.filter((v) =>
        ["serious", "critical"].includes(v.impact ?? ""),
      ),
    ).toEqual([]);
  });
});
