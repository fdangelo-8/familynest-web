import { expect, test, type Locator, type Page } from "@playwright/test";
import { waitForAnimationsToEnd } from "../fixtures/animations";
import {
  goOfflineWith,
  MINIBASKET,
  MONTH_PATH,
  openCalendar,
  PENDING,
  QUEUED_TITLE,
  WEEK_PATH,
  withSchool,
} from "./calendario-in-attesa-helpers";
import {
  throwawayConfigured,
  throwawaySkipReason,
} from "./calendario-settimana-helpers";
import { isPhone, openOggi, withOggi } from "./oggi-in-attesa-helpers";

// #1217 (`ap1-43`): the second line «In attesa di connessione» looks like the
// second line of a saved row, in Oggi, Settimana and in the list of the chosen
// day of Mese, and the row keeps its height when the event is sent. Settimana
// is measured on the phone only: the computer draws blocks there. No
// screenshot here: the references stay in the specs of each page.

test.use({
  locale: "it-IT",
  timezoneId: "Europe/Rome",
  reducedMotion: "reduce",
});

test.skip(!throwawayConfigured(), throwawaySkipReason);

const QUEUED = { ...MINIBASKET, escort: "Laura" };

const look = (line: Locator) =>
  line.evaluate((el) => {
    const style = getComputedStyle(el);
    return [
      style.fontFamily,
      style.fontSize,
      style.lineHeight,
      style.fontWeight,
      style.letterSpacing,
      style.color,
    ].join(" | ");
  });

const rows = (page: Page) => {
  const list = page.locator("main .riga-impegno").filter({ visible: true });
  return {
    saved: list.filter({ hasText: "Scuola" }).first(),
    queued: list.filter({ hasText: QUEUED_TITLE }).first(),
  };
};

/** Height of the waiting or sent row, and its distance from the saved one. */
async function place(page: Page) {
  const { saved, queued } = rows(page);
  const [a, b] = await Promise.all([saved.boundingBox(), queued.boundingBox()]);
  return { height: b!.height, offset: b!.y - a!.y };
}

const PAGES = [
  ["oggi", null],
  ["settimana", WEEK_PATH],
  ["mese", MONTH_PATH],
] as const;

for (const scheme of ["light", "dark"] as const) {
  for (const [name, path] of PAGES) {
    test(`#1217, ${name}, tema ${scheme}: stile della nota e stessa altezza quando parte`, async ({
      page,
      baseURL,
    }) => {
      test.skip(
        name === "settimana" && !isPhone(page),
        "da computer la settimana disegna blocchi, non righe",
      );
      await page.emulateMedia({ colorScheme: scheme });
      const body = path === null ? withOggi : withSchool;
      await body(async (nest) => {
        if (path === null) await openOggi(page, baseURL, nest);
        else await openCalendar(page, baseURL, nest, path);
        await goOfflineWith(page, nest, [QUEUED]);
        const { saved, queued } = rows(page);
        const waiting = queued.locator(".riga-impegno__seconda");
        const stored = saved.locator(".riga-impegno__seconda");
        await expect(waiting).toHaveText(PENDING);
        await expect(stored).toBeVisible();
        await page.evaluate(() => document.fonts.ready);
        await waitForAnimationsToEnd(page);

        const styles = await look(waiting);
        expect(styles).toBe(await look(stored));
        expect(styles).toContain("| 13px | 18px | 400 |");
        await expect(queued.locator(".riga-impegno__testo svg")).toHaveCount(0);

        const before = await place(page);
        await page.context().setOffline(false);
        await expect(page.locator("main [data-in-attesa]")).toHaveCount(0, {
          timeout: 20_000,
        });
        await expect(waiting).toContainText("Laura", { timeout: 20_000 });
        await waitForAnimationsToEnd(page);
        await expect
          .poll(async () => {
            const after = await place(page);
            return Math.max(
              Math.abs(after.height - before.height),
              Math.abs(after.offset - before.offset),
            );
          })
          .toBeLessThanOrEqual(1);
        test.info().annotations.push({
          type: "misura",
          description: `${name} ${scheme}: ${styles}; riga ${before.height}px`,
        });
        console.log(
          `#1217 ${name} ${scheme} ${page.viewportSize()!.width}: ${styles}; riga ${before.height}px -> ${(await place(page)).height}px`,
        );
      });
    });
  }
}

for (const [name, path] of PAGES) {
  test(`#1217, ${name}: testo al 200%, la riga in attesa va a capo senza sovrapporsi`, async ({
    page,
    baseURL,
  }) => {
    test.skip(
      name === "settimana" && !isPhone(page),
      "da computer la settimana disegna blocchi, non righe",
    );
    const cdp = await page.context().newCDPSession(page);
    await cdp.send("Page.setFontSizes", { fontSizes: { standard: 32 } });
    const body = path === null ? withOggi : withSchool;
    await body(async (nest) => {
      if (path === null) await openOggi(page, baseURL, nest);
      else await openCalendar(page, baseURL, nest, path);
      await goOfflineWith(page, nest, [QUEUED]);
      const { queued } = rows(page);
      await expect(queued.locator(".riga-impegno__seconda")).toHaveText(
        PENDING,
      );
      await page.evaluate(() => document.fonts.ready);
      await waitForAnimationsToEnd(page);
      const measured = await queued.evaluate((row) => {
        const text = row.querySelector(".riga-impegno__testo")!;
        const line = row.querySelector(".riga-impegno__seconda")!;
        const stack = row.lastElementChild!.getBoundingClientRect();
        const range = document.createRange();
        range.selectNodeContents(line);
        return {
          size: getComputedStyle(line).fontSize,
          overlap: [...range.getClientRects()].filter(
            (rect) =>
              rect.right > stack.left + 0.5 &&
              rect.left < stack.right &&
              rect.bottom > stack.top &&
              rect.top < stack.bottom,
          ).length,
          clipped: text.scrollWidth - text.clientWidth,
        };
      });
      expect(measured.size).toBe("26px");
      expect(measured.overlap).toBe(0);
      expect(measured.clipped).toBeLessThanOrEqual(1);
      expect(
        await page.evaluate(
          () => document.documentElement.scrollWidth - window.innerWidth,
        ),
      ).toBeLessThanOrEqual(0);
    });
  });
}
