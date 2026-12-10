import {
  AGE,
  birthFor,
  capitalDay,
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
import { rows, rowOf, textOf } from "../fixtures/notifiche";

// Notifiche (#715, PR #728): the rows of the alerts of birthdays and
// occasions, CA-1 ... CA-9 and CA-26 (an alert of 30 days with the birthday
// already past). D is today in Rome; the clock of the browser is moved to
// D + n. «Riga» = `li[data-testid="notifica"]`.

test.use({ locale: "it-IT", timezoneId: "Europe/Rome" });

test.describe("righe degli avvisi di compleanni e ricorrenze", () => {
  test("CA-1: a 30 giorni dal compleanno di Sofia la riga ha il testo, il nome in grassetto, la torta e i due bottoni", async ({
    page,
    baseURL,
    casa,
  }) => {
    await sofiaAlert(casa);
    await openAt(page, baseURL, casa, "Marco", 0);

    await expect(rows(page)).toHaveCount(1);
    const row = rows(page).first();
    await expectSentence(
      row,
      `Tra 30 giorni Sofia compie ${AGE} anni. ${capitalDay(d(0), d(30))}.`,
    );
    await expect(textOf(row).locator("b")).toHaveText(["Sofia"]);
    await expect(row.locator(".icona-riquadro use")).toHaveAttribute(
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

  test("CA-3: i giorni mancanti si calcolano alla lettura: a D + 2 «Tra 28 giorni», a D + 29 «Domani»", async ({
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
        await expectSentence(
          rows(page).first(),
          `Tra 28 giorni Sofia compie ${AGE} anni. ${capitalDay(d(2), d(30))}.`,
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
        await expectSentence(
          rows(page).first(),
          `Domani Sofia compie ${AGE} anni.`,
        );
      },
    );
  });

  test("CA-4: gli avvisi di 7 giorni prima e del giorno stesso dicono la data in frase e «Oggi», senza bottoni", async ({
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
        // Only the alert of 7 days exists on D - 7 (the one of D is not born yet).
        await expect(rows(page)).toHaveCount(1);
        const row = rows(page).first();
        await expectSentence(
          row,
          `Sofia compie ${AGE} anni ${sentenceDay(d(-7), d(0))}.`,
        );
        await expect(textOf(row).locator("b")).toHaveText(["Sofia"]);
        await expectNoActions(row);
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
        // Both alerts (7 days before and the day itself) read «Oggi» now.
        await expect(rows(page)).toHaveCount(2);
        for (const row of await rows(page).all()) {
          await expectSentence(row, `Oggi Sofia compie ${AGE} anni.`);
          await expectNoActions(row);
        }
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
        await expect(rows(page)).toHaveCount(1);
        const row = rows(page).first();
        await expectSentence(
          row,
          `Il compleanno di Nonna Anna è ${sentenceDay(d(0), d(7))}.`,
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
        await expect(rows(page)).toHaveCount(2);
        for (const row of await rows(page).all()) {
          await expectSentence(row, "Oggi è il compleanno di Nonna Anna.");
          await expectNoActions(row);
        }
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
    await openAt(page, baseURL, casa, "Marco", 0);

    await expect(rows(page)).toHaveCount(1);
    await expectSentence(
      rows(page).first(),
      `L'anniversario di Marco e Laura è ${sentenceDay(d(0), d(7))}. 12 anni insieme.`,
    );
  });

  test("CA-8: l'onomastico di Sofia e «Altro» con titolo dicono «Oggi è…», senza bottoni", async ({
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

    await expect(rows(page)).toHaveCount(2);
    await expectSentence(
      rowOf(page, "onomastico"),
      "Oggi è l'onomastico di Sofia.",
    );
    await expectSentence(rowOf(page, "Santa Lucia"), "Oggi è Santa Lucia.");
    for (const row of await rows(page).all()) await expectNoActions(row);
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
        await expect(page.getByText("Tutto tranquillo")).toBeVisible();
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
        await expect(rows(page)).toHaveCount(1);
        const row = rows(page).first();
        await expectSentence(
          row,
          `Il compleanno di Laura è ${sentenceDay(d(0), d(7))}.`,
        );
        await expect(textOf(row)).not.toContainText("anni");
      },
    );
  });

  test("CA-26: un avviso di 30 giorni con il compleanno già passato resta nell'elenco senza «Prepara la lista» né «Dopo»", async ({
    page,
    baseURL,
    casa,
  }) => {
    // Sofia turned `AGE` yesterday; the alert of 30 days is still in the list.
    await setBirth(casa, "Sofia", birthFor(d(-1)));
    await insertBirthdaySoon(casa, "Marco", d(-1), dAt(-5, "09:00"));
    await openAt(page, baseURL, casa, "Marco", 0);

    await expect(rows(page)).toHaveCount(1);
    const row = rows(page).first();
    await expectSentence(row, `Sofia ha compiuto ${AGE} anni ieri.`);
    await expect(prepareLink(row)).toHaveCount(0);
    await expect(laterButton(row)).toHaveCount(0);
    await expectNoActions(row);
  });
});
