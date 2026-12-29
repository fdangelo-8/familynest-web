import { expect, test, type Page } from "@playwright/test";
import {
  DAY_PATH,
  failedReadingShown,
  goOfflineWith,
  LONG_TITLE,
  MINIBASKET,
  MONTH_PATH,
  NOTICE,
  NOTICE_NO_QUEUE,
  openCalendar,
  PENDING,
  QUEUED_TITLE,
  shoot,
  WEEK_PATH,
  withSchool,
  type Queued,
} from "./calendario-in-attesa-helpers";
import {
  throwawayConfigured,
  throwawaySkipReason,
} from "./calendario-settimana-helpers";

// #1199 (`ap1-43`): the calendar without network at 390 and 1280 px (projects),
// light and dark. Under 900 px: the bordered notice «Senza rete» and the row or
// block that waits; from 900 px: the notice of 671 §9 and the blocks of the
// computer. The references are generated in the CI container (workflow
// visual-baseline).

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

/** A block of exactly two hours with a title of many lines, and a short one. */
const TWO_HOURS: Queued[] = [
  { title: LONG_TITLE, from: "10:00", to: "12:00", people: ["Marco"] },
  { ...MINIBASKET, people: ["Marco", "Sofia"] },
];

const isPhone = (page: Page) => (page.viewportSize()?.width ?? 0) < 900;

/**
 * The line «In attesa di connessione» of a block of the computer is either seen
 * whole or not at all: nothing (the edge of the block, the block that follows)
 * may cover a part of it. Empty when it is so.
 */
function cutLines(page: Page) {
  return page.locator("main [data-in-attesa]").evaluateAll(
    (blocks, pending) =>
      blocks.flatMap((block) => {
        const walker = document.createTreeWalker(block, NodeFilter.SHOW_TEXT);
        const cut: string[] = [];
        for (let node = walker.nextNode(); node; node = walker.nextNode()) {
          if (node.textContent?.trim() !== pending) continue;
          // The hidden name read by screen readers is not drawn.
          const owner = node.parentElement!.getBoundingClientRect();
          if (owner.width <= 1) continue;
          const range = document.createRange();
          range.selectNodeContents(node);
          const seen = [...range.getClientRects()].flatMap((line) =>
            [line.top + 2, line.bottom - 2].map((y) =>
              block.contains(document.elementFromPoint(line.left + 2, y)),
            ),
          );
          const visible = seen.filter(Boolean).length;
          if (visible > 0 && visible < seen.length) {
            cut.push(`${visible} punti visibili su ${seen.length}`);
          }
        }
        return cut;
      }),
    PENDING,
  );
}

for (const scheme of ["light", "dark"] as const) {
  const suffix = scheme === "dark" ? "-scuro" : "";

  test.describe(`Calendario senza rete, tema ${scheme}`, () => {
    test.beforeEach(async ({ page }) => {
      await page.emulateMedia({ colorScheme: scheme });
    });

    for (const [name, path] of PAGES) {
      test(`${name}: impegno in attesa`, async ({ page, baseURL }) => {
        await withSchool(async (nest) => {
          await openCalendar(page, baseURL, nest, path);
          await goOfflineWith(page, nest, [MINIBASKET]);
          if (isPhone(page)) {
            await expect(page.getByText(NOTICE)).toBeVisible();
          } else {
            await expect(page.getByText(NOTICE)).toHaveCount(0);
            await failedReadingShown(page);
          }
          const queued = page
            .getByText(QUEUED_TITLE, { exact: true })
            .filter({ visible: true })
            .first();
          await expect(queued).toBeVisible();
          // The grid of the Day scrolls by itself: the waiting block in sight.
          if (name === "giorno" && isPhone(page)) {
            await queued.evaluate((el) =>
              el.scrollIntoView({ block: "center" }),
            );
          }
          await shoot(page, `${name}${suffix}.png`);
        });
      });
    }

    test("settimana nella scheda del browser: senza coda", async ({
      page,
      baseURL,
    }) => {
      test.skip(!isPhone(page), "l'avviso bordato è solo del telefono");
      await withSchool(async (nest) => {
        await openCalendar(page, baseURL, nest, WEEK_PATH, false);
        await goOfflineWith(page, nest, []);
        await expect(page.getByText(NOTICE_NO_QUEUE)).toBeVisible();
        await shoot(page, `senza-coda${suffix}.png`);
      });
    });

    for (const [name, path] of PAGES.slice(0, 2)) {
      test(`${name}: blocco di due ore con titolo lungo`, async ({
        page,
        baseURL,
      }) => {
        await withSchool(async (nest) => {
          await openCalendar(page, baseURL, nest, path);
          await goOfflineWith(page, nest, TWO_HOURS);
          if (!isPhone(page)) await failedReadingShown(page);
          await page.evaluate(() => document.fonts.ready);
          await shoot(page, `${name}-due-ore${suffix}.png`);
        });
      });
    }
  });
}

// Two hours exactly, a title of 100 characters (the longest) and another event
// right after.
for (const [name, path, lens] of [
  ["settimana", WEEK_PATH, "io"],
  ["giorno per persone", DAY_PATH, "nest"],
] as const) {
  test(`computer, ${name}: la riga «In attesa» non è mai tagliata a metà`, async ({
    page,
    baseURL,
  }) => {
    test.skip(isPhone(page), "blocchi del computer");
    await withSchool(async (nest) => {
      await page.addInitScript((value) => {
        window.sessionStorage.setItem("familynest.lens", value);
      }, lens);
      await openCalendar(page, baseURL, nest, path);
      await goOfflineWith(page, nest, [
        {
          title: `${LONG_TITLE} con la zia Carla e il cane Bobi`,
          from: "10:00",
          to: "12:00",
        },
        { title: "Pranzo", from: "12:00", to: "13:00" },
      ]);
      await expect(page.locator("main [data-in-attesa]")).toHaveCount(2);
      const cut: string[] = [];
      for (const width of [900, 1024, 1280, 1440]) {
        await page.setViewportSize({ width, height: 800 });
        await page.evaluate(() => document.fonts.ready);
        cut.push(...(await cutLines(page)).map((line) => `${width}: ${line}`));
      }
      expect(cut).toEqual([]);
    });
  });
}
