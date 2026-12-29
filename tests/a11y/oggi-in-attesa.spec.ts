import { expect, test, type Page } from "@playwright/test";
import { blocking } from "../fixtures/aggiungi-a11y";
import { waitForAnimationsToEnd } from "../fixtures/animations";
import {
  throwawayConfigured,
  throwawaySkipReason,
} from "../visual/calendario-settimana-helpers";
import {
  goOfflineWithQueue,
  isPhone,
  LATER_TITLE,
  NEXT,
  openOggi,
  PAST,
  TOMORROW_TITLE,
  withOggi,
} from "../visual/oggi-in-attesa-helpers";

// #1204 (#1199 CA-5, CA-12, CA-13, CA-23): accessibility of Oggi with the rows
// «In attesa di connessione» and the notice «Senza rete», with and without
// queue, at 390 and 1280 px (projects), light and dark; text at 200%.

test.use({
  locale: "it-IT",
  timezoneId: "Europe/Rome",
  reducedMotion: "reduce",
});

test.skip(!throwawayConfigured(), throwawaySkipReason);

const PENDING = "In attesa di connessione";
const WITH_QUEUE =
  "Vedi le cose com'erano alle 15:52; quello che aggiungi parte appena torna.";
const NO_QUEUE =
  "Vedi le cose com'erano alle 15:52; per aggiungere aspetta che torni.";

const notice = (page: Page) =>
  page.getByRole("status").filter({ hasText: "Senza rete." });

const row = (page: Page, time: string, title: string) =>
  page.getByRole("group", {
    name: `${time}, ${title}, ${PENDING}`,
    exact: true,
  });

/** Tab through the page: what takes the focus, and whether it is seen. */
async function tabThrough(page: Page) {
  const inWaiting: string[] = [];
  const unseen: string[] = [];
  for (let i = 0; i < 60; i++) {
    await page.keyboard.press("Tab");
    const where = await page.evaluate(() => {
      const el = document.activeElement as HTMLElement | null;
      if (!el || el === document.body || !el.closest("main")) return null;
      const style = getComputedStyle(el);
      return {
        waiting: el.closest("[data-in-attesa]") !== null,
        ring: style.outlineStyle !== "none" || style.boxShadow !== "none",
        label: el.textContent?.trim() || el.getAttribute("aria-label") || "",
      };
    });
    if (where?.waiting) inWaiting.push(where.label);
    if (where && !where.ring) unseen.push(where.label);
  }
  return { inWaiting, unseen };
}

async function settled(page: Page) {
  await page.evaluate(() => document.fonts.ready);
  await waitForAnimationsToEnd(page);
}

for (const scheme of ["light", "dark"] as const) {
  test.describe(`Oggi senza rete, a11y, tema ${scheme}`, () => {
    test.beforeEach(async ({ page }) => {
      await page.emulateMedia({ colorScheme: scheme });
    });

    test("CA-23: righe in attesa e avviso con la coda", async ({
      page,
      baseURL,
    }) => {
      await withOggi(async (nest) => {
        await openOggi(page, baseURL, nest);
        await goOfflineWithQueue(page, nest);
        await expect(notice(page)).toContainText(WITH_QUEUE);

        await expect(row(page, "7:00", PAST)).toBeVisible();
        await expect(row(page, "17:00", NEXT)).toBeVisible();
        await expect(row(page, "16:00", TOMORROW_TITLE)).toBeVisible();
        await expect(row(page, "19:30", LATER_TITLE)).toHaveCount(
          isPhone(page) ? 0 : 1,
        );
        await expect(page.locator("main [data-in-attesa]")).toHaveCount(
          isPhone(page) ? 3 : 4,
        );

        // Static rows: no link, no button, out of the Tab order.
        expect(
          await page
            .locator("main [data-in-attesa]")
            .evaluateAll((rows) =>
              rows.filter(
                (el) =>
                  el.matches("a, button, [tabindex]") ||
                  el.querySelector("a, button, [tabindex]") !== null,
              ),
            ),
        ).toEqual([]);

        await settled(page);
        expect(await blocking(page, "body")).toEqual([]);
        const focus = await tabThrough(page);
        expect(focus.inWaiting).toEqual([]);
        expect(focus.unseen).toEqual([]);
      });
    });

    test("#1199 CA-5: avviso senza coda", async ({ page, baseURL }) => {
      await withOggi(async (nest) => {
        await openOggi(page, baseURL, nest, false);
        await page.context().setOffline(true);
        await expect(notice(page)).toContainText(NO_QUEUE);
        await expect(notice(page)).not.toContainText("parte appena torna");
        await expect(page.locator("main [data-in-attesa]")).toHaveCount(0);
        await settled(page);
        expect(await blocking(page, "body")).toEqual([]);
      });
    });
  });
}

test("#1199 CA-13: la riga in attesa passata è come le altre passate", async ({
  page,
  baseURL,
}) => {
  await withOggi(async (nest) => {
    await openOggi(page, baseURL, nest);
    await goOfflineWithQueue(page, nest);
    const waiting = row(page, "7:00", PAST);
    const saved = page
      .locator("main a.riga-impegno")
      .filter({ hasText: "Scuola" })
      .first();
    const look = (el: Element) => ({
      classes: [...el.classList].sort().join(" "),
      title: [...el.querySelectorAll("*")]
        .filter((node) => node.childElementCount === 0 && node.textContent)
        .slice(0, 2)
        .map((node) => {
          const style = getComputedStyle(node);
          return `${style.color} ${style.fontWeight}`;
        }),
    });
    await expect(waiting).toBeVisible();
    await settled(page);
    expect(await waiting.evaluate(look)).toEqual(await saved.evaluate(look));
  });
});

for (const installed of [true, false]) {
  test(`testo al 200% ${installed ? "con" : "senza"} coda: a capo, senza scorrere di lato`, async ({
    page,
    baseURL,
  }) => {
    const cdp = await page.context().newCDPSession(page);
    await cdp.send("Page.setFontSizes", { fontSizes: { standard: 32 } });
    await withOggi(async (nest) => {
      await openOggi(page, baseURL, nest, installed);
      if (installed) await goOfflineWithQueue(page, nest);
      else await page.context().setOffline(true);
      await expect(notice(page)).toBeVisible();
      await settled(page);
      expect(
        await page.evaluate(
          () => document.documentElement.scrollWidth - window.innerWidth,
        ),
      ).toBeLessThanOrEqual(0);
      const clipped = await page
        .locator("main [data-in-attesa], main .oggi-pagina__avviso")
        .evaluateAll((els) =>
          els.flatMap((el) =>
            [el, ...el.querySelectorAll<HTMLElement>("*")]
              .filter(
                (node) =>
                  node.clientWidth > 1 &&
                  node.scrollWidth > node.clientWidth + 1,
              )
              .map((node) => String(node.className)),
          ),
        );
      expect(clipped).toEqual([]);
    });
  });
}
