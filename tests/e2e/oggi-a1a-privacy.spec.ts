import { watchNetwork } from "../fixtures/calendario";
import {
  at,
  chooseLens,
  d,
  ev,
  expect,
  expectNeverSeen,
  failReads,
  h1,
  lensButton,
  open,
  READ_EVENTS,
  READ_TODOS,
  tabNeverEnters,
  test,
} from "../fixtures/oggi";

// Oggi A1a (#534): privacy and isolation (CA-10, CA-43, CA-44), the lens «Io»
// (CA-7), the time zone, the decision of 04/11 on «Domani» and the states that
// the page test does not cover (CA-29 on the things to do, CA-30). The «Solo
// io» of the others and the details of an «Occupato» never reach the browser:
// the tests look at the page, at the HTML of the server and at every answer
// the page receives (documents, fetch, xhr).

test.use({ locale: "it-IT", timezoneId: "Europe/Rome" });

const LENSES = ["io", "nest"] as const;

test.describe("privacy", () => {
  for (const lens of LENSES) {
    test(`CA-43 (lente ${lens}): il «Solo io» di Paolo non arriva a Giulia: né nella pagina, né nell'HTML, né nelle risposte di rete`, async ({
      page,
      baseURL,
      bianchi,
    }) => {
      const title = "Prova privata";
      const place = "Garage segreto";
      const todo = "Regalo a sorpresa";
      const eventId = await ev(bianchi, "Paolo", {
        title,
        place,
        from: "17:52",
        to: "18:52",
        visibility: "private",
      });
      const todoId = await bianchi.todo("Paolo", {
        title: todo,
        assignee: "Paolo",
        priv: true,
      });
      const net = watchNetwork(page);
      await open(page, baseURL, bianchi, "Giulia", { lens });
      await expect(
        page.getByRole("link", { name: /Prova privata/ }),
      ).toHaveCount(0);
      await expect(page.getByText("17:52")).toHaveCount(0);
      // The only thing to do of the Nest is private: nothing to count.
      await expect(
        page
          .getByRole("list", { name: "Conti di oggi" })
          .getByRole("link", { name: "Niente da fare" }),
      ).toBeVisible();
      await expectNeverSeen(page, net.bodies, [
        title,
        place,
        todo,
        eventId,
        todoId,
      ]);
    });
  }

  test("CA-10 e CA-43: l'«Occupato» di Paolo è «Paolo ha un impegno», non è un link, non prende il fuoco e nessun dettaglio arriva a Giulia", async ({
    page,
    baseURL,
    bianchi,
  }) => {
    const title = "Riunione segreta";
    const place = "Ufficio Nord";
    const busyId = await ev(bianchi, "Paolo", {
      title,
      place,
      from: "17:00",
      to: "18:00",
      visibility: "busy",
    });
    const net = watchNetwork(page);
    await open(page, baseURL, bianchi, "Giulia", { lens: "nest" });
    const row = page.getByRole("group", {
      name: "Paolo ha un impegno, dalle 17:00 alle 18:00",
    });
    await expect(row).toBeVisible();
    await expect(row).toContainText("Paolo ha un impegno");
    await expect(row).toContainText("17:00");
    await expect(row.locator("a, button, [tabindex]")).toHaveCount(0);
    await expect(
      page.getByRole("link", { name: /Paolo ha un impegno/ }),
    ).toHaveCount(0);
    await expect(
      page.getByRole("button", { name: /Paolo ha un impegno/ }),
    ).toHaveCount(0);
    await tabNeverEnters(page, row);
    await expectNeverSeen(page, net.bodies, [title, place, busyId]);
  });

  test("CA-10: con la lente «Io» la riga «Occupato» di Paolo non c'è", async ({
    page,
    baseURL,
    bianchi,
  }) => {
    await ev(bianchi, "Paolo", {
      title: "Riunione segreta",
      from: "17:00",
      to: "18:00",
      visibility: "busy",
    });
    await open(page, baseURL, bianchi, "Giulia", { lens: "io" });
    await expect(
      page.getByRole("group", { name: /ha un impegno/ }),
    ).toHaveCount(0);
  });

  test("decisione 04/11: l'«Occupato» di Paolo domani non compare in «Domani», nemmeno con la lente «Nest»; l'impegno condiviso sì", async ({
    page,
    baseURL,
    bianchi,
  }, testInfo) => {
    const title = "Riunione segreta";
    const place = "Ufficio Nord";
    const busyId = await ev(bianchi, "Paolo", {
      title,
      place,
      day: d(1),
      from: "10:00",
      to: "11:00",
      visibility: "busy",
    });
    await ev(bianchi, "Paolo", {
      title: "Cena in famiglia",
      day: d(1),
      from: "20:00",
      to: "22:00",
    });
    const net = watchNetwork(page);
    await open(page, baseURL, bianchi, "Giulia", { lens: "nest" });
    const tomorrow =
      testInfo.project.name === "mobile"
        ? page.getByRole("region", { name: "Domani", exact: true })
        : page.getByRole("region", { name: /I prossimi giorni/ });
    await expect(tomorrow).toContainText("Cena in famiglia");
    await expect(tomorrow).not.toContainText("Paolo ha un impegno");
    await expect(tomorrow).not.toContainText("10:00");
    await expect(
      page.getByRole("group", { name: /Paolo ha un impegno/ }),
    ).toHaveCount(0);
    await expectNeverSeen(page, net.bodies, [title, place, busyId]);
  });

  test("decisione 04/11 e 20/12: con solo un «Occupato» di Paolo domani, nemmeno con la lente «Nest», «Domani» dice «Domani è libero» e non mostra l'«Occupato»", async ({
    page,
    baseURL,
    bianchi,
  }, testInfo) => {
    test.skip(
      testInfo.project.name !== "mobile",
      "su computer «Domani» è tra «I prossimi giorni»",
    );
    await ev(bianchi, "Paolo", {
      title: "Riunione segreta",
      day: d(1),
      from: "10:00",
      to: "11:00",
      visibility: "busy",
    });
    await open(page, baseURL, bianchi, "Giulia", { lens: "nest" });
    await expect(lensButton(page, "Nest")).toHaveAttribute(
      "aria-pressed",
      "true",
    );
    const tomorrow = page.getByRole("region", { name: "Domani", exact: true });
    await expect(tomorrow).toContainText("Domani è libero");
    await expect(tomorrow).not.toContainText("Paolo");
    await expect(tomorrow).not.toContainText("impegno");
    await expect(
      page.getByRole("group", { name: /Paolo ha un impegno/ }),
    ).toHaveCount(0);
  });
});

test.describe("isolamento tra nuclei", () => {
  for (const lens of LENSES) {
    test(`CA-44 (lente ${lens}): Giulia (Casa Bianchi) non vede nulla di Casa D'Angelo`, async ({
      page,
      baseURL,
      casa,
      bianchi,
    }) => {
      const mine = {
        event: "Cena dai nonni",
        busy: "Visita riservata",
        place: "Monza",
        todo: "Firmare autorizzazione gita",
        shopping: "Mozzarella",
      };
      const eventId = await ev(casa, "Marco", {
        title: mine.event,
        place: mine.place,
        from: "17:52",
        to: "18:52",
      });
      const busyId = await ev(casa, "Marco", {
        title: mine.busy,
        from: "16:30",
        to: "17:30",
        visibility: "busy",
      });
      const todoId = await casa.todo("Marco", {
        title: mine.todo,
        assignee: "Marco",
      });
      await casa.shopping("Marco", [mine.shopping]);

      const net = watchNetwork(page);
      await open(page, baseURL, bianchi, "Giulia", { lens });
      // The counts and the day are those of Casa Bianchi: nothing of Marco's.
      const counts = page.getByRole("list", { name: "Conti di oggi" });
      await expect(
        counts.getByRole("link", { name: "Niente da fare" }),
      ).toBeVisible();
      await expect(
        counts.getByRole("link", { name: "Spesa vuota" }),
      ).toBeVisible();
      await expect(
        page.getByRole("group", { name: /ha un impegno/ }),
      ).toHaveCount(0);
      await expectNeverSeen(page, net.bodies, [
        ...Object.values(mine),
        "Marco",
        eventId,
        busyId,
        todoId,
        casa.householdId,
      ]);
    });

    test(`CA-44 (lente ${lens}): Marco (Casa D'Angelo) non vede nulla di Casa Bianchi`, async ({
      page,
      baseURL,
      casa,
      bianchi,
    }) => {
      const theirs = {
        event: "Torneo di scacchi",
        busy: "Colloquio riservato",
        place: "Circolo Nord",
        todo: "Pagare la retta",
        shopping: "Ricotta",
      };
      const eventId = await ev(bianchi, "Paolo", {
        title: theirs.event,
        place: theirs.place,
        from: "17:52",
        to: "18:52",
      });
      const busyId = await ev(bianchi, "Paolo", {
        title: theirs.busy,
        from: "16:30",
        to: "17:30",
        visibility: "busy",
      });
      const todoId = await bianchi.todo("Giulia", {
        title: theirs.todo,
        assignee: "Giulia",
      });
      await bianchi.shopping("Giulia", [theirs.shopping]);

      const net = watchNetwork(page);
      await open(page, baseURL, casa, "Marco", { lens });
      const counts = page.getByRole("list", { name: "Conti di oggi" });
      await expect(
        counts.getByRole("link", { name: "Niente da fare" }),
      ).toBeVisible();
      await expect(
        counts.getByRole("link", { name: "Spesa vuota" }),
      ).toBeVisible();
      await expect(
        page.getByRole("group", { name: /ha un impegno/ }),
      ).toHaveCount(0);
      await expectNeverSeen(page, net.bodies, [
        ...Object.values(theirs),
        "Giulia",
        "Paolo",
        eventId,
        busyId,
        todoId,
        bianchi.householdId,
      ]);
    });
  }
});

test.describe("lente", () => {
  test("CA-7: con la lente «Io» l'impegno di Paolo non è di Giulia; con «Nest» compare", async ({
    page,
    baseURL,
    bianchi,
  }) => {
    const title = "Pranzo in giardino";
    await ev(bianchi, "Paolo", { title, from: "17:52", to: "18:52" });
    await open(page, baseURL, bianchi, "Giulia", { lens: "io" });
    await expect(lensButton(page, "Io")).toHaveAttribute(
      "aria-pressed",
      "true",
    );
    await expect(
      page.getByRole("link", { name: /Pranzo in giardino/ }),
    ).toHaveCount(0);

    await chooseLens(page, "Nest");
    await expect(lensButton(page, "Nest")).toHaveAttribute(
      "aria-pressed",
      "true",
    );
    await expect(
      page.getByRole("link", { name: /Pranzo in giardino/ }).first(),
    ).toContainText("Paolo, fino alle 18:52");
  });
});

test.describe("fuso orario", () => {
  test.use({ timezoneId: "America/New_York" });

  test("regola 3: con il browser a New York un impegno delle 23:30 di Roma resta di oggi, alle 23:30", async ({
    page,
    baseURL,
    casa,
  }) => {
    // 00:30 in Rome on Tuesday is still Monday evening in New York: a page
    // that counted the days in the browser's zone would put the event away.
    await ev(casa, "Marco", {
      title: "Film tardi",
      from: "23:30",
      to: "23:45",
    });
    await open(page, baseURL, casa, "Marco", {
      lens: "io",
      now: at(d(0), "00:30"),
    });
    const row = page
      .getByRole("region", { name: "La giornata" })
      .getByRole("link", { name: /Film tardi/ });
    await expect(row).toBeVisible();
    await expect(row).toContainText("23:30");
  });
});

test.describe("stati", () => {
  test("CA-29: se la lettura delle cose da fare fallisce la pagina dice «Non riusciamo a caricare la giornata», non mostra le altre parti e «Riprova» le fa comparire", async ({
    page,
    baseURL,
    casa,
  }) => {
    await ev(casa, "Marco", { title: "Yoga", from: "18:00", to: "19:00" });
    const failing = await failReads(page, [READ_TODOS]);
    await open(page, baseURL, casa, "Marco", {
      lens: "io",
      settle: false,
      pause: false,
    });
    await expect(
      page.getByText("Non riusciamo a caricare la giornata").first(),
    ).toBeVisible({ timeout: 20_000 });
    await expect(h1(page)).toBeVisible();
    // All or nothing: the events were read, but nothing is shown half-way.
    await expect(page.getByText("Yoga")).toHaveCount(0);
    failing.recover();
    await page.getByRole("button", { name: "Riprova" }).first().click();
    await expect(page.getByText("Yoga").first()).toBeVisible({
      timeout: 20_000,
    });
  });

  test("CA-30: se un aggiornamento fallisce la pagina tiene ciò che ha e dice «Non riusciamo ad aggiornare»; «Riprova» toglie l'avviso", async ({
    page,
    baseURL,
    casa,
  }) => {
    await ev(casa, "Marco", { title: "Yoga", from: "18:00", to: "19:00" });
    await open(page, baseURL, casa, "Marco", { lens: "io", pause: false });
    await expect(page.getByText("Yoga").first()).toBeVisible();

    const failing = await failReads(page, [READ_EVENTS]);
    // The person comes back to the page: it reads again, and the reading fails.
    await page.evaluate(() =>
      document.dispatchEvent(new Event("visibilitychange")),
    );
    await expect(
      page.getByText(
        /Non riusciamo ad aggiornare\. Vedi le cose com'erano alle \d{2}:\d{2}\./,
      ),
    ).toBeVisible({ timeout: 20_000 });
    await expect(page.getByText("Yoga").first()).toBeVisible();

    failing.recover();
    await page.getByRole("button", { name: "Riprova" }).first().click();
    await expect(page.getByText(/Non riusciamo ad aggiornare/)).toHaveCount(0);
    await expect(page.getByText("Yoga").first()).toBeVisible();
  });
});
