import type { Page } from "@playwright/test";
import { expect, pauseClock, test } from "../fixtures/casa";
import {
  eventDialogOf,
  eventsOf,
  openEvent,
  participantRowsOf,
  recordNetwork,
  toastOf,
} from "../fixtures/aggiungi";
import {
  checkOf,
  day,
  from,
  openByAddress,
  openInner,
  openPhrase,
  recordSave,
  save,
  seedRich,
  title,
  to,
  typeTime,
} from "../fixtures/aggiungi-impegno";
import { dateField, expectDay, pickDay } from "../fixtures/campi-data-ora";

// A2 · Aggiungi (#535): the sheet «Nuovo impegno» with its fields, the phrase,
// «Controlla e aggiungi» with «Da verificare», and the sheet of the overlaps.
// The names follow the criteria (CA) of the issue #535; the days are the ones
// of the browser clock, fixed at Tuesday 20 October 2026, 15:52 in Rome ([OR]),
// where the issue uses 2037. A test with no CA number proves something the
// issue does not list. Every test builds its own throwaway Nests; what is
// saved is read from the database with the administrative key.

test.use({ locale: "it-IT", timezoneId: "Europe/Rome" });

test.describe("Aggiungi · Nuovo impegno · campi", () => {
  test("CA-1: si apre con il fuoco su «Titolo», solo «Marco» scelto e senza selettore «Tipo»", async ({
    page,
    baseURL,
    casa,
  }) => {
    await openEvent(page, baseURL, casa, "Marco");
    const dialog = eventDialogOf(page);
    await expect(title(page)).toBeFocused();
    await expect(from(page)).toHaveValue("16:00");
    await expect(to(page)).toHaveValue("17:00");
    await expectDay(day(page), "2026-10-20");
    await expect(
      dialog.getByRole("button", { name: "Marco", exact: true }),
    ).toHaveAttribute("aria-pressed", "true");
    await expect(dialog.getByRole("group", { name: "Tipo" })).toHaveCount(0);
    await expect(dialog.getByText("Tipo", { exact: true })).toHaveCount(0);
    await expect(dialog.getByText("Anche su")).toHaveCount(0);
    await expect(dialog.getByText("Cosa portare")).toHaveCount(0);
    await expect(dialog.getByText("Lo porta")).toHaveCount(0);
    // The other people are there, not pressed; «Tutto il giorno» is off
    for (const other of ["Laura", "Sofia", "Tommaso", "Biscotto"]) {
      await expect(
        dialog.getByRole("button", { name: other, exact: true }),
      ).toHaveAttribute("aria-pressed", "false");
    }
    await expect(
      dialog.getByRole("switch", { name: "Tutto il giorno" }),
    ).toHaveAttribute("aria-checked", "false");
    await expect(
      dialog.getByRole("button", { name: /^Si ripete/ }),
    ).toContainText("Mai");
    await expect(dialog.getByRole("button", { name: /^Avviso/ })).toContainText(
      "Un'ora prima",
    );
  });

  test("CA-2: «?giorno=» valido è il giorno del foglio, non valido è oggi", async ({
    page,
    baseURL,
    casa,
  }) => {
    await openByAddress(page, baseURL, casa, "Marco", "?giorno=2026-12-01");
    await expectDay(day(page), "2026-12-01");
    await page.goto("/aggiungi?giorno=2026-13-40");
    await expect(eventDialogOf(page)).toBeVisible({ timeout: 20_000 });
    await expectDay(day(page), "2026-10-20");
  });

  test("CA-3: alle 23:20 Dalle è 23:00 e Alle 23:59", async ({
    page,
    baseURL,
    casa,
  }) => {
    await openEvent(page, baseURL, casa, "Marco", {
      time: new Date("2026-10-20T21:20:00Z"),
    });
    await expect(from(page)).toHaveValue("23:00");
    await expect(to(page)).toHaveValue("23:59");
  });

  test("CA-4: cambiando Dalle da 16:00 a 17:30 Alle diventa 18:30", async ({
    page,
    baseURL,
    casa,
  }) => {
    await openEvent(page, baseURL, casa, "Marco");
    await typeTime(from(page), "17:30");
    await expect(to(page)).toHaveValue("18:30");
  });

  test("CA-5: senza titolo «Salva» porta all'errore, il fuoco va su «Titolo» e non si salva niente", async ({
    page,
    baseURL,
    casa,
  }) => {
    const calls = await recordSave(page);
    await openEvent(page, baseURL, casa, "Marco");
    await save(page).click();
    await expect(title(page)).toHaveAttribute("aria-invalid", "true");
    await expect(title(page)).toHaveAccessibleDescription(
      "Scrivi che cosa: basta una parola.",
    );
    await expect(title(page)).toBeFocused();
    expect(await eventsOf(casa)).toHaveLength(0);
    // No request left: neither the overlaps check nor the save
    expect(calls.creates).toHaveLength(0);
    expect(calls.conflictChecks()).toBe(0);

    await title(page).fill("Dentista");
    await expect(title(page)).not.toHaveAttribute("aria-invalid", "true");
  });

  test("CA-6: Alle prima di Dalle o uguale dà «Finisce prima di cominciare» e non salva", async ({
    page,
    baseURL,
    casa,
  }) => {
    const calls = await recordSave(page);
    await openEvent(page, baseURL, casa, "Marco");
    await title(page).fill("Dentista");
    await typeTime(from(page), "17:00");
    for (const end of ["16:30", "17:00"]) {
      await typeTime(to(page), end);
      await save(page).click();
      await expect(
        eventDialogOf(page).getByText(
          "Finisce prima di cominciare: controlla gli orari.",
        ),
      ).toBeVisible();
      await expect(from(page)).toBeFocused();
    }
    expect(await eventsOf(casa)).toHaveLength(0);
    expect(calls.creates).toHaveLength(0);
  });

  test("CA-7: senza nessuna persona «Salva» dà «Scegli almeno una persona.» e non salva", async ({
    page,
    baseURL,
    casa,
  }) => {
    const calls = await recordSave(page);
    await openEvent(page, baseURL, casa, "Marco");
    const dialog = eventDialogOf(page);
    await title(page).fill("Dentista");
    const marco = dialog.getByRole("button", { name: "Marco", exact: true });
    await expect(marco).toHaveAttribute("aria-pressed", "true");
    await marco.click();
    await expect(marco).toHaveAttribute("aria-pressed", "false");
    await save(page).click();
    await expect(dialog.getByText("Scegli almeno una persona.")).toBeVisible();
    expect(await eventsOf(casa)).toHaveLength(0);
    expect(calls.creates).toHaveLength(0);
  });

  test("CA-10: un testo di 101 caratteri incollato nel titolo ne conserva 100", async ({
    page,
    baseURL,
    casa,
  }) => {
    await openEvent(page, baseURL, casa, "Marco");
    await title(page).focus();
    await page.keyboard.insertText("a".repeat(101));
    expect(await title(page).inputValue()).toHaveLength(100);
  });

  test("con i valori iniziali «Dentista» crea l'impegno di oggi alle 16:00 per Marco", async ({
    page,
    baseURL,
    casa,
  }) => {
    await openEvent(page, baseURL, casa, "Marco");
    await title(page).fill("Dentista");
    await save(page).click();
    await expect(eventDialogOf(page)).toHaveCount(0);
    await expect(toastOf(page)).toContainText("Aggiunto");

    const rows = await eventsOf(casa);
    expect(rows).toHaveLength(1);
    expect(rows[0]).toMatchObject({
      title: "Dentista",
      recurrence: "none",
      all_day: false,
    });
    expect(new Date(rows[0]!.starts_at).toISOString()).toBe(
      "2026-10-20T14:00:00.000Z",
    );
    expect(new Date(rows[0]!.ends_at).toISOString()).toBe(
      "2026-10-20T15:00:00.000Z",
    );
    expect(rows[0]!.memberIds).toEqual([casa.members["Marco"]]);
  });

  test("CA-39: «Annulla» entro 6 secondi toglie l'impegno in ogni occorrenza", async ({
    page,
    baseURL,
    casa,
  }) => {
    await openEvent(page, baseURL, casa, "Marco");
    const dialog = eventDialogOf(page);
    await title(page).fill("Nuoto");
    await dialog.getByRole("button", { name: /^Si ripete/ }).click();
    const repeat = page.getByRole("dialog", { name: "Si ripete", exact: true });
    await repeat.getByRole("radio", { name: "Ogni settimana" }).click();
    await repeat.getByRole("button", { name: "Fatto" }).click();
    await save(page).click();
    await expect(toastOf(page)).toBeVisible();
    // One row holds the whole series: its participants go with it
    expect(await eventsOf(casa)).toHaveLength(1);
    await toastOf(page).getByRole("button", { name: "Annulla" }).click();
    await expect.poll(async () => (await eventsOf(casa)).length).toBe(0);
    await expect.poll(() => participantRowsOf(casa)).toBe(0);
  });

  test("Dove e Si ripete dai fogli interni si salvano con l'impegno", async ({
    page,
    baseURL,
    casa,
  }) => {
    await openEvent(page, baseURL, casa, "Marco");
    const dialog = eventDialogOf(page);
    await title(page).fill("Nuoto");
    await dialog.getByRole("button", { name: /^Dove/ }).click();
    const place = page.getByRole("dialog", { name: "Dove", exact: true });
    await place.getByRole("textbox", { name: "Luogo" }).fill("Piscina");
    await place.getByRole("button", { name: "Fatto" }).click();
    await expect(place).toHaveCount(0);

    await dialog.getByRole("button", { name: /^Si ripete/ }).click();
    const repeat = page.getByRole("dialog", { name: "Si ripete", exact: true });
    await repeat.getByRole("radio", { name: "Ogni settimana" }).click();
    await repeat.getByRole("button", { name: "Fatto" }).click();
    await expect(repeat).toHaveCount(0);

    await save(page).click();
    await expect(eventDialogOf(page)).toHaveCount(0);
    const rows = await eventsOf(casa);
    expect(rows).toHaveLength(1);
    expect(rows[0]).toMatchObject({
      location: "Piscina",
      recurrence: "weekly",
      recurrence_weekdays: [2],
    });
  });

  test("«Si ripete» è un gruppo di radio: le frecce spostano la scelta", async ({
    page,
    baseURL,
    casa,
  }) => {
    await openEvent(page, baseURL, casa, "Marco");
    await eventDialogOf(page)
      .getByRole("button", { name: /^Si ripete/ })
      .click();
    const repeat = page.getByRole("dialog", { name: "Si ripete", exact: true });
    const group = repeat.getByRole("radiogroup", { name: "Si ripete" });
    const first = group.getByRole("radio").first();
    await expect(first).toHaveAttribute("aria-checked", "true");
    await first.focus();
    await page.keyboard.press("ArrowRight");
    await expect(group.getByRole("radio").nth(1)).toHaveAttribute(
      "aria-checked",
      "true",
    );
    await expect(group.getByRole("radio").nth(1)).toBeFocused();
    await expect(first).toHaveAttribute("aria-checked", "false");
  });

  test("CA-39: dopo 6 secondi l'avviso è sparito", async ({
    page,
    baseURL,
    casa,
  }) => {
    await openEvent(page, baseURL, casa, "Marco");
    await title(page).fill("Dentista");
    await save(page).click();
    await expect(toastOf(page)).toBeVisible();
    await pauseClock(page);
    // The clock stops about 2 s later: 2 + 2,5 s is still under 6 s
    await page.clock.runFor(2500);
    await expect(toastOf(page)).toBeVisible();
    await page.clock.runFor(2500);
    await expect(toastOf(page)).toHaveCount(0);
  });

  test("cambiando «Giorno» dopo «Ogni settimana» il giorno della serie lo segue e si salva", async ({
    page,
    baseURL,
    casa,
  }) => {
    await openEvent(page, baseURL, casa, "Marco");
    const dialog = eventDialogOf(page);
    await title(page).fill("Nuoto");
    await dialog.getByRole("button", { name: /^Si ripete/ }).click();
    const repeat = page.getByRole("dialog", { name: "Si ripete", exact: true });
    await repeat.getByRole("radio", { name: "Ogni settimana" }).click();
    await repeat.getByRole("button", { name: "Fatto" }).click();
    await expect(repeat).toHaveCount(0);

    // Tuesday 20 → Wednesday 21: the series follows
    await pickDay(day(page), "2026-10-21");
    await expect(
      dialog.getByRole("button", { name: /^Si ripete.*mercoledì/i }),
    ).toBeVisible();
    await save(page).click();
    await expect(eventDialogOf(page)).toHaveCount(0);
    const rows = await eventsOf(casa);
    expect(rows).toHaveLength(1);
    expect(rows[0]).toMatchObject({
      recurrence: "weekly",
      recurrence_weekdays: [3],
    });
  });

  test("cambiando «Giorno» oltre «Una data» la fine della serie non parte e si salva", async ({
    page,
    baseURL,
    casa,
  }) => {
    await openEvent(page, baseURL, casa, "Marco");
    const dialog = eventDialogOf(page);
    await title(page).fill("Nuoto");
    await dialog.getByRole("button", { name: /^Si ripete/ }).click();
    const repeat = page.getByRole("dialog", { name: "Si ripete", exact: true });
    await repeat.getByRole("radio", { name: "Ogni settimana" }).click();
    await repeat.getByRole("radio", { name: "Una data" }).click();
    await pickDay(dateField(repeat, "Data di fine"), "2026-11-03");
    await repeat.getByRole("button", { name: "Fatto" }).click();
    await expect(repeat).toHaveCount(0);

    await pickDay(day(page), "2026-11-10");
    await save(page).click();
    await expect(eventDialogOf(page)).toHaveCount(0);
    const rows = await eventsOf(casa);
    expect(rows).toHaveLength(1);
    expect(rows[0]).toMatchObject({
      recurrence: "weekly",
      recurrence_weekdays: [2],
      recurrence_until: null,
    });
  });
});

test.describe("Aggiungi · Nuovo impegno · frase e «Da verificare»", () => {
  test("CA-28: «Nuoto Sofia giovedì dalle 17 alle 18:30» non ha nessun «Da verificare» e si salva con Sofia", async ({
    page,
    baseURL,
    casa,
  }) => {
    await openEvent(page, baseURL, casa, "Marco");
    await openPhrase(page, "Nuoto Sofia giovedì dalle 17 alle 18:30");
    await eventDialogOf(page).getByRole("button", { name: "Avanti" }).click();
    const check = checkOf(page);
    await expect(check.getByTestId("aggiungi-controlla")).toBeVisible();
    await expect(check.getByText("Da verificare")).toHaveCount(0);
    await check.getByRole("button", { name: "Aggiungi così" }).click();
    await expect(check).toHaveCount(0);

    const rows = await eventsOf(casa);
    expect(rows).toHaveLength(1);
    expect(rows[0]!.title).toBe("Nuoto Sofia");
    expect(new Date(rows[0]!.starts_at).toISOString()).toBe(
      "2026-10-22T15:00:00.000Z",
    );
    expect(new Date(rows[0]!.ends_at).toISOString()).toBe(
      "2026-10-22T16:30:00.000Z",
    );
    expect(rows[0]!.memberIds).toEqual([casa.members["Sofia"]]);
    expect(rows[0]!.unverified_fields).toEqual([]);
  });

  test("CA-29: «dentista» mostra «Da verificare» su giorno, ora e persone e si salva tutto il giorno", async ({
    page,
    baseURL,
    casa,
  }) => {
    await openEvent(page, baseURL, casa, "Marco");
    await openPhrase(page, "dentista");
    await eventDialogOf(page).getByRole("button", { name: "Avanti" }).click();
    const check = checkOf(page);
    await expect(check.getByTestId("aggiungi-controlla")).toBeVisible();
    await expect(check.getByText("Da verificare").first()).toBeVisible();
    await expect(
      check.getByText("Non l'hai detto: l'ho messo oggi."),
    ).toBeVisible();
    await expect(
      check.getByText("Non l'hai detto: l'ho messo per tutto il giorno."),
    ).toBeVisible();
    await check.getByRole("button", { name: "Aggiungi così" }).click();
    await expect(check).toHaveCount(0);

    const rows = await eventsOf(casa);
    expect(rows).toHaveLength(1);
    expect(rows[0]).toMatchObject({ title: "Dentista", all_day: true });
    expect([...rows[0]!.unverified_fields].sort()).toEqual([
      "day",
      "members",
      "time",
    ]);
  });

  for (const phrase of ["", "domani alle 17"]) {
    test(`CA-30: la frase «${phrase}» senza titolo dà l'errore sotto il campo e non va avanti`, async ({
      page,
      baseURL,
      casa,
    }) => {
      await openEvent(page, baseURL, casa, "Marco");
      const dialog = eventDialogOf(page);
      await openPhrase(page, phrase);
      await dialog.getByRole("button", { name: "Avanti" }).click();
      const field = dialog.getByRole("textbox", {
        name: "Scrivi o detta una frase",
      });
      await expect(field).toHaveAccessibleDescription(
        /Scrivi che cosa: basta una parola\./,
      );
      await expect(checkOf(page)).toHaveCount(0);
      await expect(field).toHaveValue(phrase);
      expect(await eventsOf(casa)).toHaveLength(0);
    });
  }

  test("«Annulla» e «Compila i campi a mano» svuotano la frase", async ({
    page,
    baseURL,
    casa,
  }) => {
    await openEvent(page, baseURL, casa, "Marco");
    const dialog = eventDialogOf(page);
    const phrase = dialog.getByRole("textbox", {
      name: "Scrivi o detta una frase",
    });
    for (const way of ["Annulla", "Compila i campi a mano"]) {
      await openPhrase(page, "pizza con i nonni sabato sera");
      await dialog.getByRole("button", { name: way }).click();
      await expect(title(page)).toBeVisible();
      await dialog
        .getByRole("button", { name: "Scrivilo con una frase" })
        .click();
      await expect(phrase).toHaveValue("");
      await dialog.getByRole("button", { name: "Annulla" }).click();
    }
  });

  test("la frase parte dai valori iniziali, non da quelli già scritti nei campi", async ({
    page,
    baseURL,
    casa,
  }) => {
    await openEvent(page, baseURL, casa, "Marco");
    const dialog = eventDialogOf(page);
    await dialog.getByRole("button", { name: /^Si ripete/ }).click();
    const repeat = page.getByRole("dialog", { name: "Si ripete", exact: true });
    await repeat.getByRole("radio", { name: "Ogni settimana" }).click();
    await repeat.getByRole("button", { name: "Fatto" }).click();
    await expect(repeat).toHaveCount(0);

    await openPhrase(page, "Nuoto Sofia giovedì alle 17");
    await dialog.getByRole("button", { name: "Avanti" }).click();
    const check = checkOf(page);
    await check.getByRole("button", { name: "Aggiungi così" }).click();
    await expect(check).toHaveCount(0);
    const rows = await eventsOf(casa);
    expect(rows).toHaveLength(1);
    expect(rows[0]).toMatchObject({ recurrence: "none" });
  });

  test("«Controlla e aggiungi»: cambiando «Giorno» la ripetizione non resta indietro", async ({
    page,
    baseURL,
    casa,
  }) => {
    await openEvent(page, baseURL, casa, "Marco");
    await openPhrase(page, "Nuoto Sofia giovedì alle 17");
    await eventDialogOf(page).getByRole("button", { name: "Avanti" }).click();
    const check = checkOf(page);
    await check.getByRole("button", { name: "Cambia" }).nth(1).click();
    await pickDay(dateField(check, "Giorno"), "2026-10-23");
    await check.getByRole("button", { name: "Aggiungi così" }).click();
    await expect(check).toHaveCount(0);
    const rows = await eventsOf(casa);
    expect(rows).toHaveLength(1);
    expect(new Date(rows[0]!.starts_at).toISOString()).toBe(
      "2026-10-23T15:00:00.000Z",
    );
  });

  test("«Controlla e aggiungi» senza persone: il fuoco va ai pallini di «Per chi»", async ({
    page,
    baseURL,
    casa,
  }) => {
    await openEvent(page, baseURL, casa, "Marco");
    await openPhrase(page, "Dentista giovedì alle 17");
    await eventDialogOf(page).getByRole("button", { name: "Avanti" }).click();
    const check = checkOf(page);
    // The phrase named nobody: the whole Nest is chosen. Take everybody off.
    const chosen = check
      .getByTestId("aggiungi-controlla-per-chi")
      .locator('[aria-pressed="true"]');
    await expect(chosen.first()).toBeVisible();
    while ((await chosen.count()) > 0) await chosen.first().click();
    await check.getByRole("button", { name: "Aggiungi così" }).click();
    await expect(check.getByText("Scegli almeno una persona.")).toBeVisible();
    await expect(
      check
        .getByTestId("aggiungi-controlla-per-chi")
        .getByRole("button")
        .first(),
    ).toBeFocused();
    expect(await eventsOf(casa)).toHaveLength(0);
  });
});

test.describe("Aggiungi · Nuovo impegno · sovrapposti", () => {
  // [OR] is Tuesday 20 October 2026: the football of Tommaso is on Thursday
  // 22 October, 17:40-19:00 in Rome (CEST), taken there by Marco.
  async function overlapOf(
    page: Page,
    baseURL: string | undefined,
    nest: Parameters<typeof openEvent>[2],
  ) {
    const calls = await recordSave(page);
    await seedRich(nest, "Marco", {
      title: "Calcio Tommaso",
      starts: "2026-10-22T15:40:00Z",
      ends: "2026-10-22T17:00:00Z",
      visibility: "household",
      who: ["Tommaso"],
      escort: "Marco",
    });
    await openEvent(page, baseURL, nest, "Marco");
    await title(page).fill("Commercialista");
    await pickDay(day(page), "2026-10-22");
    await typeTime(from(page), "17:00");
    await typeTime(to(page), "18:30");
    await save(page).click();
    const overlap = page.getByRole("dialog", {
      name: "Giovedì alle 17:40 hai già un impegno",
    });
    await expect(overlap).toBeVisible();
    return { overlap, calls };
  }

  test("CA-34: se Marco ha già un impegno si apre il foglio dei sovrapposti e nulla è salvato", async ({
    page,
    baseURL,
    casa,
  }) => {
    const { overlap, calls } = await overlapOf(page, baseURL, casa);
    await expect(overlap.getByText("17:40", { exact: true })).toBeVisible();
    await expect(overlap.getByText("Calcio Tommaso")).toBeVisible();
    await expect(overlap.getByText("Fino alle 19:00")).toBeVisible();
    await expect(
      overlap.getByText("Non puoi essere in due posti. Che cosa preferisci?"),
    ).toBeVisible();
    await expect(
      overlap.getByRole("button", { name: "Cambia l'orario" }),
    ).toBeFocused();
    await expect(
      overlap.getByRole("button", { name: "Salva lo stesso" }),
    ).toBeVisible();
    // Only the football of the seed: nothing saved, no `create_event` sent
    expect(await eventsOf(casa)).toHaveLength(1);
    expect(calls.creates).toHaveLength(0);
    // «Chiedi a Laura di portare Tommaso» is not there (D5)
    await expect(overlap.getByText(/Chiedi a/)).toHaveCount(0);
  });

  test("CA-35: «Salva lo stesso» manda una sola create_event", async ({
    page,
    baseURL,
    casa,
  }) => {
    const { overlap, calls } = await overlapOf(page, baseURL, casa);
    await overlap.getByRole("button", { name: "Salva lo stesso" }).click();
    await expect.poll(async () => (await eventsOf(casa)).length).toBe(2);
    expect(calls.creates).toHaveLength(1);
    expect(calls.creates[0]).toMatchObject({ p_title: "Commercialista" });
    // The second save does not ask the overlaps again
    expect(calls.conflictChecks()).toBe(1);
  });

  test("CA-35: «Cambia l'orario» chiude il foglio, porta il fuoco su «Dalle» e non salva", async ({
    page,
    baseURL,
    casa,
  }) => {
    const { overlap, calls } = await overlapOf(page, baseURL, casa);
    await overlap.getByRole("button", { name: "Cambia l'orario" }).click();
    await expect(overlap).toHaveCount(0);
    await expect(eventDialogOf(page)).toBeVisible();
    await expect(from(page)).toBeFocused();
    expect(await eventsOf(casa)).toHaveLength(1);
    expect(calls.creates).toHaveLength(0);
  });

  test("la X del foglio dei sovrapposti fa come «Cambia l'orario»: il fuoco va su «Dalle»", async ({
    page,
    baseURL,
    casa,
  }) => {
    const { overlap } = await overlapOf(page, baseURL, casa);
    await overlap.getByRole("button", { name: "Chiudi" }).click();
    await expect(overlap).toHaveCount(0);
    await expect(from(page)).toBeFocused();
    expect(await eventsOf(casa)).toHaveLength(1);
  });

  test("Esc sul foglio dei sovrapposti fa come «Cambia l'orario»: il fuoco va su «Dalle»", async ({
    page,
    baseURL,
    casa,
  }) => {
    const { overlap } = await overlapOf(page, baseURL, casa);
    await page.keyboard.press("Escape");
    await expect(overlap).toHaveCount(0);
    await expect(eventDialogOf(page)).toBeVisible();
    await expect(from(page)).toBeFocused();
    expect(await eventsOf(casa)).toHaveLength(1);
  });

  test("CA-36: un impegno «Solo io» di un'altra persona dà «Occupato» e non rivela né titolo né luogo", async ({
    page,
    baseURL,
    bianchi,
  }) => {
    // Giulia's event «Solo io» (Tuesday 20 October 16:00-17:00 Rome); Paolo
    // saves 16:30-17:30 for Giulia. Giulia's account made it, Paolo only sees
    // that she is busy.
    const calls = await recordSave(page);
    const network = recordNetwork(page);
    await seedRich(bianchi, "Giulia", {
      title: "Visita riservata",
      starts: "2026-10-20T14:00:00Z",
      ends: "2026-10-20T15:00:00Z",
      visibility: "busy",
      who: ["Giulia"],
      location: "Studio privato",
    });
    await openEvent(page, baseURL, bianchi, "Paolo");
    const dialog = eventDialogOf(page);
    await title(page).fill("Dentista");
    await typeTime(from(page), "16:30");
    await typeTime(to(page), "17:30");
    await dialog.getByRole("button", { name: "Giulia", exact: true }).click();
    await save(page).click();
    const overlap = page.getByRole("dialog", {
      name: /Giulia ha già un impegno$/,
    });
    await expect(overlap).toBeVisible();
    await expect(overlap.getByText("Occupato")).toBeVisible();
    await expect(overlap.getByText("Visita riservata")).toHaveCount(0);
    await expect(page.locator("body")).not.toContainText("Visita riservata");
    await expect(page.locator("body")).not.toContainText("Studio privato");
    expect(calls.creates).toHaveLength(0);
    // Nothing of Giulia's event travelled to Paolo's browser
    const everything = [
      ...(await network.texts()),
      ...network.requests.map((request) => request.url),
    ].join("\n");
    expect(everything).not.toContain("Visita riservata");
    expect(everything).not.toContain("Studio privato");
  });

  test("CA-37: un impegno «Tutto il giorno» si salva senza foglio dei sovrapposti", async ({
    page,
    baseURL,
    casa,
  }) => {
    const calls = await recordSave(page);
    await seedRich(casa, "Marco", {
      title: "Riunione",
      starts: "2026-10-20T14:00:00Z",
      ends: "2026-10-20T15:00:00Z",
      visibility: "household",
      who: ["Marco"],
    });
    await openEvent(page, baseURL, casa, "Marco");
    await title(page).fill("Giornata al mare");
    await eventDialogOf(page)
      .getByRole("switch", { name: "Tutto il giorno" })
      .click();
    await save(page).click();
    await expect(eventDialogOf(page)).toHaveCount(0);
    await expect.poll(async () => (await eventsOf(casa)).length).toBe(2);
    expect(calls.conflictChecks()).toBe(0);
    expect(calls.creates).toHaveLength(1);
  });

  test("CA-37: senza sovrapposti si salva subito, senza foglio", async ({
    page,
    baseURL,
    casa,
  }) => {
    const calls = await recordSave(page);
    await openEvent(page, baseURL, casa, "Marco");
    await title(page).fill("Dentista");
    await save(page).click();
    await expect(eventDialogOf(page)).toHaveCount(0);
    await expect.poll(async () => (await eventsOf(casa)).length).toBe(1);
    expect(calls.conflictChecks()).toBe(1);
    expect(calls.creates).toHaveLength(1);
  });

  test("CA-37: se find_event_conflicts risponde 500 si salva senza foglio", async ({
    page,
    baseURL,
    casa,
  }) => {
    const calls = await recordSave(page, { failConflicts: true });
    await seedRich(casa, "Marco", {
      title: "Riunione",
      starts: "2026-10-20T14:00:00Z",
      ends: "2026-10-20T15:00:00Z",
      visibility: "household",
      who: ["Marco"],
    });
    await openEvent(page, baseURL, casa, "Marco");
    await title(page).fill("Dentista");
    await save(page).click();
    await expect(eventDialogOf(page)).toHaveCount(0);
    await expect(page.getByTestId("aggiungi-sovrapposti")).toHaveCount(0);
    await expect.poll(async () => (await eventsOf(casa)).length).toBe(2);
    expect(calls.conflictChecks()).toBeGreaterThan(0);
    expect(calls.creates).toHaveLength(1);
  });
});

test.describe("Aggiungi · Nuovo impegno · privacy e isolamento", () => {
  test("CA-43: Paolo (altro Nest) salva alla stessa ora del calcio di Tommaso: nessun foglio e nessun nome del Nest di Marco", async ({
    page,
    baseURL,
    casa,
    bianchi,
  }) => {
    const NEST_A = ["Marco", "Laura", "Sofia", "Tommaso", "Biscotto", "Calcio"];
    await seedRich(casa, "Marco", {
      title: "Calcio Tommaso",
      starts: "2026-10-22T15:40:00Z",
      ends: "2026-10-22T17:00:00Z",
      visibility: "household",
      who: ["Tommaso"],
      escort: "Marco",
    });
    const calls = await recordSave(page);
    const network = recordNetwork(page);
    await openEvent(page, baseURL, bianchi, "Paolo");
    const dialog = eventDialogOf(page);
    await expect(
      dialog.getByRole("button", { name: "Paolo", exact: true }),
    ).toHaveAttribute("aria-pressed", "true");
    // Per chi: the people of Paolo's Nest, with the child Leo
    await dialog.getByRole("button", { name: "Leo", exact: true }).click();
    for (const nameOfA of NEST_A) {
      await expect(dialog.getByText(nameOfA, { exact: false })).toHaveCount(0);
    }

    // «Chi porta e chi riprende»: only the adults of this Nest
    const rides = await openInner(
      page,
      "Cambia Lo porta",
      "Chi porta e chi riprende",
    );
    await expect(
      rides.getByRole("radiogroup", { name: "Lo porta" }),
    ).toContainText("Giulia");
    for (const nameOfA of NEST_A) {
      await expect(rides.getByText(nameOfA, { exact: false })).toHaveCount(0);
    }
    await rides.getByRole("button", { name: "Fatto" }).click();
    await expect(rides).toHaveCount(0);

    // «Solo alcune persone»: the other adults of this Nest
    const who = await openInner(page, "Chi lo vede", "Chi lo vede");
    await who.getByRole("radio", { name: /^Solo alcune persone/ }).click();
    await expect(who.getByRole("group", { name: "Chi lo vede" })).toContainText(
      "Giulia",
    );
    for (const nameOfA of NEST_A) {
      await expect(who.getByText(nameOfA, { exact: false })).toHaveCount(0);
    }
    await who.getByRole("button", { name: "Annulla" }).click();
    await expect(who).toHaveCount(0);

    // Same hour as the football (Thursday 17:00-18:30): saved, no overlaps sheet
    await title(page).fill("Dentista");
    await pickDay(day(page), "2026-10-22");
    await typeTime(from(page), "17:00");
    await typeTime(to(page), "18:30");
    await save(page).click();
    await expect(eventDialogOf(page)).toHaveCount(0);
    expect(calls.creates).toHaveLength(1);
    expect(await eventsOf(bianchi)).toHaveLength(1);
    await expect(page.getByTestId("aggiungi-sovrapposti")).toHaveCount(0);

    // No answer or request carries a name or a title of the other Nest
    const everything = [
      ...(await network.texts()),
      ...network.requests.map((request) => `${request.url} ${request.body}`),
    ].join("\n");
    for (const nameOfA of NEST_A) {
      expect(everything).not.toContain(nameOfA);
    }
  });

  test("CA-32: la frase non parte con nessuna richiesta prima del salvataggio, né sta nell'indirizzo", async ({
    page,
    baseURL,
    casa,
  }) => {
    const phrase = "pizza con i nonni sabato sera";
    const seen: string[] = [];
    page.on("request", (request) => {
      seen.push(
        decodeURIComponent(`${request.url()} ${request.postData() ?? ""}`)
          .replace(/\+/g, " ")
          .toLowerCase(),
      );
    });
    await openEvent(page, baseURL, casa, "Marco");
    await openPhrase(page, phrase);
    await eventDialogOf(page).getByRole("button", { name: "Avanti" }).click();
    const check = checkOf(page);
    await expect(check.getByTestId("aggiungi-controlla")).toBeVisible();
    expect(decodeURIComponent(page.url())).not.toMatch(/pizza|nonni|sabato/i);

    // Everything sent up to here: nothing carries the phrase, or a piece of it
    // that is not the title (the title is only sent when saving)
    const before = [...seen];
    for (const request of before) {
      expect(request).not.toContain("pizza");
      expect(request).not.toContain("nonni");
      expect(request).not.toContain("sabato");
    }
    const origins = new Set<string>([new URL(baseURL ?? page.url()).host]);
    origins.add(
      new URL(process.env.NEXT_PUBLIC_SUPABASE_URL ?? baseURL ?? "http://x")
        .host,
    );

    await check.getByRole("button", { name: "Aggiungi così" }).click();
    await expect(check).toHaveCount(0);
    // After saving: the title travels, the whole phrase never does
    for (const request of seen) {
      expect(request).not.toContain(phrase);
      expect(request).not.toContain("sabato sera");
      const url = request.split(" ")[0] ?? "";
      if (/^https?:\/\//.test(url)) {
        expect(origins.has(new URL(url).host)).toBe(true);
      }
    }
  });
});
