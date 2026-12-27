import AxeBuilder from "@axe-core/playwright";
import { expect, test, type Page } from "@playwright/test";
import { waitForAnimationsToEnd } from "../fixtures/animations";
import { waitHydrated } from "../fixtures/esplora";

// Shared pieces for «Invito ricevuto» (A22 #555, #879): axe on every example,
// light and dark, keyboard of the colour choice and of the night buttons.

test.use({ locale: "it-IT", timezoneId: "Europe/Rome" });

const serious = (violations: { impact?: string | null }[]) =>
  violations.filter((v) => ["serious", "critical"].includes(v.impact ?? ""));

const IDS = [
  "ds-tetto",
  "ds-pulsanti-notte",
  "ds-oppure",
  "ds-messaggio-invito",
  "ds-colori-grandi",
  "ds-tacche-centro",
] as const;

async function open(page: Page, aspetto: "chiaro" | "scuro") {
  await page.emulateMedia({
    colorScheme: aspetto === "scuro" ? "dark" : "light",
    reducedMotion: "reduce",
  });
  await page.goto("/design-system/invito-ricevuto");
  await page.evaluate((value) => {
    document.documentElement.setAttribute("data-aspetto", value);
  }, aspetto);
  await waitHydrated(page.getByTestId("ds-colori-grandi-gruppo"));
}

for (const aspetto of ["chiaro", "scuro"] as const) {
  for (const id of IDS) {
    test(`${id}, tema ${aspetto}: nessuna violazione grave`, async ({
      page,
    }) => {
      await open(page, aspetto);
      await waitForAnimationsToEnd(page);
      const results = await new AxeBuilder({ page })
        .include(`[data-testid="${id}"]`)
        .analyze();
      expect(serious(results.violations)).toEqual([]);
    });
  }
}

test("scelta colore grande: un solo arresto, frecce dentro, spenti saltati", async ({
  page,
}) => {
  await open(page, "chiaro");
  const group = page.getByTestId("ds-colori-grandi-gruppo");
  const chosen = group.getByRole("radio", { name: "Menta", exact: true });
  await chosen.focus();
  await expect(chosen).toBeFocused();
  await expect(chosen).toHaveAttribute("aria-checked", "true");
  await expect(chosen).toHaveCSS("outline-style", "solid");
  await page.keyboard.press("ArrowLeft");
  // Before «Menta» come «Glicine» and «Corallo», both taken: skipped, and the
  // arrow goes round to the last colour.
  const last = group.getByRole("radio", { name: "Cannella", exact: true });
  await expect(last).toBeFocused();
  await expect(last).toHaveAttribute("aria-checked", "true");
  await expect(group.getByRole("radio", { checked: true })).toHaveCount(1);
  await expect(chosen).toHaveAttribute("aria-checked", "false");
});

test("pulsanti sopra notte: l'anello del fuoco è chiaro", async ({ page }) => {
  await open(page, "chiaro");
  const button = page
    .getByTestId("ds-pulsanti-notte")
    .getByRole("button", { name: "Entra con Google", exact: true });
  await button.focus();
  await page.keyboard.press("Shift+Tab");
  await page.keyboard.press("Tab");
  await expect(button).toBeFocused();
  await expect(button).toHaveCSS("outline-color", "rgb(255, 255, 255)");
});
