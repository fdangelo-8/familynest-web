import AxeBuilder from "@axe-core/playwright";
import { expect, test, type Page } from "@playwright/test";

// System pages (#868, for A23 #556): the examples of the gallery
// `/design-system/pagine-sistema/<example>` and the maintenance page, in the
// light and in the dark look, with the keyboard and with text at 200%.

test.use({ locale: "it-IT", reducedMotion: "reduce" });

const GALLERY = "/design-system/pagine-sistema";
const EXAMPLES = [
  "404",
  "errore",
  "manutenzione",
  "link-scaduto",
  "link-scaduto-password",
  "link-scaduto-errore",
] as const;

async function blocking(page: Page) {
  const results = await new AxeBuilder({ page }).analyze();
  return results.violations.filter(
    (v) => v.impact === "serious" || v.impact === "critical",
  );
}

for (const scheme of ["light", "dark"] as const) {
  test.describe(`aspetto ${scheme}`, () => {
    test.use({ colorScheme: scheme });

    for (const example of EXAMPLES) {
      test(`${example}: nessuna violazione grave`, async ({ page }) => {
        await page.goto(`${GALLERY}/${example}`);
        await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
        expect(await blocking(page)).toEqual([]);
      });
    }

    test("link scaduto dopo «Richiesta mandata» e con l'avviso: nessuna violazione grave", async ({
      page,
    }) => {
      await page.goto(`${GALLERY}/link-scaduto`);
      await page.getByRole("button", { name: "Chiedi un link nuovo" }).click();
      await expect(
        page.getByRole("button", { name: "Richiesta mandata", exact: true }),
      ).toBeVisible();
      expect(await blocking(page)).toEqual([]);

      await page.goto(`${GALLERY}/link-scaduto-errore`);
      await page.getByRole("button", { name: "Mandami un link nuovo" }).click();
      await expect(page.getByRole("main").getByRole("alert")).toBeVisible();
      expect(await blocking(page)).toEqual([]);
    });
  });
}

test("il tema scuro cambia fondo e testo con i token, senza colori nuovi", async ({
  page,
}) => {
  await page.emulateMedia({ colorScheme: "dark" });
  await page.goto(`${GALLERY}/link-scaduto`);
  const colors = await page.evaluate(() => {
    const read = (selector: string, property: "backgroundColor" | "color") =>
      getComputedStyle(document.querySelector(selector) as Element)[property];
    return {
      background: read(".pagina-sistema", "backgroundColor"),
      title: read(".pagina-sistema__titolo", "color"),
      button: read(".pagina-sistema .btn-primary", "backgroundColor"),
    };
  });
  // --color-carta, --color-inchiostro and --color-pieno of the dark look
  expect(colors.background).toBe("rgb(15, 24, 25)");
  expect(colors.button).toBe("rgb(31, 125, 138)");
  expect(colors.title).not.toBe("rgb(16, 38, 42)");
});

test("tastiera: il fuoco passa dal pulsante al link e non tocca marchio e testi", async ({
  page,
}) => {
  await page.goto(`${GALLERY}/link-scaduto`);
  await page.keyboard.press("Tab");
  await expect(
    page.getByRole("button", { name: "Chiedi un link nuovo" }),
  ).toBeFocused();
  await page.keyboard.press("Tab");
  await expect(
    page.getByRole("link", { name: "Ho già un account: entra" }),
  ).toBeFocused();
  // The ring is visible on both
  const outline = await page.evaluate(() => {
    const style = getComputedStyle(document.activeElement as Element);
    return { width: style.outlineWidth, style: style.outlineStyle };
  });
  expect(outline.style).toBe("solid");
  expect(parseFloat(outline.width)).toBeGreaterThan(0);
  await page.keyboard.press("Tab");
  await expect(page.locator(".pagina-sistema :focus")).toHaveCount(0);
});

test("CA-30: nell'errore il marchio non prende mai il fuoco con Tab", async ({
  page,
}) => {
  await page.goto(`${GALLERY}/errore`);
  const retry = page.getByRole("button", { name: "Riprova", exact: true });
  await expect(retry).toBeVisible();
  await page.keyboard.press("Tab");
  await expect(retry).toBeFocused();
  for (let step = 0; step < 3; step += 1) {
    await page.keyboard.press("Tab");
    await expect(page.locator(".marchio:focus, .marchio :focus")).toHaveCount(
      0,
    );
  }
});

test("404: «Torna a Oggi» è il solo elemento da raggiungere con la tastiera", async ({
  page,
}) => {
  await page.goto(`${GALLERY}/404`);
  await page.keyboard.press("Tab");
  await expect(
    page.getByRole("link", { name: "Torna a Oggi", exact: true }),
  ).toBeFocused();
});

test("la tastiera usa «Richiesta mandata» senza perdere il fuoco, con Invio", async ({
  page,
}) => {
  await page.goto(`${GALLERY}/link-scaduto`);
  const button = page.getByRole("button", { name: "Chiedi un link nuovo" });
  await button.focus();
  await page.keyboard.press("Enter");
  const sent = page.getByRole("button", {
    name: "Richiesta mandata",
    exact: true,
  });
  await expect(sent).toBeFocused();
  // Enter on the inactive button does nothing
  await page.keyboard.press("Enter");
  await expect(sent).toBeFocused();
  await expect(sent).toHaveAttribute("aria-disabled", "true");
});

test("testo al 200%: va a capo, niente scorrimento orizzontale, il pulsante cresce in altezza", async ({
  page,
}) => {
  // 200% like the other tests: CDP Page.setFontSizes (standard 32) before the
  // navigation, 390 px wide.
  const cdp = await page.context().newCDPSession(page);
  await cdp.send("Page.setFontSizes", { fontSizes: { standard: 32 } });
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto(`${GALLERY}/link-scaduto`);
  await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
  const overflow = await page.evaluate(
    () =>
      document.documentElement.scrollWidth -
      document.documentElement.clientWidth,
  );
  expect(overflow).toBeLessThanOrEqual(0);
  const button = (await page
    .getByRole("button", { name: "Chiedi un link nuovo" })
    .boundingBox())!;
  const text = (await page.locator(".pagina-sistema__testo").boundingBox())!;
  const link = (await page
    .getByRole("link", { name: "Ho già un account: entra" })
    .boundingBox())!;
  // Nothing overlaps: text, then button, then link
  expect(button.y).toBeGreaterThanOrEqual(text.y + text.height);
  expect(link.y).toBeGreaterThanOrEqual(button.y + button.height - 1);
});

test.describe("manutenzione accesa", () => {
  test.skip(
    !!process.env.PLAYWRIGHT_BASE_URL,
    "Il secondo server si avvia solo con la configurazione di Playwright",
  );

  for (const scheme of ["light", "dark"] as const) {
    test(`pagina di manutenzione (${scheme}): nessuna violazione grave, un h1, un main`, async ({
      page,
    }) => {
      await page.emulateMedia({ colorScheme: scheme });
      await page.goto("http://localhost:3100/accesso");
      await expect(page.getByRole("main")).toHaveCount(1);
      await expect(page.getByRole("heading", { level: 1 })).toHaveText(
        "Torniamo tra poco",
      );
      expect(await blocking(page)).toEqual([]);
    });
  }
});
