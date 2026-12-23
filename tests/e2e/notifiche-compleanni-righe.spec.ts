import { weekdayName } from "../fixtures/casa";
import {
  AGE,
  birthFor,
  d,
  dAt,
  expect,
  expectNoActions,
  expectSentence,
  insertBirthdaySoon,
  laterButton,
  memberId,
  nonnaAnnaAlert,
  openAt,
  prepareLink,
  runBirthdays,
  saveOccasion,
  sentenceDay,
  setBirth,
  sofiaAlert,
  test,
  withPageAt,
} from "../fixtures/notifiche-compleanni";
import {
  EMPTY,
  rows,
  rowOf,
  section,
  subOf,
  summaryRows,
  textOf,
} from "../fixtures/notifiche";

// Notifiche (#715, redrawn by #543): the alerts of birthdays and occasions. The
// alert of a child is a row of «Tocca a te» until the birthday; the reminders
// of the day are lines of «Da stamattina, in casa», those of the days before
// are rows of «In casa». D is today in Rome; the clock of the browser is moved
// to D + n.

test.use({ locale: "it-IT", timezoneId: "Europe/Rome" });

test.describe("righe degli avvisi di compleanni e ricorrenze", () => {
  test("CA-1: a 30 giorni dal compleanno di Sofia la riga di «Tocca a te» ha titolo, giorno, torta e i due bottoni", async ({
    page,
    baseURL,
    casa,
  }) => {
    await sofiaAlert(casa);
    await openAt(page, baseURL, casa, "Marco", 0);

    await expect(rows(page)).toHaveCount(1);
    const row = section(page, "tocca").getByTestId("notifica");
    await expect(textOf(row)).toHaveText("Compleanno di Sofia");
    await expect(subOf(row)).toHaveText(
      `Compie ${AGE} anni tra 30 giorni, ${sentenceDay(d(0), d(30))}`,
    );
    await expect(row.locator(".notifica__icona use")).toHaveAttribute(
      "href",
      "#i-cake",
    );
    await expect(prepareLink(row)).toBeVisible();
    await expect(laterButton(row)).toBeVisible();
  });

  test("CA-2: «Prepara la lista» porta alla lista dei desideri di Sofia", async ({
    page,
    baseURL,
    casa,
  }) => {
    await sofiaAlert(casa);
    await openAt(page, baseURL, casa, "Marco", 0);

    const row = rows(page).first();
    const sofia = memberId(casa, "Sofia");
    await expect(prepareLink(row)).toHaveAttribute(
      "href",
      `/figli/${sofia}/lista-desideri`,
    );
    await prepareLink(row).click();
    await expect(page).toHaveURL(new RegExp(`/figli/${sofia}/lista-desideri$`));
  });

  test("CA-3: i giorni mancanti si calcolano alla lettura: a D + 2 «tra 28 giorni», a D + 29 «domani»", async ({
    browser,
    viewport,
    baseURL,
    casa,
  }) => {
    await sofiaAlert(casa);

    await withPageAt(
      browser,
      viewport,
      baseURL,
      casa,
      "Marco",
      dAt(2, "12:00"),
      async (page) => {
        await expect(subOf(rows(page).first())).toHaveText(
          `Compie ${AGE} anni tra 28 giorni, ${sentenceDay(d(2), d(30))}`,
        );
      },
    );
    await withPageAt(
      browser,
      viewport,
      baseURL,
      casa,
      "Marco",
      dAt(29, "12:00"),
      async (page) => {
        await expect(rows(page)).toHaveCount(1);
        await expect(subOf(rows(page).first())).toHaveText(
          `Compie ${AGE} anni domani`,
        );
      },
    );
  });

  test("CA-4: l'avviso di 7 giorni prima sta nel riepilogo il suo giorno e in «In casa» dopo, senza bottoni", async ({
    browser,
    viewport,
    baseURL,
    casa,
  }) => {
    // Sofia's birthday is on D; the jobs run on D - 7 and on D.
    await setBirth(casa, "Sofia", birthFor(d(0)));
    await runBirthdays(casa, dAt(-7, "09:00"));

    await withPageAt(
      browser,
      viewport,
      baseURL,
      casa,
      "Marco",
      dAt(-7, "12:00"),
      async (page) => {
        await expect(summaryRows(page)).toHaveText([
          "Tra 7 giorni: compleanno di Sofia",
        ]);
        await expect(rows(page)).toHaveCount(0);
      },
    );
    // The job of the day itself runs after the first look.
    await runBirthdays(casa, dAt(0, "09:00"));
    await withPageAt(
      browser,
      viewport,
      baseURL,
      casa,
      "Marco",
      dAt(0, "12:00"),
      async (page) => {
        await expect(summaryRows(page)).toHaveText([
          "Oggi: compleanno di Sofia",
        ]);
        await expect(rows(page)).toHaveCount(1);
        const row = rows(page).first();
        await expectSentence(row, `Oggi Sofia compie ${AGE} anni.`);
        await expect(textOf(row).locator("b")).toHaveText(["Sofia"]);
        await expectNoActions(row);
      },
    );
  });

  test("CA-5: l'avviso di 7 giorni prima letto il giorno dopo dice «ha compiuto N anni ieri»", async ({
    page,
    baseURL,
    casa,
  }) => {
    // The birthday was D - 1; the job of D - 8 made the alert of 7 days.
    await setBirth(casa, "Sofia", birthFor(d(-1)));
    await runBirthdays(casa, dAt(-8, "09:00"));
    await openAt(page, baseURL, casa, "Marco", 0);

    await expect(rows(page)).toHaveCount(1);
    const row = rows(page).first();
    await expectSentence(row, `Sofia ha compiuto ${AGE} anni ieri.`);
    await expect(textOf(row).locator("b")).toHaveText(["Sofia"]);
    await expectNoActions(row);
  });

  test("CA-6: un compleanno senza membri dice il titolo, senza età e senza bottoni; il giorno stesso «Oggi è il compleanno di…»", async ({
    browser,
    viewport,
    baseURL,
    casa,
  }) => {
    await nonnaAnnaAlert(casa);

    await withPageAt(
      browser,
      viewport,
      baseURL,
      casa,
      "Marco",
      dAt(0, "12:00"),
      async (page) => {
        await expect(summaryRows(page)).toHaveText([
          "Tra 7 giorni: compleanno di Nonna Anna",
        ]);
      },
    );
    await withPageAt(
      browser,
      viewport,
      baseURL,
      casa,
      "Marco",
      dAt(1, "12:00"),
      async (page) => {
        await expect(rows(page)).toHaveCount(1);
        const row = rows(page).first();
        await expectSentence(
          row,
          `Il compleanno di Nonna Anna è ${weekdayName(d(7))}.`,
        );
        await expect(textOf(row).locator("b")).toHaveText(["Nonna Anna"]);
        await expect(textOf(row)).not.toContainText("anni");
        await expectNoActions(row);
      },
    );

    // The same day: the job of D + 7 makes the alert of the day itself.
    await runBirthdays(casa, dAt(7, "09:00"));
    await withPageAt(
      browser,
      viewport,
      baseURL,
      casa,
      "Marco",
      dAt(7, "12:00"),
      async (page) => {
        await expect(summaryRows(page)).toHaveText([
          "Oggi: compleanno di Nonna Anna",
        ]);
        await expect(rows(page)).toHaveCount(1);
        await expectSentence(
          rows(page).first(),
          "Oggi è il compleanno di Nonna Anna.",
        );
        await expectNoActions(rows(page).first());
      },
    );
  });

  test("CA-7: l'anniversario di Marco e Laura dice «12 anni insieme»", async ({
    page,
    baseURL,
    casa,
  }) => {
    await saveOccasion(casa, "Marco", {
      kind: "anniversary",
      members: ["Marco", "Laura"],
      on: d(7),
      year: Number(d(7).slice(0, 4)) - 12,
    });
    await runBirthdays(casa, dAt(0, "09:00"));
    await openAt(page, baseURL, casa, "Marco", 1);

    await expect(rows(page)).toHaveCount(1);
    await expectSentence(
      rows(page).first(),
      `L'anniversario di Marco e Laura è ${weekdayName(d(7))}. 12 anni insieme.`,
    );
  });

  test("CA-8: l'onomastico di Sofia e «Altro» con titolo di oggi sono righe del riepilogo, senza link", async ({
    page,
    baseURL,
    casa,
  }) => {
    await saveOccasion(casa, "Marco", {
      kind: "name_day",
      members: ["Sofia"],
      on: d(0),
    });
    await saveOccasion(casa, "Marco", {
      kind: "other",
      title: "Santa Lucia",
      on: d(0),
    });
    await runBirthdays(casa, dAt(0, "09:00"));
    await openAt(page, baseURL, casa, "Marco", 0);

    await expect(summaryRows(page)).toHaveCount(2);
    await expect(
      summaryRows(page).filter({ hasText: "Oggi: onomastico di Sofia" }),
    ).toHaveCount(1);
    await expect(
      summaryRows(page).filter({ hasText: "Oggi: Santa Lucia" }),
    ).toHaveCount(1);
    await expect(page.locator("a.riepilogo-casa__riga")).toHaveCount(0);
    await expect(rows(page)).toHaveCount(0);
  });

  test("CA-9: Laura non vede il proprio compleanno (sorpresa), Marco sì e senza età", async ({
    browser,
    viewport,
    baseURL,
    casa,
  }) => {
    await saveOccasion(casa, "Marco", {
      kind: "birthday",
      members: ["Laura"],
      on: d(7),
    });
    await runBirthdays(casa, dAt(0, "09:00"));

    await withPageAt(
      browser,
      viewport,
      baseURL,
      casa,
      "Laura",
      dAt(0, "12:00"),
      async (page) => {
        await expect(page.getByText(EMPTY)).toBeVisible();
        await expect(rows(page)).toHaveCount(0);
      },
    );
    await withPageAt(
      browser,
      viewport,
      baseURL,
      casa,
      "Marco",
      dAt(0, "12:00"),
      async (page) => {
        await expect(summaryRows(page)).toHaveText([
          "Tra 7 giorni: compleanno di Laura",
        ]);
      },
    );
  });

  test("CA-26: un avviso di 30 giorni con il compleanno già passato non chiede più niente", async ({
    page,
    baseURL,
    casa,
  }) => {
    // Sofia turned `AGE` yesterday: the alert of 30 days is still stored, but
    // the page has no row for it any more (#543).
    await setBirth(casa, "Sofia", birthFor(d(-1)));
    await insertBirthdaySoon(casa, "Marco", d(-1), dAt(-5, "09:00"));
    await openAt(page, baseURL, casa, "Marco", 0);

    await expect(page.getByText(EMPTY)).toBeVisible();
    await expect(rows(page)).toHaveCount(0);
    await expect(rowOf(page, "Sofia")).toHaveCount(0);
  });
});
