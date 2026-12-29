import { expect, test, type Page } from "@playwright/test";
import { blocking } from "../fixtures/aggiungi-a11y";
import { waitForAnimationsToEnd } from "../fixtures/animations";
import {
  DAY_PATH,
  failedReadingShown,
  goOfflineWith,
  MINIBASKET,
  MONTH_PATH,
  NOTICE,
  NOTICE_NO_QUEUE,
  openCalendar,
  PENDING,
  QUEUED_TITLE,
  WEEK_PATH,
  withSchool,
} from "../visual/calendario-in-attesa-helpers";
import {
  throwawayConfigured,
  throwawaySkipReason,
} from "../visual/calendario-settimana-helpers";

// #1199: accessibility of the rows «In attesa di connessione», of the notice
// «Senza rete» and of the announcement of what was sent, at 390 and 1280 px
// (projects), light and dark.

test.use({
  locale: "it-IT",
  timezoneId: "Europe/Rome",
  reducedMotion: "reduce",
});

test.skip(!throwawayConfigured(), throwawaySkipReason);

const PAGES = [
  ["giorno", DAY_PATH],
  ["settimana", WEEK_PATH],
  ["mese", MONTH_PATH],
] as const;

const ROW_NAME = `17:00, ${QUEUED_TITLE}, ${PENDING}`;
const isPhone = (page: Page) => (page.viewportSize()?.width ?? 0) < 900;

/** Tab through the whole page: nothing inside a waiting row takes the focus. */
async function focusOnWaiting(page: Page) {
  const found: string[] = [];
  for (let i = 0; i < 80; i++) {
    await page.keyboard.press("Tab");
    const where = await page.evaluate(() => {
      const el = document.activeElement;
      return el?.closest("[data-in-attesa]") ? el.textContent : null;
    });
    if (where) found.push(where);
  }
  return found;
}

for (const scheme of ["light", "dark"] as const) {
  test.describe(`Calendario senza rete, a11y, tema ${scheme}`, () => {
    test.beforeEach(async ({ page }) => {
      await page.emulateMedia({ colorScheme: scheme });
    });

    for (const [name, path] of PAGES) {
      test(`CA-23: ${name} con avviso e riga in attesa`, async ({
        page,
        baseURL,
      }) => {
        await withSchool(async (nest) => {
          await openCalendar(page, baseURL, nest, path);
          await goOfflineWith(page, nest, [MINIBASKET]);
          if (isPhone(page)) {
            await expect(
              page.getByRole("status").filter({ hasText: NOTICE }),
            ).toBeVisible();
            await expect(
              page.getByRole("button", { name: "Riprova" }),
            ).toHaveCount(0);
          } else {
            await failedReadingShown(page);
          }

          // Static: not a link, not a button, out of the Tab order.
          const waiting = page.locator("main [data-in-attesa]").first();
          await expect(waiting).toBeAttached();
          expect(
            await waiting.evaluate(
              (el) =>
                el.matches("a, button, [tabindex]") ||
                el.querySelector("a, button, [tabindex]") !== null,
            ),
          ).toBe(false);

          // Read once: the name of the row, or the hidden name of the block.
          if (isPhone(page) && name !== "giorno") {
            await expect(
              page.getByRole("group", { name: ROW_NAME }),
            ).toBeVisible();
          } else {
            await expect(waiting).toContainText(PENDING);
            await expect(waiting).toContainText(QUEUED_TITLE);
          }

          await page.evaluate(() => document.fonts.ready);
          await waitForAnimationsToEnd(page);
          expect(await blocking(page, "body")).toEqual([]);
          expect(await focusOnWaiting(page)).toEqual([]);
        });
      });
    }

    test("senza coda, nella scheda del browser", async ({ page, baseURL }) => {
      await withSchool(async (nest) => {
        await openCalendar(page, baseURL, nest, WEEK_PATH, false);
        await goOfflineWith(page, nest, []);
        if (isPhone(page)) {
          await expect(
            page.getByRole("status").filter({ hasText: NOTICE_NO_QUEUE }),
          ).toBeVisible();
        } else {
          await failedReadingShown(page);
        }
        expect(await blocking(page, "body")).toEqual([]);
      });
    });
  });
}

test("la voce partita è annunciata una volta sola", async ({
  page,
  baseURL,
}) => {
  await withSchool(async (nest) => {
    await openCalendar(page, baseURL, nest, WEEK_PATH);
    const region = page.locator('.annuncio-coda[aria-live="polite"]');
    // The region is there before anything is said, so that it is read.
    await expect(region).toHaveCount(1);
    await expect(region).toHaveText("");
    await goOfflineWith(page, nest, [MINIBASKET]);
    await page.context().setOffline(false);
    await expect(region).toHaveText(`Salvato: «${QUEUED_TITLE}».`, {
      timeout: 20_000,
    });
    await expect(page.getByText(`Salvato: «${QUEUED_TITLE}».`)).toHaveCount(1);
    await expect(page.locator("main [data-in-attesa]")).toHaveCount(0, {
      timeout: 20_000,
    });
  });
});

test("testo al 200%: avviso e riga vanno a capo senza scorrere di lato", async ({
  page,
  baseURL,
}) => {
  test.skip(!isPhone(page), "forma del telefono");
  const cdp = await page.context().newCDPSession(page);
  await cdp.send("Page.setFontSizes", { fontSizes: { standard: 32 } });
  await withSchool(async (nest) => {
    await openCalendar(page, baseURL, nest, WEEK_PATH);
    await goOfflineWith(page, nest, [MINIBASKET]);
    await expect(page.getByText(NOTICE)).toBeVisible();
    await expect(page.getByRole("group", { name: ROW_NAME })).toBeVisible();
    expect(
      await page.evaluate(
        () => document.documentElement.scrollWidth - window.innerWidth,
      ),
    ).toBeLessThanOrEqual(0);
    const clipped = await page
      .locator("main [data-in-attesa], main .avviso")
      .evaluateAll((els) =>
        els.flatMap((el) =>
          [el, ...el.querySelectorAll<HTMLElement>("*")]
            .filter(
              (node) =>
                node.clientWidth > 1 && node.scrollWidth > node.clientWidth + 1,
            )
            .map((node) => String(node.className)),
        ),
      );
    expect(clipped).toEqual([]);
  });
});
