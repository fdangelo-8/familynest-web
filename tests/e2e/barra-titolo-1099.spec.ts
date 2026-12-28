import AxeBuilder from "@axe-core/playwright";
import { expect, test, type CDPSession, type Page } from "@playwright/test";
import { waitForAnimationsToEnd } from "../fixtures/animations";
import { listPath, seedList } from "../fixtures/desideri";
import {
  childPath,
  NOT_FOUND,
  withAltraCasa,
  withFigli,
  type FigliCtx,
} from "../fixtures/figlio";
import {
  throwawayConfigured,
  throwawaySkipReason,
} from "../fixtures/throwaway-user";

// #1099 (PR #1120): the title of the computer bar with text at 200%. The bar
// exists only from 900 px, so these tests set their own viewport and run in the
// desktop project only. Text at 200% as in the other tests: CDP
// Page.setFontSizes (standard 32) before the navigation. CA-10 (no visual
// reference changes at 100%) is checked by the full visual suite.

test.use({ locale: "it-IT", timezoneId: "Europe/Rome" });

test.beforeEach(({ page }, testInfo) => {
  void page;
  test.skip(
    testInfo.project.name !== "desktop",
    "la barra in alto esiste solo da 900 px: le larghezze le imposta il test",
  );
  test.skip(!throwawayConfigured(), throwawaySkipReason);
});

const WIDTHS = [960, 1024, 1100, 1280] as const;
const LISTS_TITLE = "Liste dei desideri";

// ------------------------------------------------------------------- helpers

const sessions = new WeakMap<Page, CDPSession>();

async function setText(page: Page, px: 16 | 32) {
  let cdp = sessions.get(page);
  if (!cdp) {
    cdp = await page.context().newCDPSession(page);
    sessions.set(page, cdp);
  }
  await cdp.send("Page.setFontSizes", { fontSizes: { standard: px } });
}

const bar = (page: Page) => page.getByTestId("barra-alto");

type Route = {
  path: string;
  title: string;
  /** Waits for the data of the page, so the bar has its final commands */
  ready: (page: Page, width: number) => Promise<void>;
};

async function barButtons(page: Page, width: number, names: string[]) {
  // From 1024 px the actions of the page are in the bar.
  if (width < 1024) return;
  for (const name of names) {
    await expect(
      bar(page).getByRole("button", { name, exact: true }),
    ).toBeVisible();
  }
}

const mainReady = async (page: Page) => {
  await expect(page.locator("main").first()).toBeVisible();
};

const ideasReady = async (page: Page) => {
  await expect(
    page.getByRole("button", { name: "Aggiungi un'idea per Mia" }).first(),
  ).toBeAttached();
};

const listReady = async (page: Page, width: number) => {
  await ideasReady(page);
  await barButtons(page, width, ["Condividi la lista", "Nuova idea"]);
};

/** The routes R of the issue. */
const routes = (ctx: FigliCtx): Route[] => [
  { path: "/liste-desideri", title: LISTS_TITLE, ready: listReady },
  { path: listPath(ctx.mia), title: LISTS_TITLE, ready: listReady },
  { path: childPath(ctx.mia), title: "Il tuo Nest", ready: mainReady },
  { path: "/nest", title: "Il tuo Nest", ready: mainReady },
  { path: "/oggi", title: "Oggi", ready: mainReady },
  { path: "/calendario", title: "Calendario", ready: mainReady },
  {
    path: "/calendari-collegati",
    title: "Calendari collegati",
    ready: mainReady,
  },
];

async function open(
  page: Page,
  route: Route,
  width: number,
  options: { text?: 16 | 32 } = {},
) {
  const text = options.text ?? 32;
  await setText(page, text);
  await page.setViewportSize({ width, height: 800 });
  await page.goto(route.path);
  await expect(
    bar(page).locator(".barra-alto__titolo:visible").first(),
  ).toHaveText(route.title);
  await route.ready(page, width);
  await expect(page.locator("main .skeleton")).toHaveCount(0);
  // The text is really enlarged (no vacuous pass)
  await expect(page.locator("html")).toHaveCSS("font-size", `${text}px`);
  await page.evaluate(() => document.fonts.ready);
  await waitForAnimationsToEnd(page);
}

/** Everything the criteria need, measured in one go. */
async function measure(page: Page) {
  return page.evaluate(() => {
    const barEl = document.querySelector<HTMLElement>(
      '[data-testid="barra-alto"]',
    )!;
    const visible = (el: Element) => {
      const r = el.getBoundingClientRect();
      return (
        r.width > 1 &&
        r.height > 1 &&
        getComputedStyle(el).visibility !== "hidden"
      );
    };
    const box = (el: Element) => {
      const r = el.getBoundingClientRect();
      return { left: r.left, right: r.right, top: r.top, bottom: r.bottom };
    };
    type Box = ReturnType<typeof box>;
    const overlaps = (a: Box, b: Box) =>
      Math.min(a.right, b.right) - Math.max(a.left, b.left) > 0.5 &&
      Math.min(a.bottom, b.bottom) - Math.max(a.top, b.top) > 0.5;
    const inside = (a: Box, b: Box) =>
      a.left >= b.left - 1 &&
      a.right <= b.right + 1 &&
      a.top >= b.top - 1 &&
      a.bottom <= b.bottom + 1;

    /** Words with the number of rectangles each takes, and their lines */
    const words = (root: Element) => {
      const out: {
        word: string;
        rects: DOMRect[];
        key: DOMRect | undefined;
      }[] = [];
      const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT);
      for (let node = walker.nextNode(); node; node = walker.nextNode()) {
        const parent = node.parentElement!;
        if (!visible(parent)) continue;
        for (const match of node.textContent!.matchAll(/\S+/g)) {
          const range = document.createRange();
          range.setStart(node, match.index);
          range.setEnd(node, match.index + match[0].length);
          out.push({
            word: match[0],
            rects: [...range.getClientRects()].filter((r) => r.width > 0),
            key: parent.closest("kbd")?.getBoundingClientRect(),
          });
        }
      }
      return out;
    };

    const title = [...barEl.querySelectorAll(".barra-alto__titolo")].find(
      visible,
    )!;
    const titleBox = box(title);
    const titleWords = words(title);
    const lines = new Set(
      titleWords.flatMap((w) => w.rects.map((r) => Math.round(r.top))),
    ).size;

    const elements = [...barEl.querySelectorAll("a[href], button")].filter(
      visible,
    );
    const commands = elements.map((el) => ({
      name: (el.getAttribute("aria-label") ?? el.textContent ?? "").trim(),
      box: box(el),
    }));

    const problems: string[] = [];
    for (const w of titleWords) {
      if (w.rects.length !== 1) problems.push(`parola spezzata: ${w.word}`);
      for (const r of w.rects) {
        if (!inside(r, titleBox)) problems.push(`titolo tagliato: ${w.word}`);
      }
    }
    if (!inside(titleBox, box(barEl))) problems.push("titolo fuori barra");

    elements.forEach((el, i) => {
      const { name, box: b } = commands[i]!;
      if (overlaps(titleBox, b)) problems.push(`titolo coperto da ${name}`);
      for (let j = i + 1; j < commands.length; j++) {
        if (overlaps(b, commands[j]!.box)) {
          problems.push(`${name} sopra ${commands[j]!.name}`);
        }
      }
      if (!inside(b, box(barEl))) problems.push(`${name} fuori dalla barra`);
      const hit = document.elementFromPoint(
        (b.left + b.right) / 2,
        (b.top + b.bottom) / 2,
      );
      if (!hit || !el.contains(hit)) problems.push(`${name} non cliccabile`);
      for (const w of words(el)) {
        if (w.rects.length !== 1) {
          problems.push(`${name}: parola spezzata ${w.word}`);
        }
        // A key hint (`kbd`) is a drawn box: the font's content area of «/»
        // is a few px taller than it, so the box is what must stay inside.
        for (const r of w.key ? [w.key] : w.rects) {
          if (!inside(r, b)) {
            const n = Math.round;
            problems.push(
              `${name}: testo tagliato ${w.word} (testo ${n(r.left)}-${n(r.right)} x ${n(r.top)}-${n(r.bottom)}, comando ${n(b.left)}-${n(b.right)} x ${n(b.top)}-${n(b.bottom)})`,
            );
          }
        }
      }
      // The bell's badge sticks out of the icon button by design: the check is
      // on the buttons with a written label (CA-5).
      const written = el.getAttribute("href") !== "/notifiche";
      if (written && el.scrollWidth > el.clientWidth + 1) {
        problems.push(`${name}: contenuto più largo del comando`);
      }
    });

    const root = document.documentElement;
    if (root.scrollWidth > root.clientWidth) {
      problems.push(
        `scorrimento laterale: ${root.scrollWidth} > ${root.clientWidth}`,
      );
    }

    const search = barEl.querySelector<HTMLElement>(".campo-cerca-barra")!;
    return {
      problems,
      lines,
      names: commands.map((c) => c.name),
      search: {
        visible: visible(search),
        width: search.getBoundingClientRect().width,
        minWidth: parseFloat(getComputedStyle(search).minWidth),
      },
    };
  });
}

/** CA-2, CA-3, CA-4: whole words, nothing covered, no sideways scrolling. */
async function expectSound(page: Page, label: string) {
  const m = await measure(page);
  expect.soft(m.problems, `${label} · ${m.names.join(" | ")}`).toEqual([]);
  // «Cerca» and the bell are always there
  expect.soft(m.search.visible, `${label}: «Cerca» visibile`).toBe(true);
  await expect
    .soft(bar(page).locator('a[href="/notifiche"]'), `${label}: campanella`)
    .toBeVisible();
  return m;
}

/** A Nest with the list of Mia, Ugo signed in. */
async function withList(
  page: Page,
  baseURL: string | undefined,
  body: (ctx: FigliCtx, ideaId: string) => Promise<void>,
) {
  await withFigli(async (ctx) => {
    const seeded = await seedList(ctx);
    await ctx.nest.signIn(page, baseURL, "Ugo");
    await body(ctx, seeded.ids.I1!);
  });
}

// --------------------------------------------------------------------- tests

for (const width of WIDTHS) {
  test(`CA-2 CA-3 CA-4: a ${width} px al 200% ogni rotta ha il titolo a parole intere, senza sovrapposizioni né scorrimento`, async ({
    page,
    baseURL,
  }) => {
    test.slow();
    await withList(page, baseURL, async (ctx) => {
      for (const route of routes(ctx)) {
        await open(page, route, width);
        await expectSound(page, `${route.path} a ${width}`);
      }
    });
  });
}

test("CA-1: a 1280 px al 200% «Liste dei desideri» ha parole intere e al massimo 3 righe", async ({
  page,
  baseURL,
}) => {
  await withList(page, baseURL, async (ctx) => {
    await open(page, routes(ctx)[0]!, 1280);
    const m = await expectSound(page, "/liste-desideri a 1280");
    expect(m.lines).toBeLessThanOrEqual(3);
  });
});

test("CA-5: nella lista di un figlio i comandi sono visibili, cliccabili, col testo intero e «Cerca» apre la ricerca", async ({
  page,
  baseURL,
}) => {
  test.slow();
  await withList(page, baseURL, async (ctx) => {
    const route = routes(ctx)[1]!;
    for (const width of [1280, 1100, 1024] as const) {
      await open(page, route, width);
      for (const command of [
        bar(page).getByRole("button", {
          name: "Condividi la lista",
          exact: true,
        }),
        bar(page).getByRole("link", { name: /Cerca/ }),
        bar(page).locator('a[href="/notifiche"]'),
        bar(page).getByRole("button", { name: "Nuova idea", exact: true }),
      ]) {
        await expect(command).toBeVisible();
        await command.click({ trial: true });
      }
      // elementFromPoint, cut text and split words of every command
      await expectSound(page, `${route.path} a ${width}`);
    }
    for (const width of [960, 1280] as const) {
      await open(page, route, width);
      await bar(page).getByRole("link", { name: /Cerca/ }).click();
      await expect(page).toHaveURL(/\/ricerca/);
    }
  });
});

test("CA-6: con il pannello di un'idea aperto al 200% la barra rispetta le stesse regole", async ({
  page,
  baseURL,
}) => {
  test.slow();
  await withList(page, baseURL, async (ctx, ideaId) => {
    const route: Route = {
      path: `${listPath(ctx.mia)}/${ideaId}`,
      title: LISTS_TITLE,
      ready: async (p, width) => {
        await expect(p.locator(".colonne-desideri--pannello")).toBeVisible();
        await barButtons(p, width, ["Condividi la lista", "Nuova idea"]);
      },
    };
    for (const width of WIDTHS) {
      await open(page, route, width);
      await expectSound(page, `pannello a ${width}`);
    }
    // The reviewer's note: at 100% the commands used to cover the title here
    for (const width of [960, 1024, 1180, 1280] as const) {
      await open(page, route, width, { text: 16 });
      await expectSound(page, `pannello al 100% a ${width}`);
    }
  });
});

test("CA-7: quando il titolo va a capo, «Cerca» è già al suo minimo", async ({
  page,
  baseURL,
}) => {
  test.slow();
  await withList(page, baseURL, async (ctx) => {
    let wrapped = 0;
    for (const width of WIDTHS) {
      for (const route of routes(ctx)) {
        await open(page, route, width);
        const m = await measure(page);
        if (m.lines < 2) continue;
        wrapped += 1;
        expect
          .soft(
            Math.abs(m.search.width - m.search.minWidth),
            `${route.path} a ${width}: «Cerca» ${m.search.width}, minimo ${m.search.minWidth}`,
          )
          .toBeLessThanOrEqual(0.5);
      }
    }
    // At least one title wraps, or the criterion has not been tried
    expect(wrapped).toBeGreaterThan(0);
  });
});

test("CA-8: stato vuoto, figlio senza idee: titolo intero e non coperto", async ({
  page,
  baseURL,
}) => {
  await withFigli(async (ctx) => {
    await ctx.nest.signIn(page, baseURL, "Ugo");
    const route: Route = {
      path: "/liste-desideri",
      title: LISTS_TITLE,
      ready: async (p, width) => {
        await ideasReady(p);
        await barButtons(p, width, ["Nuova idea"]);
      },
    };
    for (const width of WIDTHS) {
      await open(page, route, width);
      await expect(
        bar(page).getByRole("button", { name: "Condividi la lista" }),
      ).toHaveCount(0);
      await expectSound(page, `lista vuota a ${width}`);
    }
  });
});

test("CA-9: errore di lettura delle idee a 1024 px: titolo intero, non coperto, niente scorrimento", async ({
  page,
  baseURL,
}) => {
  await withList(page, baseURL, async (ctx) => {
    let failed = 0;
    await page.route(/\/rest\/v1\/wishlists\?/, async (route) => {
      if (route.request().method() !== "GET") return route.fallback();
      failed += 1;
      await route.fulfill({
        status: 500,
        headers: { "access-control-allow-origin": "*" },
        contentType: "application/json",
        body: JSON.stringify({ message: "test" }),
      });
    });
    await open(
      page,
      {
        path: listPath(ctx.mia),
        title: LISTS_TITLE,
        ready: async (p) => {
          await expect(
            p.getByRole("heading", { name: "Le liste non si sono caricate" }),
          ).toBeVisible();
        },
      },
      1024,
    );
    expect(failed).toBeGreaterThan(0);
    await expectSound(page, "errore a 1024");
  });
});

test("CA-11: al 200% axe non trova violazioni serie nella barra in alto", async ({
  page,
  baseURL,
}) => {
  await withList(page, baseURL, async (ctx) => {
    for (const width of [1280, 1024] as const) {
      await open(page, routes(ctx)[0]!, width);
      const results = await new AxeBuilder({ page })
        .include(".barra-alto")
        .analyze();
      expect(
        results.violations.filter((v) =>
          ["serious", "critical"].includes(v.impact ?? ""),
        ),
        `a ${width}`,
      ).toEqual([]);
    }
  });
});

test("Isolamento: un altro Nest al 200% non vede la lista né il comando per condividerla", async ({
  page,
  baseURL,
}) => {
  await withFigli(async (ctx) => {
    await seedList(ctx);
    await withAltraCasa(async (altra) => {
      await altra.nest.signIn(page, baseURL, "Vito");
      await setText(page, 32);
      await page.setViewportSize({ width: 1024, height: 800 });
      await page.goto(listPath(ctx.mia));
      await expect(page.getByText(NOT_FOUND)).toBeVisible();
      await expect(
        page.getByRole("button", { name: "Condividi la lista" }),
      ).toHaveCount(0);
      await expect(page.getByText("Diario segreto")).toHaveCount(0);
    });
  });
});
