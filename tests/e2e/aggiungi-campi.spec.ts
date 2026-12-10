import { expect, test } from "../fixtures/casa";
import { expectDay, expectNoDay, pickDay } from "../fixtures/campi-data-ora";
import {
  assigneesOf,
  deadlinesOf,
  holdRpc,
  idsOf,
  openAddFromToday,
  pauseClock,
  recordNetwork,
  refuseRpc,
  SAVE_FAILED_ALERT,
  PRIVATE,
  shoppingOf,
  sheet,
  toastOf,
  toastWith,
  todosOf,
  writesOf,
} from "../fixtures/aggiungi-casa";

// Aggiungi, the fields written by hand (#333): every type shows the fields it
// needs from the opening, and the phrase and the fields stay aligned (R1-R7).
// The browser clock is fixed at Tuesday 20 October 2026, 15:52 in Rome ([OR]).
// Every test builds its own throwaway Nests. Nothing here reads a date or a
// title from the address (CA-28 is in aggiungi-casa-comuni.spec.ts, CA-54).

test.use({ locale: "it-IT", timezoneId: "Europe/Rome" });

// The Impegno has its own sheet since A2 (#535): its tests are in
// aggiungi-impegno.spec.ts.
test.describe("Aggiungi · campi", () => {
  test("«Preso dalla frase» in Da fare: sotto «Entro» e «Chi se ne occupa» solo se la frase li dice", async ({
    page,
    baseURL,
    casa,
  }) => {
    await openAddFromToday(page, baseURL, casa, "Marco");
    const s = sheet(page);
    await s.type("Scadenza").click();
    await s.field.fill("bollo auto");
    // The «Tu» of a new Scadenza is not from the phrase
    await expect(s.dialog.getByText("Preso dalla frase")).toHaveCount(0);
    await s.field.fill("Laura deve pagare il bollo il 7 dicembre");
    await expect(s.date).toHaveAccessibleDescription("Preso dalla frase");
    await expect(s.who).toHaveAccessibleDescription("Preso dalla frase");
    await s.person("Sofia").click();
    await expect(s.who).not.toHaveAccessibleDescription("Preso dalla frase");
  });
});

test.describe("Aggiungi · Da fare e Scadenza · «Data»", () => {
  test("CA-8: «comprare il regalo» ha «Data» vuota; scegliendo 2026-10-27 la salva", async ({
    page,
    baseURL,
    casa,
  }) => {
    await openAddFromToday(page, baseURL, casa, "Marco");
    const s = sheet(page);
    await s.type("Da fare").click();
    await s.field.fill("comprare il regalo");
    await expectNoDay(s.date);

    await pickDay(s.date, "2026-10-27");
    await s.button("Aggiungi ai da fare").click();
    await expect(toastWith(page, "Aggiunto ai da fare:")).toBeVisible();
    const rows = await todosOf(casa, "Marco");
    expect(rows).toHaveLength(1);
    expect(rows[0]).toMatchObject({
      title: "Comprare il regalo",
      due_date: "2026-10-27",
    });
  });

  test("CA-9: «Laura deve chiamare la nonna entro venerdì» ha 2026-10-23; cambiata a mano in 2026-10-26 si salva con il titolo «Chiamare la nonna»", async ({
    page,
    baseURL,
    casa,
  }) => {
    await openAddFromToday(page, baseURL, casa, "Marco");
    const s = sheet(page);
    await s.field.fill("Laura deve chiamare la nonna entro venerdì");
    await expectDay(s.date, "2026-10-23");
    await pickDay(s.date, "2026-10-26");
    await s.button("Dai a Laura").click();

    await expect(
      toastWith(page, "Dato a Laura: Chiamare la nonna."),
    ).toBeVisible();
    const rows = await todosOf(casa, "Marco");
    expect(rows).toHaveLength(1);
    expect(rows[0]).toMatchObject({
      title: "Chiamare la nonna",
      due_date: "2026-10-26",
    });
  });

  test("CA-11: la «Data» scelta a mano resta finché la frase non riconosce un'altra data, o non la perde", async ({
    page,
    baseURL,
    casa,
  }) => {
    await openAddFromToday(page, baseURL, casa, "Marco");
    const s = sheet(page);
    await s.type("Da fare").click();
    await s.field.fill("chiamare la nonna entro venerdì");
    await expectDay(s.date, "2026-10-23");
    await pickDay(s.date, "2026-10-26");

    await s.field.focus();
    await s.field.press("End");
    await s.field.pressSequentially(" subito");
    await expectDay(s.date, "2026-10-26");

    await s.field.fill("chiamare la nonna entro giovedì subito");
    await expectDay(s.date, "2026-10-22");

    await pickDay(s.date, "2026-10-26");
    await s.field.fill("chiamare la nonna subito");
    await expectNoDay(s.date);
  });

  test("CA-13: Scadenza senza data: «Manca la data» nell'anteprima e sotto «Data», fuoco sul campo, niente salvato; scegliendo la data si salva", async ({
    page,
    baseURL,
    casa,
  }) => {
    await openAddFromToday(page, baseURL, casa, "Marco");
    const s = sheet(page);
    await s.type("Scadenza").click();
    await s.field.fill("Compleanno Filippo – sld");
    await expectNoDay(s.date);
    await expect(
      s.card.getByText("Manca la data", { exact: true }),
    ).toBeVisible();

    await s.button("Aggiungi alle scadenze").click();
    await s.expectDateError("Manca la data: sceglila o scrivila nella frase.");
    expect(await deadlinesOf(casa, "Marco")).toHaveLength(0);

    await pickDay(s.date, "2026-12-07");
    await expect(s.card.locator(".riga-scadenza__numero")).toHaveText(/^48$/);
    await expect(s.card.locator(".riga-scadenza__unita")).toHaveText("giorni");
    await expect(s.card.locator(".riga-lista__titolo")).toHaveText(
      "Lunedì 7 dicembre",
    );
    await s.button("Aggiungi alle scadenze").click();
    await expect(toastWith(page, "Aggiunta alle scadenze:")).toBeVisible();
    const rows = await deadlinesOf(casa, "Marco");
    expect(rows).toHaveLength(1);
    expect(rows[0]).toMatchObject({
      title: "Compleanno Filippo – sld",
      due_date: "2026-12-07",
    });
  });

  test("CA-14: una data passata o oltre il 2100 dà l'errore sotto «Data» e non salva nulla", async ({
    page,
    baseURL,
    casa,
  }) => {
    await openAddFromToday(page, baseURL, casa, "Marco");
    const s = sheet(page);
    for (const type of ["Da fare", "Scadenza"] as const) {
      await s.type(type).click();
      await s.field.fill("pagare il condominio");
      const submit = s.button(/^(Aggiungi ai da fare|Aggiungi alle scadenze)$/);

      await pickDay(s.date, "2026-10-19");
      await submit.click();
      await s.expectDateError(
        "Questa data è già passata: scegli una data da oggi in poi.",
      );

      await pickDay(s.date, "2101-01-01");
      await submit.click();
      await s.expectDateError("Scegli una data entro il 2100.");
    }
    expect(await todosOf(casa, "Marco")).toHaveLength(0);
    expect(await deadlinesOf(casa, "Marco")).toHaveLength(0);
  });

  test("CA-22: la «Data» scelta a mano resta tra Da fare e Scadenza, e si azzera passando da un altro tipo", async ({
    page,
    baseURL,
    casa,
  }) => {
    await openAddFromToday(page, baseURL, casa, "Marco");
    const s = sheet(page);
    await s.type("Da fare").click();
    await s.field.fill("comprare il regalo");
    await pickDay(s.date, "2026-10-27");

    await s.type("Scadenza").click();
    await expectDay(s.date, "2026-10-27");
    await s.type("Spesa").click();
    await s.type("Da fare").click();
    await expectNoDay(s.date);
  });
});

test.describe("Aggiungi · isolamento tra Nest e campi data (F4c)", () => {
  test("CA-42: «Togli la data» c'è in «Entro» di Da fare e non in «Scade il» né in «Giorno»", async ({
    page,
    baseURL,
    casa,
  }) => {
    await openAddFromToday(page, baseURL, casa, "Marco");
    const s = sheet(page);
    const clear = page.getByTestId("calendario-togli");

    await s.type("Da fare").click();
    await s.field.fill("comprare il regalo");
    await pickDay(s.date, "2026-10-27");
    await s.date.click();
    await expect(clear).toHaveCount(1);
    await clear.click();
    await expectNoDay(s.date);
    await s.date.click();
    await expect(clear).toHaveCount(0);
    await page.keyboard.press("Escape");

    await s.type("Scadenza").click();
    await pickDay(s.date, "2026-10-27");
    await s.date.click();
    await expect(page.getByTestId("calendario")).toBeVisible();
    await expect(clear).toHaveCount(0);
    await page.keyboard.press("Escape");
  });

  test("CA-43: «Togli la data» su «Entro» salva la cosa da fare senza data", async ({
    page,
    baseURL,
    casa,
  }) => {
    await openAddFromToday(page, baseURL, casa, "Marco");
    const s = sheet(page);
    await s.type("Da fare").click();
    await s.field.fill("comprare il regalo");
    await pickDay(s.date, "2026-10-27");
    await s.date.click();
    await page.getByTestId("calendario-togli").click();
    await expectNoDay(s.date);
    await s.button("Aggiungi ai da fare").click();
    await expect(toastWith(page, "Aggiunto ai da fare:")).toBeVisible();
    const rows = await todosOf(casa, "Marco");
    expect(rows).toHaveLength(1);
    expect(rows[0]).toMatchObject({
      title: "Comprare il regalo",
      due_date: null,
    });
  });
});

test.describe("Aggiungi · Da fare e Scadenza · «Chi se ne occupa» e visibilità", () => {
  test("CA-16: «Lo vedo solo io» salva una cosa privata che l'altro adulto non legge", async ({
    page,
    baseURL,
    bianchi,
  }) => {
    await openAddFromToday(page, baseURL, bianchi, "Paolo");
    const s = sheet(page);
    await s.type("Da fare").click();
    await s.field.fill("prenotare il ristorante entro domani");
    await s.voice(PRIVATE).click();
    await s.button("Aggiungi ai da fare").click();

    await expect(toastWith(page, "Aggiunto ai da fare:")).toBeVisible();
    const mine = await todosOf(bianchi, "Paolo");
    expect(mine).toHaveLength(1);
    expect(mine[0]).toMatchObject({ is_private: true, due_date: "2026-10-21" });
    expect(await todosOf(bianchi, "Giulia")).toHaveLength(0);
  });

  test("CA-18: «Tommaso deve» all'inizio rimette la scelta a Tommaso; senza nessuno il bottone dice «Aggiungi ai da fare» e si salva con zero responsabili", async ({
    page,
    baseURL,
    casa,
  }) => {
    await openAddFromToday(page, baseURL, casa, "Marco");
    const s = sheet(page);
    await s.type("Da fare").click();
    await s.field.fill("chiamare la nonna");
    await s.person("Laura").click();
    await s.person("Sofia").click();
    await expect(s.button("Dai a Laura e Sofia")).toBeVisible();

    await s.field.fill("Tommaso deve chiamare la nonna");
    await expect(s.person("Tommaso")).toHaveAttribute("aria-pressed", "true");
    await expect(s.who.locator('[aria-pressed="true"]')).toHaveCount(1);

    await s.person("Tommaso").click();
    await s.person("Tu").click();
    await expect(s.button("Aggiungi ai da fare")).toBeVisible();
    await s.person("Tu").click();
    await expect(s.who.locator('[aria-pressed="true"]')).toHaveCount(0);
    await expect(s.button("Aggiungi ai da fare")).toBeVisible();

    await s.button("Aggiungi ai da fare").click();
    await expect(toastWith(page, "Aggiunto ai da fare:")).toBeVisible();
    const rows = await todosOf(casa, "Marco");
    expect(rows).toHaveLength(1);
    expect(await assigneesOf(casa, "Marco", "todo", rows[0]!.id)).toEqual([]);
  });

  test("CA-20: «bollo auto scade il 7 dicembre» sceglie «Tu»; aggiungendo «Laura» la scadenza ha Marco e Laura", async ({
    page,
    baseURL,
    casa,
  }) => {
    await openAddFromToday(page, baseURL, casa, "Marco", {
      type: "scadenza",
    });
    const s = sheet(page);
    await s.field.fill("bollo auto scade il 7 dicembre");
    await expect(s.person("Tu")).toHaveAttribute("aria-pressed", "true");
    await s.person("Laura").click();
    await s.button("Aggiungi alle scadenze").click();

    await expect(toastWith(page, "Aggiunta alle scadenze:")).toBeVisible();
    const rows = await deadlinesOf(casa, "Marco");
    expect(rows).toHaveLength(1);
    expect(await assigneesOf(casa, "Marco", "deadline", rows[0]!.id)).toEqual(
      idsOf(casa, ["Marco", "Laura"]),
    );
  });

  test("CA-27: salvataggio rifiutato: il foglio resta con frase, data e persone e c'è l'avviso", async ({
    page,
    baseURL,
    casa,
  }) => {
    await openAddFromToday(page, baseURL, casa, "Marco");
    const s = sheet(page);
    await s.type("Da fare").click();
    await s.field.fill("comprare il regalo");
    await pickDay(s.date, "2026-10-27");
    await s.person("Laura").click();
    await s.person("Sofia").click();
    await refuseRpc(page, "create_todo");
    await s.button("Dai a Laura e Sofia").click();

    await expect(
      s.dialog.getByRole("alert").filter({ hasText: SAVE_FAILED_ALERT }),
    ).toBeVisible();
    await expect(s.field).toHaveValue("comprare il regalo");
    await expectDay(s.date, "2026-10-27");
    await expect(s.person("Laura")).toHaveAttribute("aria-pressed", "true");
    await expect(s.person("Sofia")).toHaveAttribute("aria-pressed", "true");
    await expect(toastOf(page)).toHaveCount(0);
    expect(await todosOf(casa, "Marco")).toHaveLength(0);
  });

  test("doppio invio: il secondo tocco non crea due cose", async ({
    page,
    baseURL,
    casa,
  }) => {
    await openAddFromToday(page, baseURL, casa, "Marco");
    const s = sheet(page);
    await s.type("Scadenza").click();
    await s.field.fill("bollo auto scade il 7 dicembre");
    const hold = await holdRpc(page, "create_deadline");
    const submit = s.button("Aggiungi alle scadenze");
    await submit.click();
    await expect(submit).toHaveAttribute("aria-busy", "true");
    await submit.click({ force: true });
    hold.release();
    await expect(s.dialog).toHaveCount(0);
    expect(hold.calls()).toBe(1);
    expect(await deadlinesOf(casa, "Marco")).toHaveLength(1);
  });
});

test.describe("Aggiungi · Spesa · «Chi se ne occupa» e cambio di tipo", () => {
  test("CA-30: «latte e pane» con Laura e Tu si salva con i responsabili; «Annulla» toglie cose e responsabili", async ({
    page,
    baseURL,
    casa,
  }) => {
    await openAddFromToday(page, baseURL, casa, "Marco", { type: "spesa" });
    const s = sheet(page);
    await s.field.fill("latte e pane");
    await expect(s.type("Spesa")).toHaveAttribute("aria-pressed", "true");
    await expect(s.who.locator('[aria-pressed="true"]')).toHaveCount(0);
    await expect(s.person("Biscotto")).toHaveCount(0);

    await s.person("Laura").click();
    await s.person("Tu").click();
    await s.button("Aggiungi 2 cose").click();
    const toast = toastWith(page, "2 cose aggiunte alla spesa.");
    await expect(toast).toBeVisible();

    const items = await shoppingOf(casa, "Marco");
    expect(items.map((item) => item.name).sort()).toEqual(["Latte", "Pane"]);
    for (const item of items) {
      expect(
        await assigneesOf(casa, "Marco", "shopping_item", item.id),
      ).toEqual(idsOf(casa, ["Laura", "Marco"]));
    }

    await pauseClock(page);
    await toast.getByRole("button", { name: "Annulla" }).click();
    await expect
      .poll(async () => (await shoppingOf(casa, "Marco")).length)
      .toBe(0);
    for (const item of items) {
      expect(
        await assigneesOf(casa, "Marco", "shopping_item", item.id),
      ).toEqual([]);
    }
  });

  test("CA-29: una Scadenza senza data non si salva in nessuna lista; passando a Spesa l'anteprima mostra la riga e non si salva finché non si tocca il bottone", async ({
    page,
    baseURL,
    casa,
  }) => {
    await openAddFromToday(page, baseURL, casa, "Marco");
    const s = sheet(page);
    const net = recordNetwork(page);
    await s.type("Scadenza").click();
    await s.field.fill("Compleanno Filippo – sld");
    await s.button("Aggiungi alle scadenze").click();
    await s.expectDateError("Manca la data: sceglila o scrivila nella frase.");
    expect(await deadlinesOf(casa, "Marco")).toHaveLength(0);
    expect(await todosOf(casa, "Marco")).toHaveLength(0);
    expect(await shoppingOf(casa, "Marco")).toHaveLength(0);

    await s.type("Spesa").click();
    await expect(s.list.getByRole("listitem")).toHaveCount(1);
    await expect(
      s.list.getByRole("listitem").locator(".riga-lista__titolo"),
    ).toHaveText("Compleanno Filippo – sld");
    await expect(s.button("Aggiungi 1 cosa")).toBeVisible();
    expect(await shoppingOf(casa, "Marco")).toHaveLength(0);
    expect(writesOf(net)).toEqual([]);
  });
});

test.describe("Aggiungi · privacy", () => {
  test("CA-28: l'indirizzo non contiene date, titoli né nomi, a nessun passo", async ({
    page,
    baseURL,
    casa,
  }) => {
    const seen: string[] = [];
    page.on("framenavigated", (frame) => {
      if (frame === page.mainFrame()) seen.push(frame.url());
    });
    await openAddFromToday(page, baseURL, casa, "Marco");
    const s = sheet(page);
    await s.type("Da fare").click();
    await s.field.fill("Laura deve chiamare la nonna entro venerdì");
    seen.push(page.url());
    await pickDay(s.date, "2026-10-26");
    seen.push(page.url());
    await s.person("Sofia").click();
    seen.push(page.url());
    await s.button("Dai a Laura e Sofia").click();
    await expect(toastWith(page, "Dato a Laura e Sofia:")).toBeVisible();
    seen.push(page.url());

    for (const url of seen) {
      const text = decodeURIComponent(url);
      expect(text).not.toMatch(/nonna|laura|sofia|chiamare|2026|venerd/i);
    }
  });
});

test.describe("Aggiungi · valori iniziali", () => {
  test("CA-26: con «Scadenza» «Data» è vuota e il bottone è spento", async ({
    page,
    baseURL,
    casa,
  }) => {
    await openAddFromToday(page, baseURL, casa, "Marco");
    const s = sheet(page);
    await s.type("Scadenza").click();
    await expectNoDay(s.date);
    await expect(s.button("Aggiungi")).toBeDisabled();
  });
});
