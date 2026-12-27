import type { Page } from "@playwright/test";
import { buildNest, expect, test } from "../fixtures/casa";
import {
  eventDialogOf,
  eventsOf,
  openEvent,
  phraseOf,
  toastOf,
} from "../fixtures/aggiungi";
import {
  checkOf,
  day,
  from,
  openInner,
  openPhrase,
  person,
  recordSave,
  row,
  save,
  title,
  to,
  typeTime,
  type SaveRecorder,
} from "../fixtures/aggiungi-impegno";
import { dateField, expectDay, pickDay } from "../fixtures/campi-data-ora";
import { LEGACY_AREAS } from "../fixtures/i18n-scan";
import { setPreferences } from "../fixtures/preferenze";
import { empty, openSearch, typeSearch } from "../fixtures/ricerca";
import {
  throwawayConfigured,
  throwawaySkipReason,
} from "../fixtures/throwaway-user";

// A2 · Aggiungi (#535), second part: the criteria of the fields, the inner
// sheets, the phrase, the outcome and the errors. The first part is
// `aggiungi-impegno.spec.ts`. [OR] is Tuesday 20 October 2026, 15:52 in Rome
// (the issue says 2037): Rome is on summer time (UTC+2) until 25 October and on
// winter time (UTC+1) after it, so «1 dicembre 17:00» is 16:00 UTC and
// «sabato 24 ottobre 20:00» is 18:00 UTC. What the page sends to the database
// is read from the call of `create_event` itself (`recordSave`).
//
// CA-42 (no network) follows the decision of the coordinator of 9 December on
// the issue: until F7 (#148) exists the sheet stays open with its values and
// says «Sei senza rete: non è salvato.»; the queue is a test of F7.

test.use({ locale: "it-IT", timezoneId: "Europe/Rome" });

const SAVE_FAILED =
  "Non siamo riusciti a salvare l'impegno. Controlla la connessione e riprova.";

/** The only call of `create_event`, once the page has sent it. */
async function onlyCall(calls: SaveRecorder) {
  await expect.poll(() => calls.creates.length).toBe(1);
  return calls.creates[0]!;
}

/** Tuesday 1 December, every week on Tuesday until 8 June (CA-11). */
async function chooseSeries(page: Page) {
  await pickDay(day(page), "2026-12-01");
  const repeat = await openInner(page, "Si ripete", "Si ripete");
  await repeat
    .getByRole("radio", { name: "Ogni settimana", exact: true })
    .click();
  await repeat.getByRole("button", { name: /^Mar,/ }).click();
  await repeat.getByRole("radio", { name: "Una data", exact: true }).click();
  await pickDay(dateField(repeat, "Data di fine"), "2027-06-08");
  await repeat.getByRole("button", { name: "Fatto" }).click();
  await expect(repeat).toHaveCount(0);
}

test.describe("A2 · campi e salvataggio", () => {
  test("CA-8: «Minibasket Tommaso» il 1 dicembre 17:00–18:00 per Tommaso arriva a create_event così", async ({
    page,
    baseURL,
    casa,
  }) => {
    const calls = await recordSave(page);
    await openEvent(page, baseURL, casa, "Marco");
    await title(page).fill("Minibasket Tommaso");
    await pickDay(day(page), "2026-12-01");
    await typeTime(from(page), "17:00");
    await expect(to(page)).toHaveValue("18:00");
    await person(page, "Tommaso").click();
    await person(page, "Marco").click();
    await expect(person(page, "Tommaso")).toHaveAttribute(
      "aria-pressed",
      "true",
    );
    await expect(person(page, "Marco")).toHaveAttribute(
      "aria-pressed",
      "false",
    );
    await save(page).click();

    const call = await onlyCall(calls);
    expect(call).toMatchObject({
      p_title: "Minibasket Tommaso",
      p_starts_at: "2026-12-01T16:00:00.000Z",
      p_ends_at: "2026-12-01T17:00:00.000Z",
      p_member_ids: [casa.members["Tommaso"]],
      p_reminder_minutes_before: 60,
    });
    expect(call["p_all_day"] ?? false).toBe(false);
  });

  test("CA-9: «Tutto il giorno» nasconde Dalle, Alle e Avviso e salva da mezzanotte a mezzanotte", async ({
    page,
    baseURL,
    casa,
  }) => {
    const calls = await recordSave(page);
    await openEvent(page, baseURL, casa, "Marco");
    await title(page).fill("Gita");
    await pickDay(day(page), "2026-12-01");
    await expect(from(page)).toBeVisible();
    await expect(row(page, "Avviso")).toBeVisible();
    await eventDialogOf(page)
      .getByRole("switch", { name: "Tutto il giorno" })
      .click();
    await expect(from(page)).toHaveCount(0);
    await expect(to(page)).toHaveCount(0);
    await expect(row(page, "Avviso")).toHaveCount(0);
    await save(page).click();

    const call = await onlyCall(calls);
    expect(call).toMatchObject({
      p_starts_at: "2026-11-30T23:00:00.000Z",
      p_ends_at: "2026-12-01T23:00:00.000Z",
      p_all_day: true,
    });
    expect(call["p_reminder_minutes_before"] ?? null).toBeNull();
  });

  test("CA-11: «Ogni settimana» il martedì fino a una data: la riga e le tre scelte salvate", async ({
    page,
    baseURL,
    casa,
  }) => {
    const calls = await recordSave(page);
    await openEvent(page, baseURL, casa, "Marco");
    await title(page).fill("Nuoto");
    await chooseSeries(page);
    await expect(row(page, "Si ripete")).toContainText(
      "Ogni martedì, fino all'8 giugno",
    );
    await save(page).click();

    expect(await onlyCall(calls)).toMatchObject({
      p_recurrence: "weekly",
      p_recurrence_weekdays: [2],
      p_recurrence_until: "2027-06-08",
    });
  });

  test("CA-12: il giorno di «Giorno» non si toglie; i giorni ci sono solo per le settimane; nessun campo della scuola", async ({
    page,
    baseURL,
    casa,
  }) => {
    await openEvent(page, baseURL, casa, "Marco");
    const repeat = await openInner(page, "Si ripete", "Si ripete");
    await repeat
      .getByRole("radio", { name: "Ogni settimana", exact: true })
      .click();
    const tuesday = repeat.getByRole("button", { name: /^Mar,/ });
    await expect(tuesday).toHaveAttribute("aria-pressed", "true");
    await tuesday.click();
    await expect(tuesday).toHaveAttribute("aria-pressed", "true");
    await expect(repeat.getByText("In quali giorni")).toHaveCount(1);
    for (const kind of [
      "Ogni giorno",
      "Ogni mese",
      "Ogni anno",
      "Mai",
      "Ogni due settimane",
      "Ogni settimana",
    ]) {
      await repeat.getByRole("radio", { name: kind, exact: true }).click();
      const withDays = kind.endsWith("settimana") || kind.endsWith("settimane");
      await expect(repeat.getByText("In quali giorni"), kind).toHaveCount(
        withDays ? 1 : 0,
      );
      await expect(repeat.getByText("Fine della scuola"), kind).toHaveCount(0);
      await expect(
        repeat.getByText("Salta i giorni senza scuola"),
        kind,
      ).toHaveCount(0);
    }
  });

  test("CA-13: «Annulla» e X nel foglio «Si ripete» lasciano il valore di prima", async ({
    page,
    baseURL,
    casa,
  }) => {
    await openEvent(page, baseURL, casa, "Marco");
    for (const way of ["Annulla", "Chiudi"]) {
      const repeat = await openInner(page, "Si ripete", "Si ripete");
      await repeat
        .getByRole("radio", { name: "Ogni giorno", exact: true })
        .click();
      await repeat.getByRole("button", { name: way, exact: true }).click();
      await expect(repeat).toHaveCount(0);
      await expect(row(page, "Si ripete"), way).toContainText("Mai");
      await expect(row(page, "Si ripete"), way).not.toContainText(
        "Ogni giorno",
      );
    }
  });

  test("CA-14: «Una data» prima di «Giorno»: errore e il foglio resta aperto", async ({
    page,
    baseURL,
    casa,
  }) => {
    await openEvent(page, baseURL, casa, "Marco");
    await pickDay(day(page), "2026-12-01");
    const repeat = await openInner(page, "Si ripete", "Si ripete");
    await repeat
      .getByRole("radio", { name: "Ogni settimana", exact: true })
      .click();
    await repeat.getByRole("radio", { name: "Una data", exact: true }).click();
    await pickDay(dateField(repeat, "Data di fine"), "2026-11-20");
    await repeat.getByRole("button", { name: "Fatto" }).click();
    await expect(
      repeat.getByText("Scegli un giorno dal 1 dicembre in poi."),
    ).toBeVisible();
    await expect(repeat).toBeVisible();
  });

  test("CA-15: con un figlio compaiono «Lo porta» e «Lo riprende»; senza spariscono e non si salvano", async ({
    page,
    baseURL,
    casa,
  }) => {
    const calls = await recordSave(page);
    await openEvent(page, baseURL, casa, "Marco");
    const dialog = eventDialogOf(page);
    await title(page).fill("Dentista");
    await expect(
      dialog.getByRole("button", { name: "Cambia Lo porta" }),
    ).toHaveCount(0);
    await person(page, "Tommaso").click();
    await expect(
      dialog.getByRole("button", { name: "Cambia Lo porta" }),
    ).toBeVisible();
    await expect(
      dialog.getByRole("button", { name: "Cambia Lo riprende" }),
    ).toBeVisible();
    await expect(dialog.getByText("Nessuno", { exact: true })).toHaveCount(2);
    await person(page, "Tommaso").click();
    await expect(
      dialog.getByRole("button", { name: "Cambia Lo porta" }),
    ).toHaveCount(0);
    await expect(
      dialog.getByRole("button", { name: "Cambia Lo riprende" }),
    ).toHaveCount(0);
    await save(page).click();

    const call = await onlyCall(calls);
    expect(call["p_escort_member_id"] ?? null).toBeNull();
    expect(call["p_pickup_member_id"] ?? null).toBeNull();
    expect(call["p_escort_undecided"] ?? false).toBe(false);
    expect(call["p_pickup_undecided"] ?? false).toBe(false);
  });

  test("CA-16: Marco porta, Laura riprende: le righe, l'avviso e la chiamata", async ({
    page,
    baseURL,
    casa,
  }) => {
    const calls = await recordSave(page);
    await openEvent(page, baseURL, casa, "Marco");
    const dialog = eventDialogOf(page);
    await title(page).fill("Calcio");
    await person(page, "Tommaso").click();
    const rides = await openInner(
      page,
      "Cambia Lo porta",
      "Chi porta e chi riprende",
    );
    await rides
      .getByRole("radiogroup", { name: "Lo porta" })
      .getByRole("radio", { name: /Marco/ })
      .click();
    await rides
      .getByRole("radiogroup", { name: "Lo riprende" })
      .getByRole("radio", { name: /Laura/ })
      .click();
    await rides.getByRole("button", { name: "Fatto" }).click();
    await expect(rides).toHaveCount(0);

    await expect(
      dialog.getByRole("listitem").filter({ hasText: "Lo porta" }),
    ).toContainText("Marco");
    await expect(
      dialog.getByRole("listitem").filter({ hasText: "Lo riprende" }),
    ).toContainText("Laura");
    await expect(row(page, "Avviso")).toContainText(
      "Un'ora prima, e la sera prima a chi porta",
    );
    await save(page).click();

    expect(await onlyCall(calls)).toMatchObject({
      p_escort_member_id: casa.members["Marco"],
      p_pickup_member_id: casa.members["Laura"],
      p_remind_rides: true,
    });
  });

  test("CA-17: «Da decidere» per il ritorno; le pastiglie sono solo gli adulti e «Da decidere»", async ({
    page,
    baseURL,
    casa,
  }) => {
    const calls = await recordSave(page);
    await openEvent(page, baseURL, casa, "Marco");
    await title(page).fill("Calcio");
    await person(page, "Tommaso").click();
    const rides = await openInner(
      page,
      "Cambia Lo riprende",
      "Chi porta e chi riprende",
    );
    const pickup = rides.getByRole("radiogroup", { name: "Lo riprende" });
    await expect(pickup.getByRole("radio")).toHaveText([
      /Marco/,
      /Laura/,
      "Da decidere",
    ]);
    await expect(
      rides.getByRole("radiogroup", { name: "Lo porta" }).getByRole("radio"),
    ).toHaveText([/Marco/, /Laura/, "Da decidere"]);
    await pickup.getByRole("radio", { name: "Da decidere" }).click();
    await rides.getByRole("button", { name: "Fatto" }).click();
    await expect(rides).toHaveCount(0);
    await save(page).click();

    const call = await onlyCall(calls);
    expect(call).toMatchObject({ p_pickup_undecided: true });
    expect(call["p_pickup_member_id"] ?? null).toBeNull();
  });

  test("CA-18: «Vale «di solito»» c'è solo se l'impegno si ripete", async ({
    page,
    baseURL,
    casa,
  }) => {
    await openEvent(page, baseURL, casa, "Marco");
    await person(page, "Tommaso").click();
    const usual = /^Vale «di solito»\. Una volta sola/;
    let rides = await openInner(
      page,
      "Cambia Lo porta",
      "Chi porta e chi riprende",
    );
    await expect(rides.getByText(usual)).toHaveCount(0);
    await rides.getByRole("button", { name: "Fatto" }).click();
    await expect(rides).toHaveCount(0);

    const repeat = await openInner(page, "Si ripete", "Si ripete");
    await repeat
      .getByRole("radio", { name: "Ogni settimana", exact: true })
      .click();
    await repeat.getByRole("button", { name: "Fatto" }).click();
    await expect(repeat).toHaveCount(0);

    rides = await openInner(
      page,
      "Cambia Lo porta",
      "Chi porta e chi riprende",
    );
    await expect(rides.getByText(usual)).toHaveCount(1);
  });

  test("#755: «Titolo» è un segnaposto, i sottofogli usano i gruppi condivisi e i giorni sono tondi da 44 px", async ({
    page,
    baseURL,
    casa,
  }) => {
    await openEvent(page, baseURL, casa, "Marco");
    const dialog = eventDialogOf(page);
    await expect(dialog.locator(".campo--segnaposto")).toHaveCount(1);
    const repeat = await openInner(page, "Si ripete", "Si ripete");
    await repeat
      .getByRole("radio", { name: "Ogni settimana", exact: true })
      .click();
    await expect(repeat.locator(".sottofoglio")).toHaveCount(1);
    await expect(repeat.locator(".sottofoglio__gruppo")).toHaveCount(3);
    const chip = repeat.locator(".scelta-giorni .chip").first();
    const box = await chip.boundingBox();
    expect(box?.width).toBe(44);
    expect(box?.height).toBe(44);
    await repeat.getByRole("button", { name: "Fatto" }).click();
    await expect(repeat).toHaveCount(0);
  });

  for (const choice of [
    { label: "Nessun avviso", minutes: null },
    { label: "Il giorno prima", minutes: 1440 },
  ]) {
    test(`CA-19: avviso «${choice.label}»: la riga lo dice e si salva ${choice.minutes}`, async ({
      page,
      baseURL,
      casa,
    }) => {
      const calls = await recordSave(page);
      await openEvent(page, baseURL, casa, "Marco");
      await title(page).fill("Dentista");
      const reminder = await openInner(page, "Avviso", "Avviso");
      await reminder
        .getByRole("radio", { name: choice.label, exact: true })
        .click();
      await reminder.getByRole("button", { name: "Fatto" }).click();
      await expect(reminder).toHaveCount(0);
      await expect(row(page, "Avviso")).toContainText(choice.label);
      await save(page).click();

      const call = await onlyCall(calls);
      expect(call["p_reminder_minutes_before"] ?? null).toBe(choice.minutes);
    });
  }

  test("CA-20: «Solo io» in «Chi lo vede»: la riga lo dice e si salva busy", async ({
    page,
    baseURL,
    casa,
  }) => {
    const calls = await recordSave(page);
    await openEvent(page, baseURL, casa, "Marco", { lens: "nest" });
    await title(page).fill("Dentista");
    await expect(row(page, "Chi lo vede")).toContainText("Tutti in casa");
    const who = await openInner(page, "Chi lo vede", "Chi lo vede");
    await who.getByRole("radio", { name: /^Solo io/ }).click();
    await who.getByRole("button", { name: "Fatto" }).click();
    await expect(who).toHaveCount(0);
    await expect(row(page, "Chi lo vede")).toContainText("Solo io");
    await save(page).click();

    expect(await onlyCall(calls)).toMatchObject({ p_visibility: "busy" });
  });

  test("CA-21: «Solo alcune persone»: senza nessuno «Fatto» chiede una persona; con Laura la riga dice «Solo tu e Laura»", async ({
    page,
    baseURL,
    casa,
  }) => {
    const calls = await recordSave(page);
    await openEvent(page, baseURL, casa, "Marco", { lens: "nest" });
    await title(page).fill("Dentista");
    const who = await openInner(page, "Chi lo vede", "Chi lo vede");
    await who.getByRole("radio", { name: /^Solo alcune persone/ }).click();
    await who.getByRole("button", { name: "Fatto" }).click();
    await expect(who.getByText("Scegli almeno una persona.")).toBeVisible();
    await expect(who).toBeVisible();

    await who
      .getByRole("group", { name: "Chi lo vede" })
      .getByRole("button", { name: /Laura/ })
      .click();
    await who.getByRole("button", { name: "Fatto" }).click();
    await expect(who).toHaveCount(0);
    await expect(row(page, "Chi lo vede")).toContainText("Solo tu e Laura");
    await save(page).click();

    expect(await onlyCall(calls)).toMatchObject({
      p_visibility: "selected",
      p_viewer_ids: [casa.members["Laura"]],
    });
  });

  test("CA-22: con la lente «Nest» «Chi lo vede» è «Tutti in casa», anche con la preferenza «Solo io»", async ({
    page,
    baseURL,
    casa,
  }) => {
    await setPreferences(casa.users["Marco"]!, {
      default_event_visibility: "busy",
    });
    await openEvent(page, baseURL, casa, "Marco", { lens: "nest" });
    await expect(row(page, "Chi lo vede")).toContainText("Tutti in casa");
  });

  for (const preference of ["busy", "private"] as const) {
    test(`CA-22: con la lente «Io» e la preferenza ${preference} «Chi lo vede» è «Solo io»`, async ({
      page,
      baseURL,
      casa,
    }) => {
      await setPreferences(casa.users["Marco"]!, {
        default_event_visibility: preference,
      });
      await openEvent(page, baseURL, casa, "Marco", { lens: "io" });
      await expect(row(page, "Chi lo vede")).toContainText("Solo io");
    });
  }

  test("CA-22: se la preferenza non si legge «Chi lo vede» è «Solo io»", async ({
    page,
    baseURL,
    casa,
  }) => {
    // The frame reads the profile on the server: the row is removed, which
    // the page reads as «not readable».
    const marco = casa.users["Marco"]!;
    await setPreferences(marco, { default_event_visibility: "household" });
    const { error } = await marco.admin
      .from("profiles")
      .delete()
      .eq("id", marco.id);
    if (error) throw new Error("Profilo di prova non rimosso");
    await openEvent(page, baseURL, casa, "Marco", { lens: "io" });
    await expect(row(page, "Chi lo vede")).toContainText("Solo io");
  });

  test("CA-23: «Dove» e «Note» di 500 caratteri si salvano; la nota non accetta il 501°", async ({
    page,
    baseURL,
    casa,
  }) => {
    const calls = await recordSave(page);
    await openEvent(page, baseURL, casa, "Marco");
    await title(page).fill("Ginnastica");
    const place = await openInner(page, "Dove", "Dove");
    await place
      .getByRole("textbox", { name: "Luogo" })
      .fill("Palestra comunale");
    await place.getByRole("button", { name: "Fatto" }).click();
    await expect(place).toHaveCount(0);

    const notes = await openInner(page, "Note", "Note");
    const box = notes.getByRole("textbox", { name: "Note" });
    await box.fill("n".repeat(500));
    await box.press("x");
    expect(await box.inputValue()).toHaveLength(500);
    await notes.getByRole("button", { name: "Fatto" }).click();
    await expect(notes).toHaveCount(0);
    await save(page).click();

    const call = await onlyCall(calls);
    expect(call).toMatchObject({
      p_location: "Palestra comunale",
      p_notes: "n".repeat(500),
    });
  });

  test("CA-46: i pallini sono pulsanti con il nome intero e «aria-pressed»; «Tutto il giorno» è un interruttore", async ({
    page,
    baseURL,
    casa,
  }) => {
    await openEvent(page, baseURL, casa, "Marco");
    for (const name of ["Marco", "Laura", "Sofia", "Tommaso", "Biscotto"]) {
      const dot = person(page, name);
      await expect(dot).toBeVisible();
      await expect(dot).toHaveAttribute("aria-pressed", /^(true|false)$/);
    }
    await person(page, "Laura").click();
    await expect(person(page, "Laura")).toHaveAttribute("aria-pressed", "true");
    const allDay = eventDialogOf(page).getByRole("switch", {
      name: "Tutto il giorno",
    });
    await expect(allDay).toHaveAttribute("aria-checked", "false");
    await allDay.click();
    await expect(allDay).toHaveAttribute("aria-checked", "true");
  });

  test("CA-44: in un Nest con una sola persona «Per chi» ha solo lei e «Chi lo vede» non offre «Solo alcune persone»", async ({
    page,
    baseURL,
  }) => {
    test.skip(!throwawayConfigured(), throwawaySkipReason);
    const { nest, cleanup } = await buildNest("Casa Solo", [
      { name: "Marco", kind: "adult", color: "pomodoro", account: true },
    ]);
    try {
      await openEvent(page, baseURL, nest, "Marco");
      const dialog = eventDialogOf(page);
      const group = dialog.getByRole("group", { name: "Per chi" });
      await expect(group.getByRole("button")).toHaveCount(1);
      await expect(person(page, "Marco")).toHaveAttribute(
        "aria-pressed",
        "true",
      );
      const who = await openInner(page, "Chi lo vede", "Chi lo vede");
      await expect(who.getByRole("radio")).toHaveCount(2);
      await expect(
        who.getByRole("radio", { name: /^Solo alcune persone/ }),
      ).toHaveCount(0);
    } finally {
      await cleanup();
    }
  });

  test("CA-45: Esc chiude il foglio in cima e il fuoco torna alla riga che l'aveva aperto, poi a «Nuovo impegno»", async ({
    page,
    baseURL,
    casa,
  }) => {
    await openEvent(page, baseURL, casa, "Marco");
    const place = await openInner(page, "Dove", "Dove");
    await page.keyboard.press("Escape");
    await expect(place).toHaveCount(0);
    await expect(eventDialogOf(page)).toBeVisible();
    await expect(row(page, "Dove")).toBeFocused();

    await page.keyboard.press("Escape");
    await expect(eventDialogOf(page)).toHaveCount(0);
    // On a computer Oggi has two (the bar, then the «+» of La giornata): the
    // sheet was opened from the first one (`openEvent`).
    await expect(
      page.getByRole("link", { name: "Nuovo impegno", exact: true }).first(),
    ).toBeFocused();
  });
});

test.describe("A2 · frase e «Controlla e aggiungi»", () => {
  test("CA-24: «Scrivilo con una frase» mostra i testi del passo frase e nessun foglio di consenso", async ({
    page,
    baseURL,
    casa,
  }) => {
    await openEvent(page, baseURL, casa, "Marco");
    const dialog = eventDialogOf(page);
    await dialog
      .getByRole("button", { name: "Scrivilo con una frase" })
      .click();
    await expect(
      dialog.getByRole("textbox", { name: "Scrivi o detta una frase" }),
    ).toBeVisible();
    await expect(
      dialog.getByText(
        "Capiamo che cosa, quando e per chi. Controlli tu prima di aggiungere.",
      ),
    ).toBeVisible();
    await expect(
      dialog.getByRole("button", { name: "Compila i campi a mano" }),
    ).toBeVisible();
    await expect(dialog.getByRole("button", { name: "Annulla" })).toBeVisible();
    await expect(dialog.getByRole("button", { name: "Avanti" })).toBeVisible();
    // Only «Nuovo impegno» is open: no sheet of consent over it
    await expect(page.getByRole("dialog")).toHaveCount(1);
  });

  test("CA-25: «pizza con i nonni sabato sera»: «Controlla e aggiungi» con ora e persone «Da verificare»", async ({
    page,
    baseURL,
    casa,
  }) => {
    await openEvent(page, baseURL, casa, "Marco");
    await openPhrase(page, "pizza con i nonni sabato sera");
    await eventDialogOf(page).getByRole("button", { name: "Avanti" }).click();
    const check = checkOf(page);
    await expect(check.getByTestId("aggiungi-controlla")).toBeVisible();
    await expect(check.getByText("Pizza con i nonni")).toBeVisible();
    await expect(check.getByText("Sabato 24 ottobre")).toBeVisible();
    // Only the time and the people are to check, not the day
    await expect(check.getByText("Da verificare", { exact: true })).toHaveCount(
      2,
    );
    await expect(
      check
        .locator(".riga-dedotta")
        .filter({ hasText: /^Giorno/ })
        .getByText("Da verificare"),
    ).toHaveCount(0);
    await expect(
      check.getByText("«Sera» non è un'ora: ho messo le 20:00."),
    ).toBeVisible();
    const hours = check.getByRole("radiogroup", { name: "Ora" });
    await expect(hours.getByRole("radio")).toHaveText([
      "19:30",
      "20:00",
      "20:30",
    ]);
    await expect(hours.getByRole("radio", { name: "20:00" })).toHaveAttribute(
      "aria-checked",
      "true",
    );
    await expect(check.getByText("Altra ora")).toBeVisible();
    await expect(
      check.getByText("Non l'hai detto: l'ho messo per tutti e quattro."),
    ).toBeVisible();
    for (const name of ["Marco", "Laura", "Sofia", "Tommaso"]) {
      await expect(
        check.getByRole("button", { name, exact: true }),
      ).toHaveAttribute("aria-pressed", "true");
    }
    await expect(
      check.getByRole("button", { name: "Biscotto", exact: true }),
    ).toHaveAttribute("aria-pressed", "false");
  });

  test("CA-26: «Aggiungi così» salva 20:00–21:00 di sabato per i quattro con {time, members} da verificare", async ({
    page,
    baseURL,
    casa,
  }) => {
    const calls = await recordSave(page);
    await openEvent(page, baseURL, casa, "Marco");
    await openPhrase(page, "pizza con i nonni sabato sera");
    await eventDialogOf(page).getByRole("button", { name: "Avanti" }).click();
    await checkOf(page).getByRole("button", { name: "Aggiungi così" }).click();

    const call = await onlyCall(calls);
    expect(call).toMatchObject({
      p_title: "Pizza con i nonni",
      p_starts_at: "2026-10-24T18:00:00.000Z",
      p_ends_at: "2026-10-24T19:00:00.000Z",
    });
    expect([...(call["p_member_ids"] as string[])].sort()).toEqual(
      ["Marco", "Laura", "Sofia", "Tommaso"]
        .map((name) => casa.members[name]!)
        .sort(),
    );
    expect([...(call["p_unverified_fields"] as string[])].sort()).toEqual([
      "members",
      "time",
    ]);
  });

  test("CA-27: toccare 20:30 toglie l'etichetta dell'ora e salva 20:30–21:30 con {members}", async ({
    page,
    baseURL,
    casa,
  }) => {
    const calls = await recordSave(page);
    await openEvent(page, baseURL, casa, "Marco");
    await openPhrase(page, "pizza con i nonni sabato sera");
    await eventDialogOf(page).getByRole("button", { name: "Avanti" }).click();
    const check = checkOf(page);
    await check.getByRole("radio", { name: "20:30" }).click();
    await expect(check.getByText("Da verificare", { exact: true })).toHaveCount(
      1,
    );
    await expect(check.getByText(/non è un'ora/)).toHaveCount(0);
    await check.getByRole("button", { name: "Aggiungi così" }).click();

    const call = await onlyCall(calls);
    expect(call).toMatchObject({
      p_starts_at: "2026-10-24T18:30:00.000Z",
      p_ends_at: "2026-10-24T19:30:00.000Z",
      p_unverified_fields: ["members"],
    });
  });

  test("CA-31: «Indietro» ritrova la frase; «Compila i campi a mano» riporta ai campi con i valori di prima", async ({
    page,
    baseURL,
    casa,
  }) => {
    await openEvent(page, baseURL, casa, "Marco");
    const dialog = eventDialogOf(page);
    await typeTime(from(page), "17:30");
    await openPhrase(page, "pizza con i nonni sabato sera");
    await dialog.getByRole("button", { name: "Avanti" }).click();
    await expect(checkOf(page)).toBeVisible();

    await checkOf(page).getByRole("button", { name: "Indietro" }).click();
    await expect(phraseOf(page)).toHaveValue("pizza con i nonni sabato sera");

    await dialog
      .getByRole("button", { name: "Compila i campi a mano" })
      .click();
    await expect(title(page)).toBeVisible();
    await expect(from(page)).toHaveValue("17:30");
    await expect(to(page)).toHaveValue("18:30");
    await expectDay(day(page), "2026-10-20");
    await expect(person(page, "Marco")).toHaveAttribute("aria-pressed", "true");
  });

  test("CA-33: il testo lasciato dalla Ricerca apre il passo frase con quel testo", async ({
    page,
    baseURL,
    casa,
  }) => {
    await openSearch(page, baseURL, casa, { clock: false });
    await typeSearch(page, "cena da Anna venerdì");
    await empty(page).getByRole("link", { name: "aggiungilo" }).click();
    await expect(eventDialogOf(page)).toBeVisible();
    await expect(phraseOf(page)).toHaveValue("cena da Anna venerdì");
    expect(page.url()).not.toContain("cena");
  });
});

test.describe("A2 · esito, errori e senza rete", () => {
  test("CA-38: dopo il salvataggio si apre il giorno dell'impegno con «Aggiunto a martedì 1 dicembre.»", async ({
    page,
    baseURL,
    casa,
  }) => {
    await openEvent(page, baseURL, casa, "Marco");
    await title(page).fill("Dentista");
    await pickDay(day(page), "2026-12-01");
    await save(page).click();
    await expect(page).toHaveURL(/\/calendario\/giorno\?giorno=2026-12-01$/);
    await expect(toastOf(page)).toContainText("Aggiunto a martedì 1 dicembre.");
    await expect(
      toastOf(page).getByRole("button", { name: "Annulla" }),
    ).toBeVisible();
  });

  test("CA-38: una serie dice «Aggiunto a tutti i martedì, fino all'8 giugno.»", async ({
    page,
    baseURL,
    casa,
  }) => {
    await openEvent(page, baseURL, casa, "Marco");
    await title(page).fill("Nuoto");
    await chooseSeries(page);
    await save(page).click();
    await expect(page).toHaveURL(/\/calendario\/giorno\?giorno=2026-12-01$/);
    await expect(toastOf(page)).toContainText(
      "Aggiunto a tutti i martedì, fino all'8 giugno.",
    );
    await expect(
      toastOf(page).getByRole("button", { name: "Annulla" }),
    ).toBeVisible();
  });

  test("CA-40: con il salvataggio trattenuto «Salva» è occupato e un altro tocco non manda una seconda create_event", async ({
    page,
    baseURL,
    casa,
  }) => {
    let release: () => void = () => {};
    const gate = new Promise<void>((resolve) => {
      release = resolve;
    });
    const calls = await recordSave(page, { gate });
    try {
      await openEvent(page, baseURL, casa, "Marco");
      await title(page).fill("Dentista");
      await save(page).click();
      await expect(save(page)).toHaveAttribute("aria-busy", "true");
      await expect.poll(() => calls.creates.length).toBe(1);
      // Tapping again, by click and by Enter in the title
      await save(page).dispatchEvent("click");
      await save(page).dispatchEvent("click");
      await title(page).press("Enter");
      await expect(save(page)).toHaveAttribute("aria-busy", "true");
      expect(calls.creates).toHaveLength(1);
      release();
      await expect(eventDialogOf(page)).toHaveCount(0);
      expect(calls.creates).toHaveLength(1);
      expect(await eventsOf(casa)).toHaveLength(1);
    } finally {
      release();
      await page.unrouteAll({ behavior: "ignoreErrors" });
    }
  });

  test("CA-41: se create_event risponde 500 il foglio resta aperto con i valori e dice che non è salvato", async ({
    page,
    baseURL,
    casa,
  }) => {
    const calls = await recordSave(page, { failCreate: true });
    try {
      await openEvent(page, baseURL, casa, "Marco");
      await title(page).fill("Dentista");
      await typeTime(from(page), "17:30");
      await save(page).click();
      await expect(eventDialogOf(page).getByText(SAVE_FAILED)).toBeVisible();
      await expect(title(page)).toHaveValue("Dentista");
      await expect(from(page)).toHaveValue("17:30");
      expect(calls.creates).toHaveLength(1);
      expect(await eventsOf(casa)).toHaveLength(0);
    } finally {
      await page.unrouteAll({ behavior: "ignoreErrors" });
    }
  });

  test("CA-42 (decisione del 9/12): senza rete il foglio resta aperto con «Sei senza rete: non è salvato.», nessuna richiesta; tornata la rete «Riprova» manda una sola create_event", async ({
    page,
    baseURL,
    casa,
  }) => {
    const calls = await recordSave(page);
    await openEvent(page, baseURL, casa, "Marco");
    await title(page).fill("Dentista");
    await page.context().setOffline(true);
    await save(page).click();
    const dialog = eventDialogOf(page);
    await expect(
      dialog.getByText("Sei senza rete: non è salvato."),
    ).toBeVisible();
    await expect(title(page)).toHaveValue("Dentista");
    expect(calls.creates).toHaveLength(0);
    expect(calls.conflictChecks()).toBe(0);

    await page.context().setOffline(false);
    await dialog.getByRole("button", { name: "Riprova" }).click();
    await expect(dialog).toHaveCount(0);
    expect(await onlyCall(calls)).toMatchObject({ p_title: "Dentista" });
    expect(await eventsOf(casa)).toHaveLength(1);
  });
});

test.describe("A2 · testi nel catalogo", () => {
  test("CA-i18n: «aggiungi» non è più tra le aree ancora da migrare", () => {
    expect(LEGACY_AREAS.filter((area) => area.includes("aggiungi"))).toEqual(
      [],
    );
    // The check of the texts of the area is `i18n-static.spec.ts`
  });
});
