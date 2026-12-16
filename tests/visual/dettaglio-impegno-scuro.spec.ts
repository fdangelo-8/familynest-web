import { expect, test, type Page } from "@playwright/test";
import { waitForAnimationsToEnd } from "../fixtures/animations";
import {
  CALL,
  NOW,
  detailUrl,
  installEventFake,
  type EventFakeOptions,
} from "../fixtures/dettaglio-impegno-fake";
import { hasTestUser } from "../fixtures/visual-login";
import { signInAsCached } from "../fixtures/visual-login-cached";

// Page «Impegno» (A3, #536) in the dark theme (D7, #634): the main states, at
// 390 and 1280 px. Same fake and same fixed clock as dettaglio-impegno.spec.ts.
// The system asks for the dark scheme and the app follows it.

test.use({
  locale: "it-IT",
  timezoneId: "Europe/Rome",
  reducedMotion: "reduce",
  colorScheme: "dark",
});

test.beforeEach(async ({ context, baseURL }) => {
  test.skip(!hasTestUser("A"), "TEST_USER_A_* non impostati");
  const signedIn = await signInAsCached(context, baseURL!, "A");
  test.skip(!signedIn, "utente di test A non ancora creato (#55)");
});

async function open(
  page: Page,
  options: EventFakeOptions = {},
  { day = "2026-11-18", ready = true }: { day?: string; ready?: boolean } = {},
) {
  await page.clock.install({ time: NOW });
  await installEventFake(page, options);
  await page.goto(detailUrl(day));
  if (ready) {
    await expect(page.getByTestId("impegno-dettaglio")).toBeVisible({
      timeout: 20_000,
    });
  }
  await page.evaluate(() => document.fonts.ready);
}

const main = (page: Page) => page.getByRole("main");

async function shot(page: Page, name: string, fullPage = false) {
  await page.mouse.move(0, 0);
  if (fullPage) {
    // The bar at the bottom of the phone is fixed: in a whole-page shot it
    // would sit in the middle of the page and cover the rows under it.
    await page.addStyleTag({ content: ".barra-basso { visibility: hidden; }" });
  }
  await expect(page).toHaveScreenshot(name, { fullPage });
}

test("scuro: dettaglio con un figlio", async ({ page }) => {
  await open(page);
  await shot(page, "scuro-scheda.png", true);
});

test("scuro: privato visto da chi l'ha creato", async ({ page }) => {
  await open(page, { row: CALL }, { day: "2026-11-19" });
  await expect(page.getByTestId("impegno-anteprima")).toBeVisible();
  await shot(page, "scuro-scheda-privato.png", true);
});

test("scuro: foglio «Chi porta e chi riprende»", async ({ page }) => {
  await open(page);
  await main(page)
    .getByRole("button", { name: "Cambia chi lo porta", exact: true })
    .click();
  await expect(
    page.getByRole("dialog", { name: "Chi porta e chi riprende", exact: true }),
  ).toBeVisible();
  await waitForAnimationsToEnd(page);
  await shot(page, "scuro-foglio-porta-riprende.png");
});

test("scuro: foglio «Modifica l'impegno»", async ({ page }) => {
  await open(page);
  // On the phone «Modifica» is in the bar, outside `main`.
  await page.getByRole("button", { name: "Modifica", exact: true }).click();
  await expect(
    page.getByRole("dialog", { name: "Modifica l'impegno", exact: true }),
  ).toBeVisible();
  await waitForAnimationsToEnd(page);
  await shot(page, "scuro-modulo.png");
});

test("scuro: «Chi lo vede» di un impegno che si ripete e la scelta", async ({
  page,
}) => {
  await open(
    page,
    {
      row: {
        ...CALL,
        recurrence: "weekly",
        recurrence_weekdays: [4],
        recurrence_until: "2027-03-18",
      },
    },
    { day: "2026-11-19" },
  );
  await main(page)
    .getByRole("button", { name: "Cambia chi lo vede", exact: true })
    .click();
  const sheet = page.getByRole("dialog", { name: "Chi lo vede", exact: true });
  await expect(sheet).toBeVisible();
  await sheet.getByRole("radio", { name: "Tutti in casa" }).check();
  await waitForAnimationsToEnd(page);
  await shot(page, "scuro-foglio-chi-lo-vede-ripete.png");
  await sheet.getByRole("button", { name: "Fatto", exact: true }).click();
  await expect(
    page
      .getByRole("alertdialog")
      .getByRole("heading", {
        name: "Salvare le modifiche a «Call con Acme»?",
      }),
  ).toBeVisible();
  await waitForAnimationsToEnd(page);
  await shot(page, "scuro-dialogo-chi-lo-vede-ripete.png");
});

test("scuro: dialogo di eliminazione", async ({ page }) => {
  await open(page);
  await main(page)
    .getByRole("button", { name: "Elimina l'impegno", exact: true })
    .click();
  await expect(page.getByRole("alertdialog")).toBeVisible();
  await waitForAnimationsToEnd(page);
  await shot(page, "scuro-dialogo-elimina.png");
});

test("scuro: caricamento", async ({ page }) => {
  await open(page, { reads: "slow" }, { ready: false });
  await expect(page.getByTestId("impegno-scheletro")).toBeVisible({
    timeout: 20_000,
  });
  await shot(page, "scuro-caricamento.png");
});

test("scuro: «Questo impegno non c'è più»", async ({ page }) => {
  await open(page, { reads: "missing" }, { ready: false });
  await expect(page.getByRole("heading", { level: 1 })).toHaveText(
    "Questo impegno non c'è più",
  );
  await shot(page, "scuro-non-c-e-piu.png");
});

test("scuro: errore di lettura", async ({ page }) => {
  await open(page, { reads: "error" }, { ready: false });
  await expect(page.getByRole("heading", { level: 1 })).toHaveText(
    "Questa pagina non si è caricata",
    { timeout: 20_000 },
  );
  await shot(page, "scuro-errore.png");
});
