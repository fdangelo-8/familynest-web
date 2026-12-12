import AxeBuilder from "@axe-core/playwright";
import { expect, test, type Page } from "@playwright/test";
import { waitForAnimationsToEnd } from "../fixtures/animations";
import {
  CALL,
  DA_VERIFICARE,
  NOW,
  detailUrl,
  installEventFake,
  type EventFakeOptions,
} from "../fixtures/dettaglio-impegno-fake";
import { hasTestUser } from "../fixtures/visual-login";
import { signInAsCached } from "../fixtures/visual-login-cached";

// Page «Impegno» (A3, #536) in the dark theme (D7, #634): axe, which also
// measures the contrast of the text, in the main states. Same fake and same
// fixed clock as dettaglio-impegno.spec.ts. The system asks for the dark
// scheme and the app follows it.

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
}

const main = (page: Page) => page.getByRole("main");

async function seriousViolations(page: Page) {
  const results = await new AxeBuilder({ page }).analyze();
  return results.violations
    .filter((v) => v.impact === "serious" || v.impact === "critical")
    .map((v) => ({
      id: v.id,
      impact: v.impact,
      nodes: v.nodes.map((n) => n.target.join(" ")),
    }));
}

test.describe("axe, tema scuro", () => {
  test("dettaglio con un figlio", async ({ page }) => {
    await open(page);
    expect(await seriousViolations(page)).toEqual([]);
  });

  test("«Da verificare»", async ({ page }) => {
    await open(page, { row: DA_VERIFICARE }, { day: "2026-11-21" });
    await expect(page.getByTestId("impegno-da-verificare")).toBeVisible();
    expect(await seriousViolations(page)).toEqual([]);
  });

  test("privato visto da chi l'ha creato", async ({ page }) => {
    await open(page, { row: CALL }, { day: "2026-11-19" });
    await expect(page.getByTestId("impegno-anteprima")).toBeVisible();
    expect(await seriousViolations(page)).toEqual([]);
  });

  test("foglio «Chi porta e chi riprende»", async ({ page }) => {
    await open(page);
    await main(page)
      .getByRole("button", { name: "Cambia chi lo porta", exact: true })
      .click();
    await expect(
      page.getByRole("dialog", {
        name: "Chi porta e chi riprende",
        exact: true,
      }),
    ).toBeVisible();
    await waitForAnimationsToEnd(page);
    expect(await seriousViolations(page)).toEqual([]);
  });

  test("«Modifica l'impegno»", async ({ page }) => {
    await open(page);
    await page.getByRole("button", { name: "Modifica", exact: true }).click();
    await expect(
      page.getByRole("dialog", { name: "Modifica l'impegno", exact: true }),
    ).toBeVisible();
    await waitForAnimationsToEnd(page);
    expect(await seriousViolations(page)).toEqual([]);
  });

  test("dialogo di eliminazione", async ({ page }) => {
    await open(page);
    await main(page)
      .getByRole("button", { name: "Elimina l'impegno", exact: true })
      .click();
    await expect(page.getByRole("alertdialog")).toBeVisible();
    await waitForAnimationsToEnd(page);
    expect(await seriousViolations(page)).toEqual([]);
  });

  test("«Questo impegno non c'è più» e lettura non riuscita", async ({
    page,
  }) => {
    await open(page, { reads: "missing" }, { ready: false });
    await expect(page.getByRole("heading", { level: 1 })).toHaveText(
      "Questo impegno non c'è più",
    );
    expect(await seriousViolations(page)).toEqual([]);
  });

  test("lettura non riuscita", async ({ page }) => {
    await open(page, { reads: "error" }, { ready: false });
    await expect(page.getByRole("heading", { level: 1 })).toHaveText(
      "Questa pagina non si è caricata",
      { timeout: 20_000 },
    );
    expect(await seriousViolations(page)).toEqual([]);
  });
});
