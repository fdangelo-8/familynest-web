import type { Locator, Page } from "@playwright/test";
import { expect, test } from "../fixtures/casa";
import { eventDialogOf, openEvent } from "../fixtures/aggiungi";
import {
  blocking,
  contrastFailures,
  missedPoints,
} from "../fixtures/aggiungi-a11y";
import { waitForAnimationsToEnd } from "../fixtures/animations";

// A2 · Aggiungi (#535): accessibility of the sheet «Nuovo impegno» in its
// steps (fields, phrase, «Controlla e aggiungi») and of an inner sheet, at 390
// and 1280 px (projects). Throwaway Nest: nothing here depends on the seed.
// - axe on the dialog (serious and critical);
// - the contrast of every text on the computed colors;
// - the touch areas of 44 px of the main controls;
// - the focus: the name of the dialog, the first field, where it goes next.

test.use({
  locale: "it-IT",
  timezoneId: "Europe/Rome",
  reducedMotion: "reduce",
});

const DIALOG = '[role="dialog"]';

async function settled(page: Page) {
  await page.evaluate(() => document.fonts.ready);
  await waitForAnimationsToEnd(page);
}

test.describe("Aggiungi · Nuovo impegno · accessibilità", () => {
  test("foglio a campi: axe, contrasto, fuoco su «Titolo» e dialogo con il suo nome", async ({
    page,
    baseURL,
    casa,
  }) => {
    await openEvent(page, baseURL, casa, "Marco");
    const dialog = eventDialogOf(page);
    await expect(dialog).toHaveAttribute("aria-modal", "true");
    await expect(dialog.getByRole("textbox", { name: "Titolo" })).toBeFocused();
    await settled(page);
    expect(await blocking(page, DIALOG)).toEqual([]);
    expect(await contrastFailures(page)).toEqual([]);
  });

  test("errore del titolo: collegato al campo con aria-describedby e il fuoco ci torna", async ({
    page,
    baseURL,
    casa,
  }) => {
    await openEvent(page, baseURL, casa, "Marco");
    const dialog = eventDialogOf(page);
    await dialog.getByRole("button", { name: "Salva", exact: true }).click();
    const field = dialog.getByRole("textbox", { name: "Titolo" });
    await expect(field).toHaveAttribute("aria-invalid", "true");
    await expect(field).toHaveAccessibleDescription(
      "Scrivi che cosa: basta una parola.",
    );
    await expect(field).toBeFocused();
    await settled(page);
    expect(await blocking(page, DIALOG)).toEqual([]);
    expect(await contrastFailures(page)).toEqual([]);
  });

  test("aree di tocco di almeno 44 px: chiudi, salva, pallini e righe", async ({
    page,
    baseURL,
    casa,
  }) => {
    await openEvent(page, baseURL, casa, "Marco");
    const dialog = eventDialogOf(page);
    await settled(page);
    const controls: Locator[] = [
      dialog.getByRole("button", { name: "Chiudi" }),
      dialog.getByRole("button", { name: "Salva", exact: true }),
      dialog.getByRole("button", { name: "Marco", exact: true }),
      dialog.getByRole("button", { name: /^Si ripete/ }),
      dialog.getByRole("button", { name: /^Dove/ }),
    ];
    for (const control of controls) {
      await control.scrollIntoViewIfNeeded();
      expect(await missedPoints(control)).toEqual([]);
    }
  });

  test("passo frase: axe, contrasto e fuoco sul campo", async ({
    page,
    baseURL,
    casa,
  }) => {
    await openEvent(page, baseURL, casa, "Marco");
    const dialog = eventDialogOf(page);
    await dialog
      .getByRole("button", { name: "Scrivilo con una frase" })
      .click();
    const field = dialog.getByRole("textbox", {
      name: "Scrivi o detta una frase",
    });
    await expect(field).toBeFocused();
    await settled(page);
    expect(await blocking(page, DIALOG)).toEqual([]);
    expect(await contrastFailures(page)).toEqual([]);
  });

  test("«Controlla e aggiungi»: axe, contrasto e «Da verificare» con la sua frase nella descrizione di giorno, ora e persone", async ({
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
    await expect(check).toBeVisible();
    await settled(page);
    expect(await blocking(page, DIALOG)).toEqual([]);
    expect(await contrastFailures(page)).toEqual([]);

    // «Da verificare» and its sentence describe the control of each row
    await expect(
      check.getByRole("button", { name: "Cambia" }).nth(1),
    ).toHaveAccessibleDescription(
      "Da verificare Non l'hai detto: l'ho messo oggi.",
    );
    await expect(
      check.getByRole("radiogroup", { name: "Ora", exact: true }),
    ).toHaveAccessibleDescription(
      "Da verificare Non l'hai detto: l'ho messo per tutto il giorno.",
    );
    await expect(
      check.getByRole("group", { name: "Per chi", exact: true }).first(),
    ).toHaveAccessibleDescription(/^Da verificare .+/);
  });

  test("«Controlla e aggiungi»: il fuoco va al primo errore, anche senza persone", async ({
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
      .fill("Dentista giovedì alle 17");
    await dialog.getByRole("button", { name: "Avanti" }).click();
    const check = page.getByRole("dialog", { name: "Controlla e aggiungi" });
    // The phrase named nobody: the whole Nest is chosen. Take everybody off.
    const chosen = check
      .getByTestId("aggiungi-controlla-per-chi")
      .locator('[aria-pressed="true"]');
    await expect(chosen.first()).toBeVisible();
    while ((await chosen.count()) > 0) await chosen.first().click();
    await check.getByRole("button", { name: "Aggiungi così" }).click();
    await expect(
      check
        .getByTestId("aggiungi-controlla-per-chi")
        .getByRole("button")
        .first(),
    ).toBeFocused();
  });

  test("foglio interno «Si ripete»: dialogo con il suo nome, axe e contrasto; Esc chiude solo lui e il fuoco torna alla riga", async ({
    page,
    baseURL,
    casa,
  }) => {
    await openEvent(page, baseURL, casa, "Marco");
    const dialog = eventDialogOf(page);
    const row = dialog.getByRole("button", { name: /^Si ripete/ });
    await row.click();
    const inner = page.getByRole("dialog", { name: "Si ripete", exact: true });
    await expect(inner).toBeVisible();
    await settled(page);
    expect(await blocking(page, DIALOG)).toEqual([]);
    expect(await contrastFailures(page)).toEqual([]);
    await page.keyboard.press("Escape");
    await expect(inner).toHaveCount(0);
    await expect(dialog).toBeVisible();
    await expect(row).toBeFocused();
  });
});
