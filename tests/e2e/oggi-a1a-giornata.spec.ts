import { capitalise } from "../fixtures/casa";
import { contrast, rgbOf, rootValues } from "../fixtures/tema";
import {
  at,
  d,
  dayWithNumber,
  ev,
  expect,
  expectAccessible,
  failReads,
  mondayOf,
  open,
  READ_EVENTS,
  T,
  test,
  type CasaNest,
} from "../fixtures/oggi";

// Oggi A1a (#534): the criteria that the other specs of the page leave out
// (CA-5, CA-7, CA-8, CA-9, CA-11, CA-13, CA-37, CA-38, CA-41) and the decision
// of 20/12 on «Domani è libero». The clock is stopped on the Tuesday of the
// tests (Rome); the time of each test is the one of its criterion.

test.use({ locale: "it-IT", timezoneId: "Europe/Rome" });

function memberId(casa: CasaNest, name: string): string {
  const id = casa.members[name];
  if (!id) throw new Error(`Membro di prova sconosciuto: ${name}`);
  return id;
}

/**
 * The «Nuoto Sofia» of the criteria: Sofia takes part, Laura takes her there,
 * Marco picks her up. Created with the session of Marco.
 */
async function createSwim(casa: CasaNest): Promise<string> {
  const marco = casa.users["Marco"];
  if (!marco) throw new Error("Marco senza account di prova");
  const { data, error } = await marco.client.rpc("create_event", {
    p_title: "Nuoto Sofia",
    p_starts_at: at(T, "17:00").toISOString(),
    p_ends_at: at(T, "18:30").toISOString(),
    p_visibility: "household",
    p_member_ids: [memberId(casa, "Sofia")],
    p_location: null,
    p_escort_member_id: memberId(casa, "Laura"),
    p_pickup_member_id: memberId(casa, "Marco"),
    p_recurrence: "none",
    p_recurrence_weekdays: null,
    p_recurrence_until: null,
    p_notes: null,
  });
  if (error || typeof data !== "string") {
    throw new Error(`Nuoto di prova non creato (${error?.code ?? "?"})`);
  }
  return data;
}

const dayRegion = (page: import("@playwright/test").Page) =>
  page.getByRole("region", { name: "La giornata", exact: true });

/** The rows of a day and the line of «adesso», in the order of the page. */
const dayItems = (day: import("@playwright/test").Locator) =>
  day.locator('a.riga-impegno, [role="separator"]');

test.describe("conti: le forme del singolare", () => {
  test("CA-5: con un impegno, una cosa da fare e una cosa in spesa i conti dicono «1 impegno», «1 da fare», «1 in spesa»", async ({
    page,
    baseURL,
    casa,
  }) => {
    // All the evening busy for both adults: no «Liberi insieme» to count.
    await ev(casa, "Marco", {
      title: "Cena lunga",
      from: "18:00",
      to: "23:00",
      members: ["Marco", "Laura"],
    });
    await casa.todo("Marco", {
      title: "Chiamare l'idraulico",
      assignee: "Marco",
    });
    await casa.shopping("Marco", ["Latte"]);
    await open(page, baseURL, casa, "Marco", { lens: "io" });
    const counts = page.getByRole("list", { name: "Conti di oggi" });
    await expect(
      counts.getByRole("link", { name: "1 impegno", exact: true }),
    ).toBeVisible();
    await expect(
      counts.getByRole("link", { name: "1 da fare", exact: true }),
    ).toBeVisible();
    await expect(
      counts.getByRole("link", { name: "1 in spesa", exact: true }),
    ).toBeVisible();
  });
});

test.describe("la giornata: righe e linea di «adesso»", () => {
  test("CA-7: Palestra attenuata «Fino alle 14:00», la linea 15:52, Nuoto Sofia con il tragitto, «Liberi insieme» «Tu e Laura», titolo «restano 2 impegni»", async ({
    page,
    baseURL,
    casa,
  }) => {
    await ev(casa, "Marco", { title: "Palestra", from: "13:00", to: "14:00" });
    await createSwim(casa);
    await open(page, baseURL, casa, "Marco", { lens: "io" });
    const day = dayRegion(page);
    await expect(day).toContainText("restano 2 impegni");
    await expect(dayItems(day)).toHaveText([
      /Palestra.*Fino alle 14:00/,
      /15:52/,
      /Nuoto Sofia.*La porta Laura, la riprendi tu/,
      /Liberi insieme.*Tu e Laura/,
    ]);
    await expect(day.getByRole("separator")).toHaveAccessibleName(
      "Adesso, 15:52",
    );

    // The row that is over is dimmed: its title has the quiet colour.
    const past = day.getByRole("link", { name: /Palestra/ });
    const next = day.getByRole("link", { name: /Nuoto Sofia/ });
    await expect(past).toHaveClass(/riga-impegno--passata/);
    await expect(next).not.toHaveClass(/riga-impegno--passata/);
    const titleColor = (row: typeof past) =>
      row
        .locator(".riga-impegno__titolo")
        .evaluate((node) => getComputedStyle(node).color);
    expect(await titleColor(past)).not.toBe(await titleColor(next));
  });

  test("CA-8: alle 07:40 il titolo è «3 impegni» (senza «restano») e la linea 07:40 sta prima di Palestra", async ({
    page,
    baseURL,
    casa,
  }) => {
    await ev(casa, "Marco", { title: "Palestra", from: "13:00", to: "14:00" });
    await createSwim(casa);
    await open(page, baseURL, casa, "Marco", {
      lens: "io",
      now: at(T, "07:40"),
    });
    const day = dayRegion(page);
    await expect(day).toContainText("3 impegni");
    await expect(day).not.toContainText("restano");
    await expect(dayItems(day).first()).toHaveAttribute("role", "separator");
    await expect(day.getByRole("separator")).toHaveAccessibleName(
      // The hour has no leading zero in the whole app (`formatTime`).
      "Adesso, 7:40",
    );
    await expect(dayItems(day).nth(1)).toContainText("Palestra");
  });

  test("CA-8: passato un minuto la linea passa da 15:52 a 15:53 senza ricaricare", async ({
    page,
    baseURL,
    casa,
  }) => {
    await ev(casa, "Marco", { title: "Palestra", from: "13:00", to: "14:00" });
    await open(page, baseURL, casa, "Marco", { lens: "io" });
    const line = dayRegion(page).getByRole("separator");
    await expect(line).toHaveAccessibleName("Adesso, 15:52");
    const navigations: string[] = [];
    page.on("framenavigated", (frame) => {
      if (frame === page.mainFrame()) navigations.push(frame.url());
    });
    await page.clock.runFor(60_000);
    await expect(line).toHaveAccessibleName("Adesso, 15:53");
    expect(navigations).toEqual([]);
  });

  for (const scheme of ["light", "dark"] as const) {
    test.describe(`tema ${scheme}`, () => {
      test.use({ colorScheme: scheme });

      test(`CA-9 (tema ${scheme}): la pastiglia di «adesso» ha contrasto almeno 4,5:1 e il testo del ruolo «testo sul giallo»`, async ({
        page,
        baseURL,
        casa,
      }) => {
        await ev(casa, "Marco", { title: "Yoga", from: "18:00", to: "19:00" });
        await open(page, baseURL, casa, "Marco", { lens: "io" });
        const pill = dayRegion(page)
          .getByRole("separator")
          .locator(".adesso__ora");
        await expect(pill).toBeAttached();
        const colors = await pill.evaluate((node) => {
          const style = getComputedStyle(node);
          return { text: style.color, background: style.backgroundColor };
        });
        expect(contrast(colors.text, colors.background)).toBeGreaterThanOrEqual(
          4.5,
        );
        const token = (await rootValues(page, ["--color-adesso-testo"]))[
          "--color-adesso-testo"
        ];
        expect(rgbOf(colors.text)).toEqual(rgbOf(token ?? ""));
      });
    });
  }
});

test.describe("la giornata: dove portano le righe", () => {
  test("CA-11: «Nuoto Sofia» apre l'impegno del giorno, «Liberi insieme» la settimana, il «+» il nuovo impegno di oggi", async ({
    page,
    baseURL,
    casa,
  }, info) => {
    const swimId = await createSwim(casa);
    await open(page, baseURL, casa, "Marco", { lens: "io" });
    const day = dayRegion(page);
    // With the computer shape the row opens the panel on Oggi (#1024); on the
    // phone it still goes to the page of the event.
    await expect(
      day.getByRole("link", { name: /Nuoto Sofia/ }),
    ).toHaveAttribute(
      "href",
      info.project.name === "mobile"
        ? `/impegni/${swimId}?giorno=${T}`
        : `/oggi?impegno=${swimId}&giorno-impegno=${T}`,
    );
    await expect(
      day.getByRole("link", { name: /Liberi insieme/ }),
    ).toHaveAttribute("href", `/calendario?settimana=${mondayOf(T)}`);
    await expect(
      day.getByRole("link", { name: "Nuovo impegno" }),
    ).toHaveAttribute("href", `/aggiungi?giorno=${T}`);

    // And the touch really goes there.
    await page.clock.resume();
    await day.getByRole("link", { name: /Liberi insieme/ }).click();
    await expect(page).toHaveURL(
      new RegExp(`/calendario\\?settimana=${mondayOf(T)}`),
    );
  });
});

test.describe("Domani sul telefono", () => {
  for (const time of ["15:52", "20:10"]) {
    test(`CA-13 (alle ${time}): «Domani» viene subito dopo «La giornata», con le righe di domani`, async ({
      page,
      baseURL,
      casa,
    }, testInfo) => {
      test.skip(
        testInfo.project.name !== "mobile",
        "su computer «Domani» è tra «I prossimi giorni»",
      );
      await ev(casa, "Marco", { title: "Yoga", from: "21:00", to: "22:00" });
      await ev(casa, "Marco", {
        title: "Scuola",
        day: d(1),
        from: "08:10",
        to: "08:40",
      });
      await ev(casa, "Marco", {
        title: "Calcio Tommaso",
        day: d(1),
        from: "18:00",
        to: "19:00",
      });
      await open(page, baseURL, casa, "Marco", {
        lens: "io",
        now: at(T, time),
      });
      const regions = page.getByRole("main").getByRole("region");
      await expect(regions).toHaveCount(2);
      await expect(regions.nth(0)).toHaveAccessibleName("La giornata");
      await expect(regions.nth(1)).toHaveAccessibleName("Domani");
      await expect(regions.nth(1)).toContainText("Scuola");
      await expect(regions.nth(1)).toContainText("Calcio Tommaso");
    });
  }

  test("CA-13 (alle 22:30): «La giornata» non c'è, «Domani» è il primo blocco dopo i conti e il conto dice «Nessun impegno»", async ({
    page,
    baseURL,
    casa,
  }, testInfo) => {
    test.skip(
      testInfo.project.name !== "mobile",
      "su computer «Domani» è tra «I prossimi giorni»",
    );
    await ev(casa, "Marco", { title: "Yoga", from: "18:00", to: "19:00" });
    await ev(casa, "Marco", {
      title: "Scuola",
      day: d(1),
      from: "08:10",
      to: "08:40",
    });
    await open(page, baseURL, casa, "Marco", {
      lens: "io",
      now: at(T, "22:30"),
    });
    await expect(
      page
        .getByRole("list", { name: "Conti di oggi" })
        .getByRole("link", { name: "Nessun impegno" }),
    ).toBeVisible();
    await expect(dayRegion(page)).toHaveCount(0);
    const regions = page.getByRole("main").getByRole("region");
    await expect(regions).toHaveCount(1);
    await expect(regions.first()).toHaveAccessibleName("Domani");
    await expect(regions.first()).toContainText("Scuola");
  });

  // Decision of 20/12 on #534 (graphic specification, «Vuoto: niente più oggi,
  // di notte»): with nothing tomorrow the box says «Domani è libero», with no
  // rows. The page must show it, not leave the day block alone.
  test("decisione 20/12: di notte, senza più impegni oggi e senza impegni domani, c'è «Domani è libero» al posto di «La giornata»", async ({
    page,
    baseURL,
    casa,
  }, testInfo) => {
    test.skip(
      testInfo.project.name !== "mobile",
      "su computer «Domani» è tra «I prossimi giorni»",
    );
    await ev(casa, "Marco", { title: "Yoga", from: "18:00", to: "19:00" });
    await open(page, baseURL, casa, "Marco", {
      lens: "io",
      now: at(T, "22:30"),
    });
    await expect(page.getByText("Domani è libero")).toBeVisible();
    await expect(dayRegion(page)).toHaveCount(0);
  });

  test("decisione 20/12: con domani senza impegni il riquadro «Domani» dice «Domani è libero» e non ha righe", async ({
    page,
    baseURL,
    casa,
  }, testInfo) => {
    test.skip(
      testInfo.project.name !== "mobile",
      "su computer «Domani» è tra «I prossimi giorni»",
    );
    await ev(casa, "Marco", { title: "Yoga", from: "18:00", to: "19:00" });
    await open(page, baseURL, casa, "Marco", { lens: "io" });
    await expect(page.getByText("Domani è libero")).toBeVisible();
    await expect(
      page.getByRole("link", { name: "Vedi tutto domani" }),
    ).toHaveCount(0);
  });
});

test.describe("I prossimi giorni sul computer", () => {
  const skipPhone = (name: string) =>
    test.skip(name === "mobile", "«I prossimi giorni» c'è solo sul computer");

  test("CA-37: «I prossimi giorni» elenca «domani» (Scuola, Calcio Tommaso) e il giorno dopo (Cena fuori con il luogo), «Apri il calendario» porta a /calendario e non c'è «Domani»", async ({
    page,
    baseURL,
    casa,
  }, testInfo) => {
    skipPhone(testInfo.project.name);
    await ev(casa, "Marco", {
      title: "Scuola",
      day: d(1),
      from: "08:10",
      to: "08:40",
    });
    await ev(casa, "Marco", {
      title: "Calcio Tommaso",
      day: d(1),
      from: "18:00",
      to: "19:00",
    });
    await ev(casa, "Marco", {
      title: "Cena fuori",
      day: d(2),
      from: "20:00",
      to: "22:00",
      place: "Trattoria sotto casa",
    });
    await open(page, baseURL, casa, "Marco", { lens: "io" });
    await expect(page.getByTestId("barra-laterale")).toBeVisible();
    const upcoming = page.getByRole("region", { name: /I prossimi giorni/ });
    await expect(upcoming).toContainText("da domani");
    const heading = (day: string, tomorrow: boolean) =>
      upcoming.getByRole("heading", {
        level: 3,
        name: new RegExp(
          `^${capitalise(dayWithNumber(day))}${tomorrow ? " domani" : ""}$`,
        ),
      });
    await expect(heading(d(1), true)).toBeVisible();
    await expect(heading(d(2), false)).toBeVisible();
    await expect(upcoming.getByRole("link", { name: /Scuola/ })).toBeVisible();
    await expect(
      upcoming.getByRole("link", { name: /Calcio Tommaso/ }),
    ).toBeVisible();
    await expect(
      upcoming.getByRole("link", { name: /Cena fuori.*Trattoria sotto casa/ }),
    ).toBeVisible();
    await expect(
      upcoming.getByRole("link", { name: "Apri il calendario" }),
    ).toHaveAttribute("href", "/calendario");
    await expect(
      page.getByRole("region", { name: "Domani", exact: true }),
    ).toHaveCount(0);
  });

  test("CA-37: «I prossimi giorni» mostra al massimo sei righe", async ({
    page,
    baseURL,
    casa,
  }, testInfo) => {
    skipPhone(testInfo.project.name);
    for (const [day, start] of [
      [d(1), 8],
      [d(1), 10],
      [d(1), 12],
      [d(1), 14],
      [d(2), 8],
      [d(2), 10],
      [d(2), 12],
      [d(2), 14],
    ] as const) {
      const time = (hour: number) => `${String(hour).padStart(2, "0")}:00`;
      await ev(casa, "Marco", {
        title: `Impegno ${day.slice(-2)}-${start}`,
        day,
        from: time(start),
        to: time(start + 1),
      });
    }
    await open(page, baseURL, casa, "Marco", { lens: "io" });
    const upcoming = page.getByRole("region", { name: /I prossimi giorni/ });
    // The name of a row starts with its time: «8:00 Impegno 21-8 …».
    await expect(
      upcoming.getByRole("link", { name: /Impegno \d/ }),
    ).toHaveCount(6);
  });

  test("CA-37: senza niente nei sette giorni dice «Niente in programma nei prossimi giorni.» e «Apri il calendario» resta", async ({
    page,
    baseURL,
    casa,
  }, testInfo) => {
    skipPhone(testInfo.project.name);
    await open(page, baseURL, casa, "Marco", { lens: "io" });
    const upcoming = page.getByRole("region", { name: /I prossimi giorni/ });
    await expect(upcoming).toContainText(
      "Niente in programma nei prossimi giorni.",
    );
    await expect(
      upcoming.getByRole("link", { name: "Apri il calendario" }),
    ).toBeVisible();
  });
});

test.describe("colonne del computer", () => {
  async function seed(casa: CasaNest) {
    await ev(casa, "Marco", { title: "Yoga", from: "18:00", to: "19:00" });
    await ev(casa, "Marco", {
      title: "Scuola",
      day: d(1),
      from: "08:10",
      to: "08:40",
    });
  }

  test.describe("1440 px", () => {
    test.use({ viewport: { width: 1440, height: 900 } });

    test("CA-38: a 1440 px «La giornata» e «I prossimi giorni» hanno lo stesso bordo alto e stanno da sinistra a destra", async ({
      page,
      baseURL,
      casa,
    }, testInfo) => {
      test.skip(testInfo.project.name === "mobile", "solo computer");
      await seed(casa);
      await open(page, baseURL, casa, "Marco", { lens: "io" });
      const day = await dayRegion(page).boundingBox();
      const upcoming = await page
        .getByRole("region", { name: /I prossimi giorni/ })
        .boundingBox();
      if (!day || !upcoming) throw new Error("Blocchi non visibili");
      expect(Math.abs(day.y - upcoming.y)).toBeLessThanOrEqual(1);
      expect(upcoming.x).toBeGreaterThanOrEqual(day.x + day.width);
    });
  });

  test.describe("1040 px", () => {
    test.use({ viewport: { width: 1040, height: 800 } });

    test("CA-38: a 1040 px «La giornata» e «I prossimi giorni» stanno uno sotto l'altro nello stesso ordine", async ({
      page,
      baseURL,
      casa,
    }, testInfo) => {
      test.skip(testInfo.project.name === "mobile", "solo computer");
      await seed(casa);
      await open(page, baseURL, casa, "Marco", { lens: "io" });
      const day = await dayRegion(page).boundingBox();
      const upcoming = await page
        .getByRole("region", { name: /I prossimi giorni/ })
        .boundingBox();
      if (!day || !upcoming) throw new Error("Blocchi non visibili");
      expect(upcoming.y).toBeGreaterThanOrEqual(day.y + day.height - 1);
      expect(Math.abs(upcoming.x - day.x)).toBeLessThanOrEqual(1);
    });
  });
});

test.describe("accessibilità dell'aggiornamento non riuscito", () => {
  test("CA-41: con l'avviso «Non riusciamo ad aggiornare» axe non trova violazioni serious o critical", async ({
    page,
    baseURL,
    casa,
  }) => {
    await ev(casa, "Marco", { title: "Yoga", from: "18:00", to: "19:00" });
    await open(page, baseURL, casa, "Marco", { lens: "io", pause: false });
    await expect(page.getByText("Yoga").first()).toBeVisible();
    await failReads(page, [READ_EVENTS]);
    await page.evaluate(() =>
      document.dispatchEvent(new Event("visibilitychange")),
    );
    await expect(page.getByText(/Non riusciamo ad aggiornare\./)).toBeVisible({
      timeout: 20_000,
    });
    await expectAccessible(page, "aggiornamento non riuscito");
  });
});
