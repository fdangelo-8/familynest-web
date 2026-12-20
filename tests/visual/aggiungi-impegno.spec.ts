import type { CDPSession, Page } from "@playwright/test";
import { expect, test } from "../fixtures/casa";
import { eventDialogOf, openEvent, seedEvent } from "../fixtures/aggiungi";
import { waitForAnimationsToEnd } from "../fixtures/animations";

// A2 · Aggiungi (#535, PR #740): one screenshot per state of the sheet «Nuovo
// impegno», at 390 and 1280 px (projects), in light and dark theme, and the
// first two states with the text at 200%. Throwaway Nest (Casa D'Angelo):
// nothing here depends on the seed, and nothing is saved except the event that
// makes the overlap sheet appear. Clock fixed by `openEvent` (Tuesday 20
// October 2026, 15:52 in Rome); the page under the veil is hidden because it
// has real content and is covered by layout.spec.ts. The references are
// generated in the CI container (workflow visual-baseline).

test.use({
  locale: "it-IT",
  timezoneId: "Europe/Rome",
  reducedMotion: "reduce",
});

const fontSessions = new WeakMap<Page, CDPSession>();

/** Browser font size (16 px = 100%, 32 px = 200%); applies to the next navigation. */
async function setBrowserFontSize(page: Page, px: 16 | 32) {
  let cdp = fontSessions.get(page);
  if (!cdp) {
    cdp = await page.context().newCDPSession(page);
    fontSessions.set(page, cdp);
  }
  await cdp.send("Page.setFontSizes", { fontSizes: { standard: px } });
}

/** The page has drawn what the last change asked for. */
async function shoot(page: Page, name: string) {
  await page.addStyleTag({
    content:
      "main:not(:has([role=dialog])) { visibility: hidden; } .toast { display: none; }",
  });
  await page.evaluate(() => document.fonts.ready);
  await waitForAnimationsToEnd(page);
  await page.mouse.move(0, 0);
  await expect(page).toHaveScreenshot(name);
}

type Nest = Parameters<typeof openEvent>[2];

async function open(page: Page, baseURL: string | undefined, nest: Nest) {
  await openEvent(page, baseURL, nest, "Marco");
  const dialog = eventDialogOf(page);
  await expect(dialog.getByRole("textbox", { name: "Titolo" })).toBeFocused();
  // The people of the Nest are read: the skeleton circles are gone
  await expect(
    dialog.getByRole("button", { name: "Marco", exact: true }),
  ).toBeVisible();
  return dialog;
}

for (const scheme of ["light", "dark"] as const) {
  const suffix = scheme === "dark" ? "-scuro" : "";

  test.describe(`Aggiungi · Nuovo impegno, tema ${scheme}`, () => {
    test.beforeEach(async ({ page }) => {
      await page.emulateMedia({ colorScheme: scheme });
    });

    test("appena aperto (ap1-36)", async ({ page, baseURL, casa }) => {
      await open(page, baseURL, casa);
      await shoot(page, `aperto${suffix}.png`);
    });

    test("compilato, per chi è un figlio (ap1-37)", async ({
      page,
      baseURL,
      casa,
    }) => {
      const dialog = await open(page, baseURL, casa);
      await dialog.getByRole("textbox", { name: "Titolo" }).fill("Nuoto");
      await dialog.getByRole("button", { name: "Sofia", exact: true }).click();
      await expect(
        dialog.getByRole("button", { name: "Cambia Lo porta" }),
      ).toBeVisible();
      await shoot(page, `compilato${suffix}.png`);
    });

    test("si ripete (ap1-38)", async ({ page, baseURL, casa }) => {
      const dialog = await open(page, baseURL, casa);
      await dialog.getByRole("button", { name: /^Si ripete/ }).click();
      const inner = page.getByRole("dialog", {
        name: "Si ripete",
        exact: true,
      });
      await expect(inner).toBeVisible();
      await inner.getByRole("radio", { name: "Ogni settimana" }).click();
      await shoot(page, `si-ripete${suffix}.png`);
    });

    test("chi porta e chi riprende (ap1-39)", async ({
      page,
      baseURL,
      casa,
    }) => {
      const dialog = await open(page, baseURL, casa);
      await dialog.getByRole("button", { name: "Sofia", exact: true }).click();
      await dialog.getByRole("button", { name: "Cambia Lo porta" }).click();
      const inner = page.getByRole("dialog", {
        name: "Chi porta e chi riprende",
        exact: true,
      });
      await expect(inner).toBeVisible();
      await shoot(page, `porta-riprende${suffix}.png`);
    });

    test("chi lo vede (ap1-40)", async ({ page, baseURL, casa }) => {
      const dialog = await open(page, baseURL, casa);
      await dialog.getByRole("button", { name: /^Chi lo vede/ }).click();
      const inner = page.getByRole("dialog", {
        name: "Chi lo vede",
        exact: true,
      });
      await expect(inner).toBeVisible();
      await shoot(page, `chi-lo-vede${suffix}.png`);
    });

    test("se manca qualcosa (ap1-41)", async ({ page, baseURL, casa }) => {
      const dialog = await open(page, baseURL, casa);
      await dialog.getByRole("button", { name: "Salva", exact: true }).click();
      await expect(
        dialog.getByRole("textbox", { name: "Titolo" }),
      ).toHaveAttribute("aria-invalid", "true");
      await shoot(page, `errore${suffix}.png`);
    });

    test("la frase (mn1-24)", async ({ page, baseURL, casa }) => {
      const dialog = await open(page, baseURL, casa);
      await dialog
        .getByRole("button", { name: "Scrivilo con una frase" })
        .click();
      const field = dialog.getByRole("textbox", {
        name: "Scrivi o detta una frase",
      });
      await expect(field).toBeFocused();
      await field.fill("Nuoto Sofia giovedì alle 17");
      await shoot(page, `frase${suffix}.png`);
    });

    test("controlla e aggiungi con «Da verificare» (mn1-25)", async ({
      page,
      baseURL,
      casa,
    }) => {
      const dialog = await open(page, baseURL, casa);
      await dialog
        .getByRole("button", { name: "Scrivilo con una frase" })
        .click();
      await dialog
        .getByRole("textbox", { name: "Scrivi o detta una frase" })
        .fill("Dentista");
      await dialog.getByRole("button", { name: "Avanti" }).click();
      const check = page.getByRole("dialog", { name: "Controlla e aggiungi" });
      await expect(check.getByText("Da verificare").first()).toBeVisible();
      await shoot(page, `controlla${suffix}.png`);
    });

    test("sovrapposti mentre salvi (mn1-21)", async ({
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
      const dialog = await open(page, baseURL, casa);
      await dialog.getByRole("textbox", { name: "Titolo" }).fill("Dentista");
      await dialog.getByRole("button", { name: "Salva", exact: true }).click();
      await expect(page.getByTestId("aggiungi-sovrapposti")).toBeVisible();
      await shoot(page, `sovrapposti${suffix}.png`);
    });
  });
}

test.describe("Aggiungi · Nuovo impegno, testo al 200%", () => {
  test.beforeEach(async ({ page }) => {
    await setBrowserFontSize(page, 32);
  });

  test("appena aperto", async ({ page, baseURL, casa }) => {
    await open(page, baseURL, casa);
    await shoot(page, "aperto-testo-200.png");
  });

  test("compilato, per chi è un figlio", async ({ page, baseURL, casa }) => {
    const dialog = await open(page, baseURL, casa);
    await dialog.getByRole("textbox", { name: "Titolo" }).fill("Nuoto");
    await dialog.getByRole("button", { name: "Sofia", exact: true }).click();
    await expect(
      dialog.getByRole("button", { name: "Cambia Lo porta" }),
    ).toBeVisible();
    await shoot(page, "compilato-testo-200.png");
  });
});
