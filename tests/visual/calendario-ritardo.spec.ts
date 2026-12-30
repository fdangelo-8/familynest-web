import { expect, type Page } from "@playwright/test";
import {
  throwawayConfigured,
  throwawaySkipReason,
} from "../fixtures/throwaway-user";
import {
  DAY_PATH,
  LATE_GOOGLE,
  LATE_ICLOUD,
  LIST,
  openAt,
  STUCK_OUTLOOK,
  test,
  WEEK_PATH,
} from "./calendario-ritardo-helpers";

// Rows «in ritardo» of the linked calendars (#1113), at 390 and 1280 px
// (projects), light and dark: the position in the page (whole window) and the
// rows themselves (element, tight tolerance).
// The references are generated in the CI container (workflow visual-baseline).

test.use({ locale: "it-IT", timezoneId: "Europe/Rome" });

test.beforeEach(() => {
  test.skip(!throwawayConfigured(), throwawaySkipReason);
  test.setTimeout(150_000);
});

const list = (page: Page) => page.getByRole("list", { name: LIST });

async function ready(page: Page, rows: number) {
  await expect(list(page).getByRole("listitem")).toHaveCount(rows);
  await expect(page.locator('[aria-busy="true"]')).toHaveCount(0);
  await page.evaluate(() => document.fonts.ready);
  await page.mouse.move(0, 0);
}

async function shoot(page: Page, name: string, rows: number) {
  await ready(page, rows);
  await expect(page).toHaveScreenshot(`${name}.png`);
  await expect(list(page)).toHaveScreenshot(`${name}-righe.png`, {
    // tolleranza: #1113 più stretta di quella comune, le righe sono piccole
    maxDiffPixels: 10,
  });
}

const desktop = (name: string) => name === "desktop";

// §2 of the specification: the first line of the text is centred on the icon,
// at 100% and with the text at 200%. The offsets that do it are 2 px above the
// text at 100% and 8 px above the icon at 200%.
for (const [size, expected] of [
  ["100%", { textPadding: 2, iconMargin: 0 }],
  ["200%", { textPadding: 0, iconMargin: 8 }],
] as const) {
  test(`§2: icona e prima riga allineate, testo al ${size}`, async ({
    page,
    baseURL,
    delays,
  }, info) => {
    await delays.state("one");
    await openAt(page, baseURL, delays.nest, {
      who: "Laura",
      path: DAY_PATH,
    });
    await ready(page, 1);
    await page.addStyleTag({ content: `html { font-size: ${size}; }` });
    const measured = await list(page).evaluate((ul) => {
      const svg = ul.querySelector("svg")!;
      const icon = svg.getBoundingClientRect();
      const text = ul.querySelector(".ritardi-calendari__testo")!;
      const style = getComputedStyle(text);
      const firstLine =
        text.getBoundingClientRect().y +
        parseFloat(style.paddingTop) +
        parseFloat(style.lineHeight) / 2;
      return {
        offset: firstLine - (icon.y + icon.height / 2),
        textPadding: parseFloat(style.paddingTop),
        iconMargin: parseFloat(getComputedStyle(svg).marginTop),
        rowHeight: ul
          .querySelector(".ritardi-calendari__riga")!
          .getBoundingClientRect().height,
      };
    });
    expect(Math.abs(measured.offset)).toBeLessThanOrEqual(0.5);
    expect(measured.textPadding).toBe(expected.textPadding);
    expect(measured.iconMargin).toBe(expected.iconMargin);
    // Two lines of text at 390 px, one from 900 px
    if (size === "100%") {
      expect(measured.rowHeight).toBe(desktop(info.project.name) ? 48 : 68);
    }
  });
}

for (const scheme of ["light", "dark"] as const) {
  const suffix = scheme === "dark" ? "-scuro" : "";

  test(`settimana, una riga${suffix}`, async ({
    page,
    baseURL,
    delays,
  }, info) => {
    await delays.state("one");
    await openAt(page, baseURL, delays.nest, {
      who: "Laura",
      path: WEEK_PATH,
      scheme,
      // From 900 px: the week with the hours
      lens: desktop(info.project.name) ? "io" : undefined,
    });
    await expect(list(page)).toHaveText(LATE_GOOGLE);
    await shoot(page, `settimana-una${suffix}`, 1);
  });

  test(`giorno, riga iCloud${suffix}`, async ({ page, baseURL, delays }) => {
    await delays.state("icloud");
    await openAt(page, baseURL, delays.nest, {
      who: "Laura",
      path: DAY_PATH,
      scheme,
    });
    await expect(list(page)).toHaveText(LATE_ICLOUD);
    await ready(page, 1);
    await expect(list(page)).toHaveScreenshot(`icloud${suffix}-riga.png`, {
      // tolleranza: #1113 più stretta di quella comune, l'icona è di pochi pixel
      maxDiffPixels: 10,
    });
  });

  test(`settimana a corsie, due righe${suffix}`, async ({
    page,
    baseURL,
    delays,
  }, info) => {
    await delays.state("two");
    await openAt(page, baseURL, delays.nest, {
      who: "Marco",
      path: WEEK_PATH,
      scheme,
      lens: desktop(info.project.name) ? "nest" : undefined,
    });
    if (!desktop(info.project.name)) {
      await page.getByRole("button", { name: "Vedi a corsie" }).click();
    }
    await expect(page.getByRole("table")).toBeVisible();
    await expect(list(page).getByRole("listitem")).toHaveText([
      STUCK_OUTLOOK,
      LATE_GOOGLE,
    ]);
    await shoot(page, `corsie-due${suffix}`, 2);
  });

  test(`giorno, due righe${suffix}`, async ({ page, baseURL, delays }) => {
    await delays.state("two");
    await openAt(page, baseURL, delays.nest, {
      who: "Marco",
      path: DAY_PATH,
      scheme,
      // From 900 px «Io» (the default) shows only one's own rows
      lens: "nest",
    });
    await expect(list(page).getByRole("listitem")).toHaveText([
      STUCK_OUTLOOK,
      LATE_GOOGLE,
    ]);
    await shoot(page, `giorno-due${suffix}`, 2);
  });

  test(`riga con il fuoco${suffix}`, async ({ page, baseURL, delays }) => {
    await delays.state("one");
    await openAt(page, baseURL, delays.nest, {
      who: "Laura",
      path: DAY_PATH,
      scheme,
    });
    await ready(page, 1);
    const link = list(page).getByRole("link", { name: LATE_GOOGLE });
    // The keyboard modality makes `:focus-visible` apply.
    await page.keyboard.press("Shift");
    await link.focus();
    await expect(link).toBeFocused();
    const box = (await link.boundingBox())!;
    await expect(page).toHaveScreenshot(`riga-fuoco${suffix}.png`, {
      clip: {
        x: box.x - 8,
        y: box.y - 8,
        width: box.width + 16,
        height: box.height + 16,
      },
      // tolleranza: #1113 più stretta di quella comune, l'anello è sottile
      maxDiffPixels: 10,
    });
  });
}
