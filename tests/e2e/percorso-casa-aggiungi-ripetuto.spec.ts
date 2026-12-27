import { type Page } from "@playwright/test";
import { column, setClock } from "../fixtures/casa";
import { NOW, eventDialogOf } from "../fixtures/aggiungi";
import {
  sheet,
  tapRowTitle,
  toastWith,
  waitForSheet,
} from "../fixtures/aggiungi-casa";
import { expect, greeting, test } from "../fixtures/oggi";
import { showColumn } from "../fixtures/percorso-casa";

// Percorso di Aggiungi aperto più volte di seguito (#307): chi organizza la
// casa aggiunge più cose una dopo l'altra, senza ricaricare la pagina. Ogni
// apertura del foglio deve mostrare il foglio, anche la seconda e la terza.
// L'orologio del browser è fermo a martedì 20 ottobre 2026, 15:52.

test.use({ locale: "it-IT", timezoneId: "Europe/Rome" });

/**
 * Opens the sheet of Spesa, Da fare and Scadenza over the current page. The
 * entry «Nuovo impegno» opens the sheet of the events (A2, #535); the other
 * sheet comes from its address, so the app router is asked, as a link of the
 * app would do.
 */
async function openAddFromBar(page: Page): Promise<void> {
  await page.evaluate(() =>
    (
      window as unknown as {
        next: { router: { push: (href: string) => void } };
      }
    ).next.router.push("/aggiungi?tipo=da-fare"),
  );
  await waitForSheet(page, "add");
}

const deadlineDialog = (page: Page) =>
  page.getByRole("dialog", { name: "Nuova scadenza", exact: true });

/** Opens «Nuovo impegno» from the entry of Oggi, writes a title and saves. */
async function saveEventFromBar(page: Page): Promise<void> {
  await expect(async () => {
    // On the computer Oggi also has the «+» of La giornata (#534): the bar
    // comes first in the page.
    await page
      .getByRole("link", { name: "Nuovo impegno", exact: true })
      .first()
      .click();
    await expect(eventDialogOf(page)).toBeVisible({ timeout: 2000 });
  }).toPass();
  const dialog = eventDialogOf(page);
  await dialog.getByRole("textbox", { name: "Titolo" }).fill("Nuoto Sofia");
  await dialog.getByRole("button", { name: "Salva", exact: true }).click();
  await expect(dialog).toHaveCount(0);
}

test.describe("Aggiungi più volte di seguito", () => {
  test("percorso: dal vuoto di «Scadenze» di una pagina appena aperta il foglio si apre", async ({
    page,
    baseURL,
    casa,
  }) => {
    await setClock(page, NOW);
    await casa.signIn(page, baseURL, "Marco");
    await page.goto("/casa/scadenze");
    await showColumn(page, "Scadenze");
    await column(page, "Scadenze")
      .getByRole("button", { name: "Nuova scadenza", exact: true })
      .click();
    await expect(deadlineDialog(page)).toBeVisible();
  });

  test("percorso: con l'orologio vero, dalla barra, due cose di seguito: il foglio si apre la seconda volta", async ({
    page,
    baseURL,
    casa,
  }) => {
    // The timers stay the real ones; only the date is fixed on an afternoon:
    // after 22:00 (Rome) Oggi has no «+» of La giornata (it shows «Domani»).
    await page.clock.setFixedTime(NOW);
    await casa.signIn(page, baseURL, "Marco");
    await page.goto("/oggi");
    await expect(
      page.getByRole("heading", { level: 1, name: greeting }),
    ).toBeVisible({ timeout: 20_000 });
    await saveEventFromBar(page);
    // The new event is shown on its day (A2, #535)
    await expect(page).toHaveURL(
      /\/calendario\/giorno\?giorno=\d{4}-\d{2}-\d{2}$/,
    );

    await openAddFromBar(page);
    await sheet(page).field.fill("devo portare le scarpe dal calzolaio");
    await sheet(page).button("Aggiungi ai da fare").click();
    await expect(sheet(page).dialog).toHaveCount(0);
  });

  test("percorso: dalla barra, due cose di seguito: il foglio si apre la seconda volta", async ({
    page,
    baseURL,
    casa,
  }) => {
    await setClock(page, NOW);
    await casa.signIn(page, baseURL, "Marco");
    await page.goto("/oggi");
    await expect(
      page.getByRole("heading", { level: 1, name: greeting }),
    ).toBeVisible({ timeout: 20_000 });
    await saveEventFromBar(page);

    await openAddFromBar(page);
    await sheet(page).field.fill("devo portare le scarpe dal calzolaio");
    await sheet(page).button("Aggiungi ai da fare").click();
    await expect(sheet(page).dialog).toHaveCount(0);
  });

  test("percorso: da Casa, prima «Da fare» e poi «Scadenze»: il foglio si apre la seconda volta", async ({
    page,
    baseURL,
    casa,
  }) => {
    await setClock(page, NOW);
    await casa.signIn(page, baseURL, "Marco");
    await page.goto("/casa/da-fare");
    await showColumn(page, "Da fare");
    // The empty box of Da fare has no link of its own (#541): the sheet is
    // asked as the app router does.
    await openAddFromBar(page);
    await sheet(page).field.fill("Laura deve chiamare la nonna entro venerdì");
    await sheet(page).button("Dai a Laura").click();
    await expect(sheet(page).dialog).toHaveCount(0);
    await expect(
      toastWith(page, "Dato a Laura: Chiamare la nonna."),
    ).toBeVisible();

    await showColumn(page, "Scadenze");
    const add = column(page, "Scadenze").getByRole("button", {
      name: "Nuova scadenza",
      exact: true,
    });
    await add.click();
    await expect(deadlineDialog(page)).toBeVisible();
    // Closing gives the focus back to what opened the sheet, and it opens again.
    await page.keyboard.press("Escape");
    await expect(deadlineDialog(page)).toHaveCount(0);
    await expect(add).toBeFocused();
    await add.click();
    await expect(deadlineDialog(page)).toBeVisible();
  });

  test("percorso: dopo aver modificato una cosa da fare, il titolo di un'altra riga apre «Modifica» senza ricaricare", async ({
    page,
    baseURL,
    casa,
  }) => {
    await casa.todo("Marco", { title: "Prenotare la palestra" });
    await casa.todo("Marco", { title: "Ritirare il pacco" });
    await setClock(page, NOW);
    await casa.signIn(page, baseURL, "Marco");
    await page.goto("/casa/da-fare");
    await showColumn(page, "Da fare");
    await tapRowTitle(page, "Prenotare la palestra");
    await sheet(page, "edit").person("Laura").click();
    await sheet(page, "edit").button("Salva").click();
    await expect(sheet(page, "edit").dialog).toHaveCount(0);
    await expect(toastWith(page, "Modifiche salvate.")).toBeVisible();

    await tapRowTitle(page, "Ritirare il pacco");
    await expect(sheet(page, "edit").field).toHaveValue("Ritirare il pacco");
  });

  test("CA-3 (#319): dopo tre aperture e chiusure del foglio su Spesa, ogni riga è una sola volta nel DOM, anche tra gli elementi nascosti", async ({
    page,
    baseURL,
    casa,
  }) => {
    const items = ["Latte", "Pane", "Uova"];
    await casa.shopping("Marco", items);
    await setClock(page, NOW);
    await casa.signIn(page, baseURL, "Marco");
    await page.goto("/casa/spesa");
    await showColumn(page, "Spesa");
    // No visibility filter: the hidden copy is exactly what is being looked for.
    const rows = page.getByTestId("spesa-riga");
    await expect(rows).toHaveCount(items.length, { timeout: 20_000 });

    for (let round = 0; round < 3; round += 1) {
      await openAddFromBar(page);
      await page.keyboard.press("Escape");
      await expect(sheet(page).dialog).toHaveCount(0);
    }

    await expect(rows).toHaveCount(items.length);
    for (const item of items) {
      await expect(
        page.getByTestId("spesa-riga").filter({ hasText: item }),
      ).toHaveCount(1);
    }
    await expect(page.getByTestId("spesa-da-prendere")).toHaveCount(1);
  });

  test("percorso (#319): da /aggiungi aperto da indirizzo, salvo e riapro Aggiungi dalla barra: il foglio si apre ed è uno solo nel DOM", async ({
    page,
    baseURL,
    casa,
  }) => {
    await setClock(page, NOW);
    await casa.signIn(page, baseURL, "Marco");
    await page.goto("/aggiungi?tipo=spesa");
    await waitForSheet(page, "add");
    await expect(page.getByTestId("aggiungi-foglio")).toHaveCount(1);
    await sheet(page).field.fill("latte e pane");
    await sheet(page).button("Aggiungi 2 cose").click();
    await expect(sheet(page).dialog).toHaveCount(0);
    await expect(toastWith(page, "2 cose aggiunte alla spesa.")).toBeVisible();

    await openAddFromBar(page);
    await expect(page.getByTestId("aggiungi-foglio")).toHaveCount(1);
    await expect(sheet(page).dialog).toBeVisible();
  });
});
