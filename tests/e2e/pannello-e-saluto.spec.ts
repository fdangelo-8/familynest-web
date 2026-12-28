import type { Locator, Page } from "@playwright/test";
import {
  GOOGLE,
  createNestEvent,
  linkInBackground,
  needsFake,
  today,
  waitHydrated,
  withLinker,
} from "../fixtures/calendari-collegati";
import { listPath, seedList, T_I1 } from "../fixtures/desideri";
import { withFigli } from "../fixtures/figlio";
import {
  buttonOf,
  detailPath,
  failRequests,
  fieldOf,
  openForm,
  pressSave,
} from "../fixtures/impegni";
import { ev, expect, open, T, test, type CasaNest } from "../fixtures/oggi";
import {
  throwawayConfigured,
  throwawaySkipReason,
} from "../fixtures/throwaway-user";

// #1081 (PR #1126): panel of the computer, greeting of Oggi, top bar at 200%
// and the «Riprova» of «anche su». The measures are read on the running app;
// every test builds its own throwaway Nest. The issue has five numbered
// points and no CA codes: the test names carry the point.

test.use({ locale: "it-IT", timezoneId: "Europe/Rome" });

const panel = (page: Page) => page.locator(".pannello");
const eventPanel = (page: Page) => page.getByTestId("impegno-pannello");
const row = (page: Page, name: string) =>
  page.locator("#contenuto a.riga-impegno").filter({ hasText: name });
const address = (id: string) => `/oggi?impegno=${id}&giorno-impegno=${T}`;
const close = (page: Page) =>
  panel(page).getByRole("button", { name: "Chiudi", exact: true });

const desktopOnly = () =>
  test.skip(
    test.info().project.name !== "desktop",
    "esiste solo sul computer: le finestre le imposta il test",
  );

const swim = (casa: CasaNest) =>
  ev(casa, "Marco", {
    title: "Nuoto Sofia",
    from: "18:00",
    to: "19:00",
    members: ["Sofia"],
    place: "Piscina comunale",
  });

/** Computed values of an element, by CSS property name. */
const styles = (target: Locator, names: string[]) =>
  target.evaluate((el, keys) => {
    const computed = getComputedStyle(el);
    return Object.fromEntries(
      keys.map((key) => [key, computed.getPropertyValue(key)]),
    );
  }, names);

/** Distances of the parts of the panel, in whole px. */
const panelMeasures = (page: Page) =>
  panel(page).evaluate((root) => {
    const q = (s: string) => root.querySelector(s);
    const r = (s: string) => q(s)!.getBoundingClientRect();
    const head = r(".pannello__testata");
    const body = r(".pannello__corpo");
    const out: Record<string, number> = {
      headLeft: Math.round(r(".pannello__titolo").left - head.left),
      headRight: Math.round(
        head.right - r(".pannello__testata button svg").right,
      ),
    };
    if (q(".pannello__sottotitolo")) {
      const line = r(".pannello__sottotitolo");
      out.lineBelowHead = Math.round(line.top - head.bottom);
      out.bodyLeft = Math.round(line.left - body.left);
      out.bodyRight = Math.round(body.right - line.right);
    }
    if (q(".pannello__piede")) {
      const foot = r(".pannello__piede");
      const buttons = [...root.querySelectorAll(".pannello__piede button")];
      out.footLeft = Math.round(
        buttons[0]!.getBoundingClientRect().left - foot.left,
      );
      out.footRight = Math.round(
        foot.right - buttons.at(-1)!.getBoundingClientRect().right,
      );
    }
    return out;
  });

async function expectDayLine(line: Locator) {
  await expect(line).toBeVisible();
  expect(
    await styles(line, [
      "font-size",
      "line-height",
      "font-weight",
      "margin-top",
    ]),
  ).toEqual({
    "font-size": "17px",
    "line-height": "25px",
    "font-weight": "400",
    "margin-top": "0px",
  });
}

/** The head has no line under it: no shadow and no border. */
async function expectNoLineUnderHead(page: Page) {
  expect(
    await styles(panel(page).locator(".pannello__testata"), [
      "box-shadow",
      "border-bottom-width",
    ]),
  ).toEqual({ "box-shadow": "none", "border-bottom-width": "0px" });
}

async function expectBareClose(page: Page, size: number) {
  await page.mouse.move(0, 0);
  await expect(close(page)).toHaveClass(/btn-icona--nudo/);
  await expect(close(page)).toHaveCSS("background-color", "rgba(0, 0, 0, 0)");
  await expect(close(page)).toHaveCSS("box-shadow", "none");
  await expect(close(page)).toHaveCSS("border-top-width", "0px");
  const box = (await close(page).boundingBox())!;
  expect([box.width, box.height]).toEqual([size, size]);
}

/** Tab until «Chiudi» has the focus: the panel is the last stop of the page. */
async function tabToClose(page: Page) {
  for (let i = 0; i < 80; i++) {
    await page.keyboard.press("Tab");
    if (await close(page).evaluate((el) => el === document.activeElement)) {
      return;
    }
  }
  throw new Error("«Chiudi» non raggiunto con Tab");
}

test.describe("pannello di un impegno", () => {
  test.use({ viewport: { width: 1280, height: 800 } });

  test("#1081 punto 1 e 2: riga del giorno 17/25 a 8 px, niente filo sotto la testata, «Chiudi» nudo e rientro di 24 px", async ({
    page,
    baseURL,
    casa,
  }) => {
    desktopOnly();
    await swim(casa);
    await open(page, baseURL, casa, "Marco", { lens: "nest" });
    await row(page, "Nuoto Sofia").click();
    await expect(
      eventPanel(page).getByTestId("impegno-riga-dove"),
    ).toBeVisible();

    for (const [width, height] of [
      [1280, 800],
      [1024, 768],
    ] as const) {
      await page.setViewportSize({ width, height });
      const line = eventPanel(page).locator(".pannello__sottotitolo");
      await expect(line).toHaveText(/^Oggi, martedì \d+ \S+$/);
      await expectDayLine(line);
      await expectNoLineUnderHead(page);
      await expectBareClose(page, 40);
      await expect
        .poll(() => panelMeasures(page), { message: `a ${width}` })
        .toEqual({
          headLeft: 24,
          headRight: 24,
          lineBelowHead: 8,
          bodyLeft: 24,
          bodyRight: 24,
          footLeft: 24,
          footRight: 24,
        });
    }
  });

  test("#1081 punto 2: «Chiudi» si raggiunge con Tab, ha l'anello del fuoco, e Invio o Esc chiudono riportando il fuoco sulla riga", async ({
    page,
    baseURL,
    casa,
  }) => {
    desktopOnly();
    await swim(casa);
    await open(page, baseURL, casa, "Marco", { lens: "nest" });
    const opener = row(page, "Nuoto Sofia");

    await opener.focus();
    await page.keyboard.press("Enter");
    await expect(
      eventPanel(page).getByTestId("impegno-riga-dove"),
    ).toBeVisible();
    await tabToClose(page);
    await expect(close(page)).not.toHaveCSS("outline-style", "none");
    await page.keyboard.press("Enter");
    await expect(panel(page)).toHaveCount(0);
    await expect(opener).toBeFocused();

    await page.keyboard.press("Enter");
    await expect(
      eventPanel(page).getByTestId("impegno-riga-dove"),
    ).toBeVisible();
    await tabToClose(page);
    await page.keyboard.press("Escape");
    await expect(panel(page)).toHaveCount(0);
    await expect(opener).toBeFocused();
  });

  test("#1081 punto 1: l'«Occupato» di un altro adulto ha la stessa riga del giorno a 8 px", async ({
    page,
    baseURL,
    bianchi,
  }) => {
    desktopOnly();
    const id = await ev(bianchi, "Paolo", {
      title: "Visita riservata",
      from: "18:00",
      to: "19:00",
      visibility: "busy",
    });
    await open(page, baseURL, bianchi, "Giulia", { path: address(id) });
    const line = eventPanel(page).locator(".pannello__sottotitolo");
    await expectDayLine(line);
    await expect
      .poll(async () => (await panelMeasures(page)).lineBelowHead)
      .toBe(8);
    await expect(page.getByText("Visita riservata")).toHaveCount(0);
  });

  test("#1081 isolamento e stato vuoto: un altro Nest vede «non c'è più», senza riga del giorno, con il corpo a 20/24 e Esc che chiude", async ({
    page,
    baseURL,
    casa,
    bianchi,
  }) => {
    desktopOnly();
    const id = await swim(casa);
    await open(page, baseURL, bianchi, "Giulia", { path: address(id) });
    await expect(eventPanel(page)).toContainText("Questo impegno non c'è più");
    await expect(page.getByText("Nuoto Sofia")).toHaveCount(0);
    await expect(page.getByText("Piscina comunale")).toHaveCount(0);
    await expect(panel(page).locator(".pannello__sottotitolo")).toHaveCount(0);
    const body = panel(page).locator(".pannello__corpo");
    await expect(body).toHaveCSS("padding-top", "20px");
    await expect(body).toHaveCSS("padding-left", "24px");
    await expectNoLineUnderHead(page);
    await expectBareClose(page, 40);
    await page.keyboard.press("Escape");
    await expect(panel(page)).toHaveCount(0);
    await expect(page).toHaveURL(/\/oggi$/);
  });
});

test.describe("pannello con il dito", () => {
  test.use({ viewport: { width: 1280, height: 800 }, hasTouch: true });

  test("#1081 punto 2: con il dito «Chiudi» nudo è 44 px e l'icona resta a 24 dal bordo", async ({
    page,
    baseURL,
    casa,
  }) => {
    desktopOnly();
    const id = await swim(casa);
    await open(page, baseURL, casa, "Marco", { path: address(id) });
    await expect(page.locator("html")).toHaveAttribute("data-gesto", "tocco");
    await expect(
      eventPanel(page).getByTestId("impegno-riga-dove"),
    ).toBeVisible();
    await expectBareClose(page, 44);
    await expect
      .poll(async () => (await panelMeasures(page)).headRight)
      .toBe(24);
  });
});

test.describe("pannello di un'idea", () => {
  test.use({ viewport: { width: 1280, height: 800 } });

  test("#1081 punto 1 e 2: «per chi è» è 17/25 a 8 px, rientro di 24 e Esc riporta il fuoco sulla riga dell'idea", async ({
    page,
    baseURL,
  }) => {
    desktopOnly();
    test.skip(!throwawayConfigured(), throwawaySkipReason);
    await withFigli(async (ctx) => {
      await seedList(ctx);
      await ctx.nest.signIn(page, baseURL, "Ugo");
      await page.goto(listPath(ctx.mia));
      const opener = page.getByRole("link", { name: T_I1 }).first();
      await waitHydrated(opener);
      await opener.focus();
      await page.keyboard.press("Enter");
      const line = panel(page).locator(".pannello__sottotitolo");
      await expect(line).toContainText("Mia");
      await expectDayLine(line);
      await expectNoLineUnderHead(page);
      await expectBareClose(page, 40);
      await expect
        .poll(async () => {
          const m = await panelMeasures(page);
          return [m.headLeft, m.headRight, m.lineBelowHead, m.bodyLeft];
        })
        .toEqual([24, 24, 8, 24]);
      await page.keyboard.press("Escape");
      await expect(panel(page)).toHaveCount(0);
      await expect(opener).toBeFocused();
    });
  });
});

test.describe("saluto di Oggi", () => {
  const greeting = (page: Page) => page.getByRole("heading", { level: 1 });
  const read = (page: Page) =>
    styles(greeting(page), [
      "font-size",
      "line-height",
      "font-weight",
      "letter-spacing",
    ]);
  const expectBig = async (page: Page, label: string) => {
    await expect(greeting(page), label).toHaveCSS("font-size", "34px");
    const s = await read(page);
    expect(s["line-height"], label).toBe("40px");
    expect(s["font-weight"], label).toBe("400");
    expect(parseFloat(s["letter-spacing"]!), label).toBeCloseTo(-0.6, 1);
    await expect(greeting(page).locator("b")).toHaveCSS("font-weight", "700");
  };

  test("#1081 punto 3: da 900 px (alta almeno 600) il saluto è 34/40 a −0,6 px, con e senza pannello", async ({
    page,
    baseURL,
    casa,
  }) => {
    desktopOnly();
    await swim(casa);
    await page.setViewportSize({ width: 900, height: 700 });
    await open(page, baseURL, casa, "Marco", { lens: "nest" });
    await expectBig(page, "a 900");
    for (const width of [1280, 1440]) {
      await page.setViewportSize({ width, height: 800 });
      await expectBig(page, `a ${width}`);
    }
    await page.setViewportSize({ width: 1280, height: 800 });
    await row(page, "Nuoto Sofia").click();
    await expect(panel(page)).toBeVisible();
    await expectBig(page, "con il pannello");
  });

  test("#1081 punto 3: sotto 900 px, o sotto 600 di altezza, il saluto resta quello del telefono", async ({
    page,
    baseURL,
    casa,
  }) => {
    desktopOnly();
    await page.setViewportSize({ width: 899, height: 800 });
    await open(page, baseURL, casa, "Marco");
    for (const [width, height] of [
      [899, 800],
      [390, 844],
      [1024, 590],
    ] as const) {
      await page.setViewportSize({ width, height });
      await expect(greeting(page)).toBeVisible();
      await expect(greeting(page), `${width}x${height}`).not.toHaveCSS(
        "font-size",
        "34px",
      );
    }
  });
});

test.describe("barra in alto", () => {
  const bar = (page: Page) => page.getByTestId("barra-alto");

  async function textAt200(page: Page) {
    const cdp = await page.context().newCDPSession(page);
    await cdp.send("Page.setFontSizes", { fontSizes: { standard: 32 } });
  }

  /** 12 px above and below, and «Cerca» does not come closer to the edges. */
  async function expectAir(page: Page, label: string) {
    await expect(page.locator("html")).toHaveCSS("font-size", "32px");
    await expect(bar(page), label).toHaveCSS("padding-top", "12px");
    await expect(bar(page), label).toHaveCSS("padding-bottom", "12px");
    await page.evaluate(() => document.fonts.ready);
    await expect
      .poll(
        () =>
          bar(page).evaluate((el) => {
            const b = el.getBoundingClientRect();
            const s = el
              .querySelector(".campo-cerca-barra")!
              .getBoundingClientRect();
            return Math.floor(
              Math.min(s.top - b.top, b.bottom - s.bottom) + 0.5,
            );
          }),
        { message: `${label}: aria intorno a «Cerca»` },
      )
      .toBeGreaterThanOrEqual(12);
  }

  test("#1081 punto 4: al 200% la barra di Oggi ha 12 px sopra e sotto, anche con il pannello aperto", async ({
    page,
    baseURL,
    casa,
  }) => {
    desktopOnly();
    const id = await swim(casa);
    await textAt200(page);
    await page.setViewportSize({ width: 1024, height: 800 });
    await open(page, baseURL, casa, "Marco", { lens: "nest" });
    for (const width of [960, 1024, 1280]) {
      await page.setViewportSize({ width, height: 800 });
      await expectAir(page, `/oggi a ${width}`);
    }
    await page.clock.resume();
    for (const width of [1024, 1100]) {
      await page.setViewportSize({ width, height: 800 });
      await page.goto(address(id));
      await expect(eventPanel(page)).toBeVisible();
      await expectAir(page, `/oggi con il pannello a ${width}`);
    }
  });

  test("#1081 punto 4: al 200% la barra di una lista desideri, con e senza idea aperta, ha 12 px sopra e sotto", async ({
    page,
    baseURL,
  }) => {
    desktopOnly();
    test.skip(!throwawayConfigured(), throwawaySkipReason);
    test.slow();
    await withFigli(async (ctx) => {
      const { ids } = await seedList(ctx);
      await ctx.nest.signIn(page, baseURL, "Ugo");
      await textAt200(page);
      for (const path of [
        listPath(ctx.mia),
        `${listPath(ctx.mia)}/${ids.I1}`,
      ]) {
        for (const width of [960, 1024, 1280]) {
          await page.setViewportSize({ width, height: 800 });
          await page.goto(path);
          await expect(page.getByText(T_I1).first()).toBeVisible();
          await expectAir(page, `${path} a ${width}`);
        }
      }
    });
  });

  test("#1081 punto 4: al 100% la barra su una riga resta alta 72 px", async ({
    page,
    baseURL,
    casa,
  }) => {
    desktopOnly();
    await page.setViewportSize({ width: 1280, height: 800 });
    await open(page, baseURL, casa, "Marco");
    await expect(bar(page)).toHaveCSS("padding-top", "12px");
    await expect
      .poll(async () => (await bar(page).boundingBox())!.height)
      .toBe(72);
  });
});

test.describe("«anche su»", () => {
  test.describe.configure({ timeout: 120_000 });

  test("#1081 punto 5: se «Anche su» non riesce, «Riprova» è un link, si usa da tastiera e manda l'impegno", async ({
    page,
    browser,
    baseURL,
  }) => {
    needsFake();
    await withLinker(baseURL, async (u) => {
      const title = "Nuoto Sofia";
      await u.prepare(GOOGLE);
      await linkInBackground(browser, u, "google");
      await createNestEvent(u, title, today(), [17, 0], [18, 0]);
      const id = (await u.events(title))[0]!.id;
      await u.signIn(page);
      await page.goto(detailPath(id));
      await waitHydrated(page.getByRole("heading", { level: 1 }));
      const dialog = await openForm(page);
      await fieldOf(dialog, "Titolo").fill(`${title} 2`);
      await dialog
        .getByRole("switch", { name: "Anche su Google", exact: true })
        .click();
      const route = /\/rest\/v1\/rpc\/set_event_also_on(\?|$)/;
      await failRequests(page, route);
      await pressSave(page);

      const notice = page.getByTestId("anche-su-errore");
      const retry = buttonOf(notice, "Riprova");
      await expect(retry).toHaveClass(/\bbtn-link\b/);
      await expect(retry).not.toHaveClass(/btn-tenue/);
      await expect(retry).toHaveCSS("text-decoration-line", "underline");
      await expect(retry).toHaveCSS("background-color", "rgba(0, 0, 0, 0)");
      await expect(retry).toHaveCSS("box-shadow", "none");
      expect((await retry.boundingBox())!.height).toBeGreaterThanOrEqual(44);

      // Still failing: the notice and its link stay
      await retry.click();
      await expect(retry).not.toHaveAttribute("aria-busy", "true");
      await expect(notice).toBeVisible();

      await page.unroute(route);
      await retry.focus();
      await page.keyboard.press("Enter");
      await expect(notice).toHaveCount(0);
      await u.fake.outbox();
      await expect
        .poll(async () =>
          (await u.fake.log(u.user.id)).filter(
            (entry) =>
              entry.action === "create" && entry.title === `${title} 2`,
          ),
        )
        .toHaveLength(1);
    });
  });
});
