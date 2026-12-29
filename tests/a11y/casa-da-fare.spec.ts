import AxeBuilder from "@axe-core/playwright";
import type { Locator, Page } from "@playwright/test";
import {
  addDays,
  at1552,
  busy,
  column,
  CORS,
  expect,
  isMobileProject,
  lastTuesday,
  pauseClock,
  setClock,
  switcher,
  test,
  type CasaNest,
} from "../fixtures/casa";
import { waitForAnimationsToEnd } from "../fixtures/animations";
import { waitHydrated } from "../fixtures/esplora";
import { statusMessages } from "../fixtures/status";

// Casa · Da fare (#23, rifatta da #541): axe in every state, one h1 and the
// order of the headings, names read by screen readers, touch areas (mobile),
// keyboard order, visible focus and focus moves, live region.
//
// Every test has its own throwaway Nest (fixtures/casa.ts).

test.use({ locale: "it-IT", timezoneId: "Europe/Rome" });

const PATH = "/casa/da-fare";
const T = lastTuesday();
const d = (n: number) => addDays(T, n);

const FIRMARE = "Firmare autorizzazione gita";
const CUFFIA = "Comprare la cuffia da nuoto";
const REGALO = "Regalo per la festa di Giulia";
const BUS = "Rinnovare l'abbonamento del bus";

const col = (page: Page) => column(page, "Da fare");
const rows = (page: Page) => col(page).getByTestId("da-fare-riga");
const rowOf = (page: Page, title: string) =>
  rows(page)
    .filter({ has: page.locator(".riga-lista__titolo", { hasText: title }) })
    .first();
const toast = (page: Page) =>
  statusMessages(page).filter({ hasText: "Fatto:" });
const live = (page: Page) => page.getByTestId("spesa-annuncio");
const tick = (page: Page, title: string) =>
  page.getByRole("checkbox", { name: `Segna come fatto: ${title}` }).first();
const view = (page: Page, name: "Per persona" | "Per scadenza") =>
  page
    .getByRole("group", { name: "Come vedi le cose da fare" })
    .getByRole("button", { name, exact: true });
const plus = (page: Page) =>
  col(page).getByRole("button", {
    name: "Aggiungi una cosa da fare",
    exact: true,
  });

async function seed(casa: CasaNest) {
  await casa.todo("Marco", {
    title: FIRMARE,
    forMember: "Sofia",
    assignee: "Marco",
    due: d(3),
  });
  await casa.todo("Marco", {
    title: CUFFIA,
    forMember: "Sofia",
    assignee: "Laura",
    due: d(2),
  });
  await casa.todo("Marco", { title: REGALO, assignee: "Laura", due: d(4) });
  await casa.todo("Marco", { title: BUS, assignee: "Sofia", due: d(13) });
  await casa.todo("Marco", {
    title: "Pagare la rata",
    assignee: "Marco",
    doneAt: new Date(at1552(T).getTime() - 24 * 60 * 60 * 1000),
  });
}

async function open(
  page: Page,
  baseURL: string | undefined,
  casa: CasaNest,
  ready: Locator = col(page),
  pause = false,
) {
  await setClock(page, at1552(T));
  await casa.signIn(page, baseURL, "Marco");
  await page.goto(PATH);
  await expect(ready).toBeVisible({ timeout: 20_000 });
  await expect(busy(page)).toHaveCount(0);
  if (pause) await pauseClock(page);
}

async function seriousViolations(page: Page) {
  const results = await new AxeBuilder({ page }).analyze();
  return results.violations
    .filter((v) => v.impact === "serious" || v.impact === "critical")
    .map((v) => ({
      id: v.id,
      impact: v.impact,
      nodes: v.nodes.map((n) => n.target.join(" ")),
    }));
}

/**
 * True when the 44 x 44 px square around the centre of the control hits the
 * control (or something inside it): the touch area is the whole square.
 */
async function hasTouchArea(target: Locator, size = 44) {
  return target.evaluate((el, s) => {
    const rect = el.getBoundingClientRect();
    const cx = rect.left + rect.width / 2;
    const cy = rect.top + rect.height / 2;
    const half = s / 2 - 1;
    const points = [
      [cx - half, cy - half],
      [cx + half, cy - half],
      [cx - half, cy + half],
      [cx + half, cy + half],
      [cx, cy],
    ];
    return points.every(([x, y]) => {
      const hit = document.elementFromPoint(x!, y!);
      return hit !== null && (hit === el || el.contains(hit));
    });
  }, size);
}

async function hasFocusRing(target: Locator) {
  return target.evaluate((el) => {
    const cs = getComputedStyle(el);
    return (
      (cs.outlineStyle !== "none" && parseFloat(cs.outlineWidth) > 0) ||
      cs.boxShadow !== "none"
    );
  });
}

// --- axe, every state -----------------------------------------------------

test.describe("axe", () => {
  test("normale, per persona", async ({ page, baseURL, casa }) => {
    await seed(casa);
    await open(page, baseURL, casa);
    await expect(page.getByRole("heading", { level: 1 })).toHaveCount(1);
    expect(await seriousViolations(page)).toEqual([]);
  });

  test("normale, per scadenza", async ({ page, baseURL, casa }) => {
    await seed(casa);
    await open(page, baseURL, casa);
    await view(page, "Per scadenza").click();
    await expect(view(page, "Per scadenza")).toHaveAttribute(
      "aria-pressed",
      "true",
    );
    // At rest: no colour in transition, no pointer over the voice.
    await page.mouse.move(0, 0);
    await waitForAnimationsToEnd(page);
    expect(await seriousViolations(page)).toEqual([]);
  });

  test("vuoto", async ({ page, baseURL, casa }) => {
    await open(page, baseURL, casa, col(page).getByTestId("da-fare-vuoto"));
    expect(await seriousViolations(page)).toEqual([]);
  });

  test("caricamento", async ({ page, baseURL, casa }) => {
    await seed(casa);
    let release: () => void = () => {};
    const gate = new Promise<void>((resolve) => {
      release = resolve;
    });
    await page.route(/\/rest\/v1\/todos/, async (route) => {
      await gate;
      await route.continue();
    });
    await setClock(page, at1552(T));
    await casa.signIn(page, baseURL, "Marco");
    await page.goto(PATH);
    await expect(busy(page)).not.toHaveCount(0);
    expect(await seriousViolations(page)).toEqual([]);
    release();
    await expect(col(page)).toBeVisible({ timeout: 20_000 });
  });

  test("errore di pagina (mobile) o di colonna (desktop)", async ({
    page,
    baseURL,
    casa,
  }) => {
    await seed(casa);
    await page.route(/\/rest\/v1\/todos/, async (route) => {
      if (route.request().method() === "OPTIONS") {
        await route.continue();
        return;
      }
      await route.fulfill({
        status: 500,
        contentType: "application/json",
        headers: CORS,
        body: JSON.stringify({ code: "XX000", message: "boom" }),
      });
    });
    await setClock(page, at1552(T));
    await casa.signIn(page, baseURL, "Marco");
    await page.goto(PATH);
    await expect(page.getByTestId("da-fare-errore")).toBeVisible({
      timeout: 20_000,
    });
    expect(await seriousViolations(page)).toEqual([]);
  });

  test("avviso offline", async ({ page, baseURL, casa }) => {
    await seed(casa);
    await open(page, baseURL, casa);
    await page.context().setOffline(true);
    await tick(page, FIRMARE).click();
    await expect(
      statusMessages(page).filter({ hasText: "Sei senza rete." }),
    ).toBeVisible();
    expect(await seriousViolations(page)).toEqual([]);
    await page.context().setOffline(false);
  });

  test("conferma (toast)", async ({ page, baseURL, casa }) => {
    await seed(casa);
    await open(page, baseURL, casa);
    await tick(page, FIRMARE).click();
    await expect(toast(page)).toBeVisible();
    expect(await seriousViolations(page)).toEqual([]);
  });
});

// --- structure and names read by screen readers -----------------------------

test.describe("struttura e nomi", () => {
  test("un solo h1, h2 «Da fare», h3 dei gruppi (per persona, in ordine alfabetico)", async ({
    page,
    baseURL,
    casa,
  }) => {
    await seed(casa);
    await open(page, baseURL, casa);
    await expect(page.getByRole("heading", { level: 1 })).toHaveCount(1);
    await expect(
      col(page).getByRole("heading", { level: 2, name: /^Da fare/ }),
    ).toHaveCount(1);
    await expect(col(page).getByRole("heading", { level: 3 })).toHaveText([
      /^Laura/,
      /^Marco/,
      /^Sofia/,
      /^Fatte questa settimana/,
    ]);
  });

  test("le caselle hanno ruolo checkbox, aria-checked e un nome con l'azione", async ({
    page,
    baseURL,
    casa,
  }) => {
    await seed(casa);
    await open(page, baseURL, casa);
    const open_ = tick(page, FIRMARE);
    await expect(open_).toHaveAttribute("aria-checked", "false");
    const done = page.getByRole("checkbox", {
      name: "Rimetti da fare: Pagare la rata",
    });
    await expect(done).toHaveAttribute("aria-checked", "true");
  });

  test("chi se ne occupa è scritto per i lettori di schermo, il pallino è decorativo", async ({
    page,
    baseURL,
    casa,
  }) => {
    await seed(casa);
    await open(page, baseURL, casa);
    await expect(rowOf(page, CUFFIA)).toContainText(", tocca a Laura");
    await expect(
      rowOf(page, CUFFIA).locator(".avatar").first(),
    ).toHaveAttribute("aria-hidden", "true");
  });

  test("la vista si sceglie con bottoni aria-pressed e il cambio è annunciato", async ({
    page,
    baseURL,
    casa,
  }) => {
    await seed(casa);
    await open(page, baseURL, casa);
    await expect(view(page, "Per persona")).toHaveAttribute(
      "aria-pressed",
      "true",
    );
    await expect(view(page, "Per scadenza")).toHaveAttribute(
      "aria-pressed",
      "false",
    );
    await view(page, "Per scadenza").click();
    await expect(view(page, "Per scadenza")).toHaveAttribute(
      "aria-pressed",
      "true",
    );
    await expect(live(page)).toHaveText("Per scadenza, 4 da fare");
  });
});

// --- touch areas ------------------------------------------------------------

test("aree di tocco di almeno 44 px (mobile)", async ({
  page,
  baseURL,
  casa,
}) => {
  test.skip(!isMobileProject(), "area di tocco: solo mobile");
  await seed(casa);
  await open(page, baseURL, casa);
  await page.evaluate(() => window.scrollTo(0, 0));
  expect(await hasTouchArea(tick(page, FIRMARE), 44)).toBe(true);
  expect(await hasTouchArea(plus(page), 44)).toBe(true);
  for (const name of ["Per persona", "Per scadenza"] as const) {
    expect(await hasTouchArea(view(page, name), 44)).toBe(true);
  }
  const voices = switcher(page).locator(".selettore__voce");
  // The voice is 32 px high but its touch area (::before) is 44 px.
  for (let i = 0; i < (await voices.count()); i++) {
    expect(await hasTouchArea(voices.nth(i), 44)).toBe(true);
  }
});

test("il titolo «Modifica: …» ha 44 px di area di tocco e non copre la casella (mobile, #204)", async ({
  page,
  baseURL,
  casa,
}) => {
  test.skip(!isMobileProject(), "area di tocco: solo mobile");
  await seed(casa);
  await open(page, baseURL, casa);
  await page.evaluate(() => window.scrollTo(0, 0));
  const row = rowOf(page, FIRMARE);
  await row.scrollIntoViewIfNeeded();
  const title = row.getByRole("button", { name: `Modifica: ${FIRMARE}` });
  const checkbox = row.getByRole("checkbox");
  const text = row.locator(".riga-lista__testo");
  // The touch area is the column of the text, at least 44 px high, centered on it
  // (a transparent ::before): the points on its edges must land on the button.
  const box = (await text.boundingBox())!;
  const cx = box.x + box.width / 2;
  const cy = box.y + box.height / 2;
  const points = [
    [cx, cy],
    [box.x + 2, cy],
    [box.x + box.width - 2, cy],
    [cx, cy - 21],
    [cx, cy + 21],
  ];
  const missed = await title.evaluate((el, pts) => {
    const out: string[] = [];
    for (const [x, y] of pts as number[][]) {
      const hit = document.elementFromPoint(x!, y!);
      if (!hit || !(el === hit || el.contains(hit))) {
        out.push(
          `(${Math.round(x!)}, ${Math.round(y!)}) -> ${hit ? `${hit.tagName.toLowerCase()}.${String(hit.className)}` : "nothing"}`,
        );
      }
    }
    return out;
  }, points);
  expect(missed).toEqual([]);
  // The checkbox keeps its own 44 px: the two areas do not overlap.
  expect(await hasTouchArea(checkbox, 44)).toBe(true);
  const checkboxBox = (await checkbox.boundingBox())!;
  expect(checkboxBox.x + checkboxBox.width).toBeLessThanOrEqual(box.x + 1);
});

// --- keyboard and focus -------------------------------------------------------

test.describe("tastiera e fuoco", () => {
  test("Tab arriva alle caselle e Spazio le spunta; l'anello di fuoco si vede", async ({
    page,
    baseURL,
    casa,
  }) => {
    await seed(casa);
    await open(page, baseURL, casa);
    const checkbox = tick(page, FIRMARE);
    // Keys pressed while the page is still being taken over by React land on
    // the server's HTML and the focus order can change under them (LEZIONI).
    await waitHydrated(checkbox);
    await page.keyboard.press("Tab"); // makes :focus-visible apply
    await checkbox.focus();
    await page.keyboard.press("Shift+Tab");
    await page.keyboard.press("Tab");
    await expect(checkbox).toBeFocused();
    expect(await hasFocusRing(checkbox)).toBe(true);
    await page.keyboard.press("Space");
    await expect(
      page
        .getByRole("checkbox", { name: `Rimetti da fare: ${FIRMARE}` })
        .first(),
    ).toHaveAttribute("aria-checked", "true");
  });

  test("la vista si sceglie da tastiera e il fuoco resta sul selettore", async ({
    page,
    baseURL,
    casa,
  }) => {
    await seed(casa);
    await open(page, baseURL, casa);
    const byDate = view(page, "Per scadenza");
    await waitHydrated(byDate);
    await byDate.focus();
    await page.keyboard.press("Enter");
    await expect(byDate).toHaveAttribute("aria-pressed", "true");
    await expect(byDate).toBeFocused();
  });

  test("«Annulla» riporta il fuoco sulla casella della riga", async ({
    page,
    baseURL,
    casa,
  }) => {
    await seed(casa);
    await open(page, baseURL, casa, col(page), true);
    await tick(page, FIRMARE).click();
    await toast(page).getByRole("button", { name: "Annulla" }).click();
    await expect(tick(page, FIRMARE)).toBeFocused();
  });

  test("il + apre il campo con il fuoco e Esc lo riporta sul +", async ({
    page,
    baseURL,
    casa,
  }) => {
    test.skip(!isMobileProject(), "Il + c'è solo sul telefono");
    await seed(casa);
    await open(page, baseURL, casa);
    await waitHydrated(plus(page));
    await plus(page).click();
    await expect(plus(page)).toHaveAttribute("aria-expanded", "true");
    const field = col(page).getByRole("textbox", {
      name: "Aggiungi una cosa da fare",
      exact: true,
    });
    await expect(field).toBeFocused();
    await page.keyboard.press("Escape");
    await expect(plus(page)).toBeFocused();
    await expect(plus(page)).toHaveAttribute("aria-expanded", "false");
  });

  test("su desktop il campo è nell'ordine del fuoco prima delle caselle", async ({
    page,
    baseURL,
    casa,
  }) => {
    test.skip(isMobileProject(), "Il campo sempre aperto c'è solo su desktop");
    await seed(casa);
    await open(page, baseURL, casa);
    const field = col(page).getByRole("textbox", {
      name: "Aggiungi una cosa da fare",
      exact: true,
    });
    await waitHydrated(field);
    await field.focus();
    await page.keyboard.press("Tab");
    await expect(page.getByRole("checkbox").first()).toBeFocused();
  });

  test("il fuoco resta sulla casella della stessa riga quando passa in «Fatte questa settimana»", async ({
    page,
    baseURL,
    casa,
  }) => {
    await seed(casa);
    await open(page, baseURL, casa, col(page), true);
    const checkbox = tick(page, FIRMARE);
    await checkbox.focus();
    await page.keyboard.press("Space");
    await page.clock.runFor(5100);
    await expect(toast(page)).toHaveCount(0);
    const moved = col(page)
      .locator("section")
      .filter({
        has: page.getByRole("heading", {
          level: 3,
          name: "Fatte questa settimana",
        }),
      })
      .getByRole("checkbox", { name: `Rimetti da fare: ${FIRMARE}` });
    await expect(moved).toBeVisible();
    await expect(moved).toBeFocused();
  });

  test("dopo «Riprova» a lettura tornata il fuoco è sul titolo «Da fare»", async ({
    page,
    baseURL,
    casa,
  }) => {
    await seed(casa);
    let failing = true;
    await page.route(/\/rest\/v1\/todos/, async (route) => {
      if (route.request().method() === "OPTIONS" || !failing) {
        await route.fallback();
        return;
      }
      await route.fulfill({
        status: 500,
        contentType: "application/json",
        headers: CORS,
        body: JSON.stringify({ code: "XX000", message: "boom" }),
      });
    });
    await setClock(page, at1552(T));
    await casa.signIn(page, baseURL, "Marco");
    await page.goto(PATH);
    await expect(page.getByTestId("da-fare-errore")).toBeVisible({
      timeout: 20_000,
    });
    failing = false;
    await page
      .getByTestId("da-fare-errore")
      .getByRole("button", { name: "Riprova" })
      .click();
    await expect(page.getByTestId("da-fare-errore")).toHaveCount(0);
    await expect(
      page.getByRole("heading", { level: 2, name: /^Da fare/ }),
    ).toBeFocused();
  });
});

// --- dark theme and text at 200% ------------------------------------------

test.describe("tema scuro e testo al 200%", () => {
  test("tema scuro: axe senza violazioni serious o critical e anello del fuoco", async ({
    page,
    baseURL,
    casa,
  }) => {
    await page.emulateMedia({ colorScheme: "dark" });
    await seed(casa);
    await open(page, baseURL, casa);
    await page.mouse.move(0, 0);
    await waitForAnimationsToEnd(page);
    expect(await seriousViolations(page)).toEqual([]);
    // The ring of the focus is drawn in the dark theme too
    await page.keyboard.press("Tab");
    await page.keyboard.press("Tab");
    await page.keyboard.press("Tab");
    expect(
      await page.evaluate(() => {
        const el = document.activeElement;
        if (!el || el === document.body) return false;
        const cs = getComputedStyle(el);
        return (
          (cs.outlineStyle !== "none" && parseFloat(cs.outlineWidth) > 0) ||
          cs.boxShadow !== "none"
        );
      }),
    ).toBe(true);
  });

  test("testo al 200%: niente scorrimento orizzontale e le righe restano leggibili", async ({
    page,
    baseURL,
    casa,
  }) => {
    const cdp = await page.context().newCDPSession(page);
    await cdp.send("Page.setFontSizes", { fontSizes: { standard: 32 } });
    await seed(casa);
    await open(page, baseURL, casa);
    await page.evaluate(() => document.fonts.ready);
    await waitForAnimationsToEnd(page);
    const sideways = await page.evaluate(
      () => document.documentElement.scrollWidth - window.innerWidth,
    );
    expect(sideways).toBeLessThanOrEqual(1);
    // No row sticks out of its column sideways
    const stickingOut = await rows(page).evaluateAll((list) =>
      list
        .filter((row) => {
          const r = row.getBoundingClientRect();
          return r.left < -1 || r.right > window.innerWidth + 1;
        })
        .map((row) => row.textContent),
    );
    expect(stickingOut).toEqual([]);
    expect(await seriousViolations(page)).toEqual([]);
  });
});
