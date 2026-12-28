import { expect, test, type Page } from "@playwright/test";
import { waitForAnimationsToEnd } from "../fixtures/animations";
import { withFigli } from "../fixtures/figlio";
import { holdNavigation } from "../fixtures/held-navigation";
import { openAs, withAlone } from "../fixtures/nest-a13";
import {
  throwawayConfigured,
  throwawaySkipReason,
} from "../fixtures/throwaway-user";

// #1132: in the computer bar the field «Cerca» stays on one line (the key «/»
// next to the word) also when it is squeezed to its minimum. The bar exists
// only from 900 px, so these tests set their own viewport and run in the
// desktop project only. CA-5 is covered for the loading state: a failed read of
// «Il tuo Nest» happens on the server and the browser cannot force it.

test.use({ locale: "it-IT", timezoneId: "Europe/Rome" });

test.beforeEach(({ page }, testInfo) => {
  void page;
  test.skip(
    testInfo.project.name !== "desktop",
    "la barra in alto esiste solo da 900 px: le larghezze le imposta il test",
  );
  test.skip(!throwawayConfigured(), throwawaySkipReason);
});

const WIDTHS = [900, 960, 1023, 1024, 1100] as const;
/** Above 1100 px nothing changes: the key must stay on the line there too. */
const WIDE = [1101, 1280, 1440] as const;

const bar = (page: Page) => page.getByTestId("barra-alto");
const field = (page: Page) => bar(page).locator(".campo-cerca-barra");

async function settle(page: Page) {
  await expect(field(page)).toBeVisible();
  await page.evaluate(() => document.fonts.ready);
  await waitForAnimationsToEnd(page);
}

async function open(page: Page, path: string, width: number) {
  await page.setViewportSize({ width, height: 800 });
  await page.goto(path);
  await expect(page.locator("main").first()).toBeVisible();
  await expect(page.locator(".skeleton")).toHaveCount(0);
  await settle(page);
}

function measure(page: Page) {
  return field(page).evaluate((el) => {
    const rect = (node: Element) => node.getBoundingClientRect();
    const box = rect(el);
    const text = el.querySelector(".campo-cerca-barra__testo")!;
    const key = el.querySelector("kbd")!;
    const icon = el.querySelector(".icona")!;
    const range = document.createRange();
    range.selectNodeContents(text);
    const middle = (r: DOMRect) => (r.top + r.bottom) / 2;
    const inside = (r: DOMRect) =>
      r.left >= box.left - 0.5 &&
      r.right <= box.right + 0.5 &&
      r.top >= box.top - 0.5 &&
      r.bottom <= box.bottom + 0.5;
    const root = document.documentElement;
    return {
      offset: Math.abs(
        middle(rect(key)) - middle(range.getBoundingClientRect()),
      ),
      keyVisible: rect(key).width > 0,
      wordLines: range.getClientRects().length,
      width: box.width,
      height: box.height,
      paddingLeft: getComputedStyle(el).paddingLeft,
      outside: [
        ["lente", rect(icon)],
        ["Cerca", range.getBoundingClientRect()],
        ["tasto", rect(key)],
      ]
        .filter(([, r]) => !inside(r as DOMRect))
        .map(([name]) => name),
      sideScroll: root.scrollWidth - root.clientWidth,
    };
  });
}

/** CA-1 and CA-2 on the page as it is now. */
async function expectOneLine(page: Page, label: string, height: number) {
  const m = await measure(page);
  expect.soft(m.keyVisible, `${label}: tasto visibile`).toBe(true);
  expect.soft(m.offset, `${label}: tasto e «Cerca»`).toBeLessThanOrEqual(2);
  expect.soft(m.wordLines, `${label}: «Cerca» intera`).toBe(1);
  expect.soft(Math.abs(m.height - height), `${label}: altezza`).toBeLessThan(1);
  expect.soft(m.width, `${label}: larghezza`).toBeGreaterThanOrEqual(119.5);
  expect.soft(m.outside, `${label}: fuori dal campo`).toEqual([]);
  expect.soft(m.sideScroll, `${label}: scorrimento laterale`).toBe(0);
}

/** Every width, against the height of the field at 1280 px. */
async function expectAllWidths(page: Page, path: string) {
  await open(page, path, 1280);
  const { height, paddingLeft } = await measure(page);
  // CA-7: at 1280 px the field keeps its side padding
  expect(paddingLeft).toBe("12px");
  for (const width of [...WIDTHS, ...WIDE]) {
    await open(page, path, width);
    await expectOneLine(page, `${path} a ${width}`, height);
  }
}

test("CA-1 CA-2 CA-3 CA-7: su /nest, /oggi e /calendario il tasto «/» sta sulla riga di «Cerca»", async ({
  page,
  baseURL,
}) => {
  test.slow();
  await withFigli(async (ctx) => {
    await ctx.nest.signIn(page, baseURL, "Ugo");
    for (const path of ["/nest", "/oggi", "/calendario"]) {
      await expectAllWidths(page, path);
    }
  });
});

test("CA-4: con un Nest senza altri membri su /nest il campo resta su una riga", async ({
  page,
  baseURL,
}) => {
  await withAlone(async (elena) => {
    await openAs(page, elena, baseURL);
    await expectAllWidths(page, "/nest");
  });
});

test("CA-5: a 900 px, mentre «Il tuo Nest» carica, il campo resta su una riga", async ({
  page,
  baseURL,
}) => {
  await withAlone(async (elena) => {
    await page.setViewportSize({ width: 900, height: 800 });
    await elena.signInContext(page.context(), baseURL as string);
    const { release, clickWhenReady } = await holdNavigation(
      page,
      /\/nest\?_rsc=/,
    );
    try {
      await page.goto("/oggi");
      await settle(page);
      const { height } = await measure(page);
      await clickWhenReady(
        page
          .getByTestId("barra-laterale")
          .getByRole("link", { name: /Il tuo Nest/ }),
      );
      await expect(page.getByText("Caricamento in corso")).toBeAttached();
      await settle(page);
      await expectOneLine(page, "/nest in caricamento", height);
    } finally {
      release();
    }
  });
});

test("CA-6: con il testo al 200% a 900 px «Cerca» resta intera, tasto e lente dentro il campo", async ({
  page,
  baseURL,
}) => {
  await withAlone(async (elena) => {
    await openAs(page, elena, baseURL);
    const cdp = await page.context().newCDPSession(page);
    await cdp.send("Page.setFontSizes", { fontSizes: { standard: 32 } });
    await open(page, "/nest", 900);
    await expect(page.locator("html")).toHaveCSS("font-size", "32px");
    const m = await measure(page);
    expect(m.wordLines).toBe(1);
    expect(m.outside).toEqual([]);
    expect(m.sideScroll).toBe(0);
  });
});

test("CA-8: un tocco sul tasto «/» disegnato nel campo apre la ricerca", async ({
  page,
  baseURL,
}) => {
  await withAlone(async (elena) => {
    await openAs(page, elena, baseURL);
    await open(page, "/nest", 900);
    await field(page).locator("kbd").click();
    await expect(page).toHaveURL(/\/ricerca/);
  });
});
