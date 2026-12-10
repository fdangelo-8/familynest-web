import { expect, test } from "../fixtures/casa";
import {
  eventDialogOf,
  eventsOf,
  openEvent,
  seedEvent,
  toastOf,
} from "../fixtures/aggiungi";

// A2 · Aggiungi (#535): the sheet «Nuovo impegno» with its fields, the phrase,
// «Controlla e aggiungi» with «Da verificare», and the sheet of the overlaps.
// The browser clock is fixed at Tuesday 20 October 2026, 15:52 in Rome ([OR]).
// Every test builds its own throwaway Nests; what is saved is read from the
// database with the administrative key.

test.use({ locale: "it-IT", timezoneId: "Europe/Rome" });

const title = (page: Parameters<typeof eventDialogOf>[0]) =>
  eventDialogOf(page).getByRole("textbox", { name: "Titolo" });
const save = (page: Parameters<typeof eventDialogOf>[0]) =>
  eventDialogOf(page).getByRole("button", { name: "Salva", exact: true });

test.describe("Aggiungi · Nuovo impegno · campi", () => {
  test("CA-1: si apre con il fuoco su «Titolo», solo «Marco» scelto e senza selettore «Tipo»", async ({
    page,
    baseURL,
    casa,
  }) => {
    await openEvent(page, baseURL, casa, "Marco");
    const dialog = eventDialogOf(page);
    await expect(title(page)).toBeFocused();
    await expect(dialog.getByLabel("Dalle", { exact: true })).toHaveValue(
      "16:00",
    );
    await expect(dialog.getByLabel("Alle", { exact: true })).toHaveValue(
      "17:00",
    );
    await expect(
      dialog.getByRole("button", { name: "Marco", exact: true }),
    ).toHaveAttribute("aria-pressed", "true");
    await expect(dialog.locator('[aria-pressed="true"]').first()).toBeVisible();
    await expect(dialog.getByRole("group", { name: "Tipo" })).toHaveCount(0);
    await expect(dialog.getByText("Anche su")).toHaveCount(0);
    await expect(dialog.getByText("Cosa portare")).toHaveCount(0);
  });

  test("CA-2: «Dentista» salvato con i valori iniziali crea l'impegno di oggi alle 16:00 per Marco", async ({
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
    expect(rows[0]).toMatchObject({ title: "Dentista", recurrence: "none" });
    expect(new Date(rows[0]!.starts_at).toISOString()).toBe(
      "2026-10-20T14:00:00.000Z",
    );
    expect(new Date(rows[0]!.ends_at).toISOString()).toBe(
      "2026-10-20T15:00:00.000Z",
    );
    expect(rows[0]!.memberIds).toEqual([casa.members["Marco"]]);
  });

  test("CA-3: senza titolo «Salva» porta all'errore, il fuoco va su «Titolo» e non si salva niente", async ({
    page,
    baseURL,
    casa,
  }) => {
    await openEvent(page, baseURL, casa, "Marco");
    await save(page).click();
    await expect(title(page)).toHaveAttribute("aria-invalid", "true");
    await expect(title(page)).toHaveAccessibleDescription(
      "Scrivi che cosa: basta una parola.",
    );
    await expect(title(page)).toBeFocused();
    expect(await eventsOf(casa)).toHaveLength(0);

    await title(page).fill("Dentista");
    await expect(title(page)).not.toHaveAttribute("aria-invalid", "true");
  });

  test("CA-4: «Annulla» nell'avviso toglie l'impegno appena creato", async ({
    page,
    baseURL,
    casa,
  }) => {
    await openEvent(page, baseURL, casa, "Marco");
    await title(page).fill("Dentista");
    await save(page).click();
    await expect(toastOf(page)).toBeVisible();
    expect(await eventsOf(casa)).toHaveLength(1);
    await toastOf(page).getByRole("button", { name: "Annulla" }).click();
    await expect.poll(async () => (await eventsOf(casa)).length).toBe(0);
  });

  test("CA-5: Dove e Si ripete dai fogli interni si salvano con l'impegno", async ({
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
    await repeat.getByRole("button", { name: "Ogni settimana" }).click();
    await repeat.getByRole("button", { name: "Fatto" }).click();
    await expect(repeat).toHaveCount(0);

    await save(page).click();
    await expect(eventDialogOf(page)).toHaveCount(0);
    const rows = await eventsOf(casa);
    expect(rows).toHaveLength(1);
    expect(rows[0]).toMatchObject({
      location: "Piscina",
      recurrence: "weekly",
    });
  });
});

test.describe("Aggiungi · Nuovo impegno · frase e «Da verificare»", () => {
  test("CA-6: «Nuoto Sofia giovedì alle 17» porta a «Controlla e aggiungi» e si salva giovedì 22 alle 17:00 con Sofia", async ({
    page,
    baseURL,
    casa,
  }) => {
    await openEvent(page, baseURL, casa, "Marco");
    const dialog = eventDialogOf(page);
    await dialog
      .getByRole("button", { name: "Scrivilo con una frase" })
      .click();
    await dialog
      .getByRole("textbox", { name: "Scrivi o detta una frase" })
      .fill("Nuoto Sofia giovedì alle 17");
    await dialog.getByRole("button", { name: "Avanti" }).click();
    // The title of the sheet is «Controlla e aggiungi» at this step
    const check = page.getByRole("dialog", { name: "Controlla e aggiungi" });
    await expect(check.getByTestId("aggiungi-controlla")).toBeVisible();
    await check.getByRole("button", { name: "Aggiungi così" }).click();
    await expect(check).toHaveCount(0);

    const rows = await eventsOf(casa);
    expect(rows).toHaveLength(1);
    expect(rows[0]!.title).toBe("Nuoto Sofia");
    expect(new Date(rows[0]!.starts_at).toISOString()).toBe(
      "2026-10-22T15:00:00.000Z",
    );
    expect(rows[0]!.memberIds).toContain(casa.members["Sofia"]);
  });

  test("CA-7: una frase senza giorno né ora mostra «Da verificare» sui valori dedotti", async ({
    page,
    baseURL,
    casa,
  }) => {
    await openEvent(page, baseURL, casa, "Marco");
    const dialog = eventDialogOf(page);
    await dialog
      .getByRole("button", { name: "Scrivilo con una frase" })
      .click();
    await dialog
      .getByRole("textbox", { name: "Scrivi o detta una frase" })
      .fill("dentista");
    await dialog.getByRole("button", { name: "Avanti" }).click();
    const check = page.getByRole("dialog", { name: "Controlla e aggiungi" });
    await expect(check.getByTestId("aggiungi-controlla")).toBeVisible();
    await expect(check.getByText("Da verificare").first()).toBeVisible();
    await expect(
      check.getByText("Non l'hai detto: l'ho messo oggi."),
    ).toBeVisible();
  });

  test("CA-8: una frase senza titolo dà l'errore sotto il campo e non va avanti", async ({
    page,
    baseURL,
    casa,
  }) => {
    await openEvent(page, baseURL, casa, "Marco");
    const dialog = eventDialogOf(page);
    await dialog
      .getByRole("button", { name: "Scrivilo con una frase" })
      .click();
    await dialog.getByRole("button", { name: "Avanti" }).click();
    await expect(
      dialog.getByRole("textbox", { name: "Scrivi o detta una frase" }),
    ).toHaveAccessibleDescription(/Scrivi che cosa: basta una parola\./);
    expect(await eventsOf(casa)).toHaveLength(0);
  });
});

test.describe("Aggiungi · Nuovo impegno · sovrapposti", () => {
  test("CA-9: se Marco è già occupato si apre il foglio dei sovrapposti; «Salva lo stesso» salva", async ({
    page,
    baseURL,
    casa,
  }) => {
    await seedEvent(casa, "Marco", {
      title: "Riunione",
      starts: "2026-10-20T14:00:00Z",
      ends: "2026-10-20T15:00:00Z",
      visibility: "household",
      who: ["Marco"],
    });
    await openEvent(page, baseURL, casa, "Marco");
    await title(page).fill("Dentista");
    await save(page).click();

    const overlap = page.getByTestId("aggiungi-sovrapposti");
    await expect(overlap).toBeVisible();
    await expect(overlap.getByText("Riunione")).toBeVisible();
    await expect(
      overlap.getByRole("button", { name: "Cambia l'orario" }),
    ).toBeFocused();
    expect(await eventsOf(casa)).toHaveLength(1);

    await overlap.getByRole("button", { name: "Salva lo stesso" }).click();
    await expect.poll(async () => (await eventsOf(casa)).length).toBe(2);
  });

  test("CA-10: «Cambia l'orario» torna al foglio senza salvare", async ({
    page,
    baseURL,
    casa,
  }) => {
    await seedEvent(casa, "Marco", {
      title: "Riunione",
      starts: "2026-10-20T14:00:00Z",
      ends: "2026-10-20T15:00:00Z",
      visibility: "household",
      who: ["Marco"],
    });
    await openEvent(page, baseURL, casa, "Marco");
    await title(page).fill("Dentista");
    await save(page).click();
    const overlap = page.getByTestId("aggiungi-sovrapposti");
    await overlap.getByRole("button", { name: "Cambia l'orario" }).click();
    await expect(overlap).toHaveCount(0);
    await expect(eventDialogOf(page)).toBeVisible();
    expect(await eventsOf(casa)).toHaveLength(1);
  });

  test("CA-11: un impegno «Occupato» di un altro non ne rivela il titolo", async ({
    page,
    baseURL,
    bianchi,
  }) => {
    await seedEvent(bianchi, "Giulia", {
      title: "Visita riservata",
      starts: "2026-10-20T14:00:00Z",
      ends: "2026-10-20T15:00:00Z",
      visibility: "busy",
      who: ["Giulia"],
    });
    await openEvent(page, baseURL, bianchi, "Paolo");
    const dialog = eventDialogOf(page);
    await title(page).fill("Dentista");
    await dialog.getByRole("button", { name: "Giulia", exact: true }).click();
    await save(page).click();
    const overlap = page.getByTestId("aggiungi-sovrapposti");
    await expect(overlap).toBeVisible();
    await expect(overlap.getByText("Visita riservata")).toHaveCount(0);
  });
});

test.describe("Aggiungi · Nuovo impegno · privacy e isolamento", () => {
  test("CA-43: nel foglio di Paolo (altro Nest) non c'è nessun nome del Nest di Marco", async ({
    page,
    baseURL,
    bianchi,
  }) => {
    await openEvent(page, baseURL, bianchi, "Paolo");
    const dialog = eventDialogOf(page);
    await expect(
      dialog.getByRole("button", { name: "Paolo", exact: true }),
    ).toHaveAttribute("aria-pressed", "true");
    for (const nameOfA of ["Marco", "Laura", "Sofia", "Tommaso", "Biscotto"]) {
      await expect(dialog.getByText(nameOfA, { exact: false })).toHaveCount(0);
    }
  });

  test("CA-32: l'indirizzo del foglio non contiene mai titolo, nomi o date", async ({
    page,
    baseURL,
    casa,
  }) => {
    await openEvent(page, baseURL, casa, "Marco");
    await title(page).fill("Dentista di Sofia");
    expect(decodeURIComponent(page.url())).not.toMatch(/dentista|sofia|2026/i);
  });
});
