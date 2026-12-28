import {
  busy,
  d,
  ev,
  expect,
  expectNeverSeen,
  failReads,
  h1,
  holdReads,
  mondayOf,
  open,
  READ_EVENTS,
  T,
  test,
} from "../fixtures/oggi";

// Oggi A1a (#534): counts, La giornata, Domani, I prossimi giorni and the
// states of the page. The clock is stopped on Tuesday 15:52 (Rome). The scene,
// the tiles and Personalizza belong to A1b-A1d and are not tested here.

test.use({ locale: "it-IT", timezoneId: "Europe/Rome" });

test.describe("conti", () => {
  test("CA-1 e CA-4: con due impegni e niente altro i conti dicono «3 impegni» (con «Liberi insieme»), «Niente da fare», «Spesa vuota» e portano alle liste", async ({
    page,
    baseURL,
    casa,
  }) => {
    await ev(casa, "Marco", {
      title: "Call con Acme",
      from: "16:30",
      to: "17:30",
    });
    await ev(casa, "Marco", { title: "Yoga", from: "18:00", to: "19:00" });
    await open(page, baseURL, casa, "Marco", { lens: "io" });
    const counts = page.getByRole("list", { name: "Conti di oggi" });
    await expect(
      counts.getByRole("link", { name: "3 impegni" }),
    ).toHaveAttribute("href", `/calendario/giorno?giorno=${T}`);
    await expect(
      counts.getByRole("link", { name: "Niente da fare" }),
    ).toHaveAttribute("href", "/casa/da-fare");
    await expect(
      counts.getByRole("link", { name: "Spesa vuota" }),
    ).toHaveAttribute("href", "/casa/spesa");
  });

  // #1136: the two links no longer prefetch, the touch must still go there.
  test("#1136 CA-7: su telefono e computer il conto degli impegni apre il giorno e «Liberi insieme» la settimana", async ({
    page,
    baseURL,
    casa,
  }) => {
    await ev(casa, "Marco", {
      title: "Call con Acme",
      from: "16:30",
      to: "17:30",
    });
    await open(page, baseURL, casa, "Marco", { lens: "io" });
    await page.clock.resume();
    const onScreen = page
      .getByRole("main")
      .getByText("Call con Acme")
      .filter({ visible: true })
      .first();

    await page
      .getByRole("list", { name: "Conti di oggi" })
      .getByRole("link", { name: "2 impegni" })
      .click();
    await expect(page).toHaveURL(
      new RegExp(`/calendario/giorno\\?giorno=${T}$`),
      { timeout: 20_000 },
    );
    await expect(onScreen).toBeVisible({ timeout: 20_000 });

    await page.goBack();
    await expect(page).toHaveURL(/\/oggi$/);
    await page
      .getByRole("region", { name: "La giornata", exact: true })
      .getByRole("link", { name: /Liberi insieme/ })
      .click();
    await expect(page).toHaveURL(
      new RegExp(`/calendario\\?settimana=${mondayOf(T)}$`),
      { timeout: 20_000 },
    );
    await expect(onScreen).toBeVisible({ timeout: 20_000 });
  });

  test("CA-5: con la spesa che ha due cose il conto dice «2 in spesa»", async ({
    page,
    baseURL,
    casa,
  }) => {
    await casa.shopping("Marco", ["Latte", "Pane"]);
    await open(page, baseURL, casa, "Marco", { lens: "io" });
    await expect(
      page
        .getByRole("list", { name: "Conti di oggi" })
        .getByRole("link", { name: "2 in spesa" }),
    ).toBeVisible();
  });
});

test.describe("la giornata", () => {
  test("CA-7 e CA-8: gli impegni sono righe in ordine di ora, il titolo dice «3 impegni» (con «Liberi insieme») e il «+» porta ad /aggiungi con il giorno", async ({
    page,
    baseURL,
    casa,
  }) => {
    await ev(casa, "Marco", { title: "Yoga", from: "18:00", to: "19:00" });
    await ev(casa, "Marco", {
      title: "Call con Acme",
      from: "16:30",
      to: "17:30",
      place: "Ufficio",
    });
    await open(page, baseURL, casa, "Marco", { lens: "io" });
    const day = page.getByRole("region", { name: "La giornata" });
    // Two events and «Liberi insieme»; nothing has started yet.
    await expect(day).toContainText("3 impegni");
    const rows = day.getByRole("link", { name: /Call con Acme|Yoga/ });
    await expect(rows.nth(0)).toContainText("Call con Acme");
    await expect(rows.nth(1)).toContainText("Yoga");
    await expect(rows.nth(0)).toContainText("Ufficio");
    await expect(rows.nth(1)).toContainText("Fino alle 19:00");
    await expect(
      day.getByRole("link", { name: "Nuovo impegno" }),
    ).toHaveAttribute("href", `/aggiungi?giorno=${T}`);
  });

  test("CA-12: senza impegni la giornata dice «Oggi è una giornata libera» e rimanda a domani", async ({
    page,
    baseURL,
    casa,
  }) => {
    await open(page, baseURL, casa, "Marco", { lens: "io" });
    const day = page.getByRole("region", { name: "La giornata" });
    await expect(day).toContainText("Oggi è una giornata libera");
    await expect(
      day.getByRole("link", { name: "Guarda domani" }),
    ).toHaveAttribute("href", `/calendario/giorno?giorno=${d(1)}`);
  });

  test("CA-10: nella lente Nest l'impegno di un altro dice chi c'è", async ({
    page,
    baseURL,
    casa,
  }) => {
    await ev(casa, "Marco", {
      title: "Piscina",
      from: "17:00",
      to: "18:00",
      members: ["Sofia"],
    });
    await open(page, baseURL, casa, "Marco", { lens: "nest" });
    await expect(
      page.getByRole("link", { name: /Piscina/ }).first(),
    ).toContainText("Sofia, fino alle 18:00");
  });

  test("CA-43: l'impegno «occupato» di un altro compare come «Paolo ha un impegno» e il titolo non è mai nella pagina né nelle risposte", async ({
    page,
    baseURL,
    bianchi,
  }) => {
    await ev(bianchi, "Paolo", {
      title: "Visita riservata",
      from: "17:00",
      to: "18:00",
      visibility: "busy",
    });
    const bodies: string[] = [];
    page.on("response", (response) => {
      if (response.url().includes("/rest/v1/")) {
        void response
          .text()
          .then((text) => bodies.push(text))
          .catch(() => {});
      }
    });
    await open(page, baseURL, bianchi, "Giulia", { lens: "nest" });
    await expect(page.getByText("Paolo ha un impegno").first()).toBeVisible();
    await expectNeverSeen(page, async () => bodies.join("\n"), [
      "Visita riservata",
    ]);
  });
});

test.describe("domani e i prossimi giorni", () => {
  test("CA-13: dopo La giornata c'è «Domani» con gli impegni di domani, senza «Vedi tutto domani» fino a tre righe", async ({
    page,
    baseURL,
    casa,
  }, testInfo) => {
    test.skip(
      testInfo.project.name !== "mobile",
      "su computer «Domani» è tra «I prossimi giorni»",
    );
    await ev(casa, "Marco", { title: "Yoga", from: "18:00", to: "19:00" });
    for (const [title, from, to] of [
      ["Dentista", "09:00", "10:00"],
      ["Piscina", "11:00", "12:00"],
      ["Spesa grande", "13:00", "14:00"],
    ] as const) {
      await ev(casa, "Marco", { title, day: d(1), from, to });
    }
    await open(page, baseURL, casa, "Marco", { lens: "io" });
    const tomorrow = page.getByRole("region", { name: "Domani" });
    await expect(tomorrow).toContainText("Dentista");
    await expect(tomorrow).toContainText("Spesa grande");
    await expect(
      tomorrow.getByRole("link", { name: "Vedi tutto domani" }),
    ).toHaveCount(0);
  });

  test("CA-13: con più di tre impegni domani mostra tre righe e «Vedi tutto domani» porta al giorno", async ({
    page,
    baseURL,
    casa,
  }, testInfo) => {
    test.skip(
      testInfo.project.name !== "mobile",
      "su computer «Domani» è tra «I prossimi giorni»",
    );
    await ev(casa, "Marco", { title: "Yoga", from: "18:00", to: "19:00" });
    for (const [title, from, to] of [
      ["Dentista", "09:00", "10:00"],
      ["Piscina", "11:00", "12:00"],
      ["Spesa grande", "13:00", "14:00"],
      ["Cena fuori", "20:00", "22:00"],
    ] as const) {
      await ev(casa, "Marco", { title, day: d(1), from, to });
    }
    await open(page, baseURL, casa, "Marco", { lens: "io" });
    const tomorrow = page.getByRole("region", { name: "Domani" });
    await expect(tomorrow).toContainText("Spesa grande");
    await expect(tomorrow).not.toContainText("Cena fuori");
    await expect(
      tomorrow.getByRole("link", { name: "Vedi tutto domani" }),
    ).toHaveAttribute("href", `/calendario/giorno?giorno=${d(1)}`);
  });

  test("CA-37 e CA-38: da 900 px «I prossimi giorni» elenca i giorni dopo domani; sul telefono non c'è", async ({
    page,
    baseURL,
    casa,
  }, testInfo) => {
    await ev(casa, "Marco", {
      title: "Cena dai nonni",
      day: d(3),
      from: "20:00",
      to: "22:00",
    });
    await open(page, baseURL, casa, "Marco", { lens: "io" });
    const upcoming = page.getByRole("region", { name: /I prossimi giorni/ });
    if (testInfo.project.name === "mobile") {
      await expect(upcoming).toHaveCount(0);
    } else {
      await expect(upcoming).toContainText("Cena dai nonni");
    }
  });
});

test.describe("stati", () => {
  test("CA-28: durante la lettura la pagina è occupata e dice «Caricamento in corso»", async ({
    page,
    baseURL,
    casa,
  }) => {
    const held = await holdReads(page);
    await open(page, baseURL, casa, "Marco", { settle: false, pause: false });
    await expect(busy(page).first()).toBeVisible();
    await expect(page.getByText("Caricamento in corso").first()).toBeAttached();
    held.release();
    await expect(busy(page)).toHaveCount(0);
  });

  test("#974: Oggi ha un solo main, durante il caricamento e a pagina pronta", async ({
    page,
    baseURL,
    casa,
  }) => {
    await ev(casa, "Marco", { title: "Yoga", from: "18:00", to: "19:00" });
    const held = await holdReads(page);
    await open(page, baseURL, casa, "Marco", { settle: false, pause: false });
    await expect(busy(page).first()).toBeVisible();
    await expect(page.locator("main")).toHaveCount(1);
    held.release();
    await expect(busy(page)).toHaveCount(0);
    await expect(page.getByText("Yoga").first()).toBeVisible();
    await expect(page.locator("main")).toHaveCount(1);
  });

  test("CA-29: se la prima lettura fallisce la pagina dice «Non riusciamo a caricare la giornata» e «Riprova» la fa comparire", async ({
    page,
    baseURL,
    casa,
  }) => {
    await ev(casa, "Marco", { title: "Yoga", from: "18:00", to: "19:00" });
    const failing = await failReads(page, [READ_EVENTS]);
    await open(page, baseURL, casa, "Marco", {
      lens: "io",
      settle: false,
      pause: false,
    });
    await expect(
      page.getByText("Non riusciamo a caricare la giornata").first(),
    ).toBeVisible({ timeout: 20_000 });
    await expect(h1(page)).toBeVisible();
    failing.recover();
    await page.getByRole("button", { name: "Riprova" }).first().click();
    await expect(page.getByText("Yoga").first()).toBeVisible({
      timeout: 20_000,
    });
  });
});
