import AxeBuilder from "@axe-core/playwright";
import { expect, test, type Locator, type Page } from "@playwright/test";
import {
  LONG_DEADLINES,
  NORMAL_DEADLINES,
  OVERDUE_TODAY_PRIVATE_DEADLINES,
  installScadenzeFake,
  type FakeOptions,
} from "../fixtures/scadenze-fake";
import { NORMAL_LIST, installSpesaFake } from "../fixtures/spesa-fake";
import { NORMAL_TODOS, installTodosFake } from "../fixtures/todos-fake";
import { hasTestUser, signInAs } from "../fixtures/visual-login";

// Casa · Scadenze (#24), visual tester: axe in every state, keyboard (focus
// order, visible focus, no trap), touch areas, hidden texts, reduced motion.
// (The functional tester has tests/a11y/casa-scadenze.spec.ts.) The deadlines
// are served by a fake (fixtures/scadenze-fake.ts): nothing is written to the
// database. Test user A (Casa D'Angelo: Marco, Laura, Sofia, Tommaso, the dog
// Biscotto) is needed. Clock fixed: Tuesday 20 October 2026, 15:52 (Rome).

test.use({ locale: "it-IT", timezoneId: "Europe/Rome" });

const NOW = new Date("2026-10-20T15:52:00+02:00");

test.beforeEach(async ({ context, baseURL }) => {
  test.skip(!hasTestUser("A"), "TEST_USER_A_* non impostati");
  const signedIn = await signInAs(context, baseURL!, "A");
  test.skip(!signedIn, "utente di test A non ancora creato (#55)");
});

async function open(page: Page, options: FakeOptions, ready = true) {
  await page.clock.install({ time: NOW });
  // Casa reads the three lists on every page: the other two are faked too.
  await installSpesaFake(page, { items: NORMAL_LIST });
  await installTodosFake(page, { todos: NORMAL_TODOS });
  const fake = await installScadenzeFake(page, options);
  await page.goto("/casa/scadenze");
  if (ready) {
    await expect(page.getByRole("region", { name: "Scadenze" })).toBeVisible({
      timeout: 20_000,
    });
  }
  return fake;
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

const isMobile = (name: string) => name === "mobile";

// --- axe, every state -----------------------------------------------------

test.describe("axe", () => {
  test("normale", async ({ page }) => {
    await open(page, { deadlines: NORMAL_DEADLINES });
    await expect(page.getByTestId("scadenza-riga")).toHaveCount(4);
    expect(await seriousViolations(page)).toEqual([]);
  });

  test("scadute, oggi e Solo io", async ({ page }) => {
    await open(page, { deadlines: OVERDUE_TODAY_PRIVATE_DEADLINES });
    await expect(page.getByTestId("scadenza-riga")).toHaveCount(8);
    expect(await seriousViolations(page)).toEqual([]);
  });

  test("titoli lunghi", async ({ page }) => {
    await open(page, { deadlines: LONG_DEADLINES });
    await expect(page.getByTestId("scadenza-riga")).toHaveCount(2);
    expect(await seriousViolations(page)).toEqual([]);
  });

  test("vuoto", async ({ page }) => {
    await open(page, { deadlines: [] });
    await expect(
      page
        .getByRole("region", { name: "Scadenze" })
        .getByText("Nessuna scadenza", { exact: true }),
    ).toBeVisible();
    expect(await seriousViolations(page)).toEqual([]);
  });

  test("caricamento", async ({ page }) => {
    await open(page, { deadlines: NORMAL_DEADLINES, reads: "slow" }, false);
    const busy = page.locator('[aria-busy="true"][aria-live="polite"]');
    await expect(busy).toContainText("Caricamento in corso");
    expect(await seriousViolations(page)).toEqual([]);
  });

  test("errore di lettura", async ({ page }) => {
    await open(page, { reads: "error" }, false);
    await expect(
      page.getByText("Non riusciamo a caricare le scadenze."),
    ).toBeVisible();
    expect(await seriousViolations(page)).toEqual([]);
  });
});

// --- structure ----------------------------------------------------------------

test("struttura: un solo h1, h2 «Scadenze», h3 dei gruppi, righe in un elenco", async ({
  page,
}) => {
  await open(page, { deadlines: NORMAL_DEADLINES });
  await expect(page.getByRole("heading", { level: 1 })).toHaveCount(1);
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("Casa");
  await expect(
    page.getByRole("heading", { level: 2, name: "Scadenze 4" }),
  ).toBeVisible();
  await expect(page.getByRole("heading", { level: 3 })).toHaveText([
    "Entro un mese",
    "Più avanti",
  ]);
  await expect(page.getByRole("list").filter({ hasText: "Bollo" })).toHaveCount(
    1,
  );
  expect(await page.getByRole("main").count()).toBe(1);
});

test("righe: testi per i lettori di schermo, lucchetto e cerchio decorativi", async ({
  page,
}) => {
  await open(page, { deadlines: OVERDUE_TODAY_PRIVATE_DEADLINES });
  const rows = page.getByTestId("scadenza-riga");
  // Overdue: the words say it, not only the colour.
  await expect(rows.nth(0).locator(".riga-lista__allerta")).toHaveText(
    "Scaduta da 5 giorni",
  );
  await expect(rows.nth(1).locator(".riga-lista__allerta")).toHaveText(
    "Scaduta ieri",
  );
  const today = rows.filter({ hasText: "Tagliando dell'auto" });
  await expect(today.locator(".riga-lista__info")).toHaveText("Oggi");
  await expect(today.locator(".riga-lista__allerta")).toHaveCount(0);
  // Who it is about is written for the readers, the circle is decorative.
  const id = rows.filter({ hasText: "Rinnovo carta d'identità di Sofia" });
  await expect(id).toContainText(", riguarda Sofia");
  await expect(id.locator(".avatar")).toHaveAttribute("aria-hidden", "true");
  // Who takes care of it is not said in the row.
  const bollo = rows.filter({ hasText: "Bollo dell'auto" });
  await expect(bollo).not.toContainText("riguarda");
  await expect(bollo.locator(".avatar")).toHaveCount(0);
  // «Solo io»: padlock hidden, «solo tu» written.
  const passport = rows.filter({ hasText: "Rinnovo del passaporto" });
  await expect(passport.locator(".riga-lista__info")).toContainText("solo tu");
  await expect(passport.locator(".riga-lista__lucchetto svg")).toHaveAttribute(
    "aria-hidden",
    "true",
  );
});

test("le righe sono un collegamento alla pagina della scadenza: un link per riga, nessun bottone", async ({
  page,
}) => {
  await open(page, { deadlines: NORMAL_DEADLINES });
  const rows = page.getByTestId("scadenza-riga");
  await expect(rows.first()).toBeVisible();
  const count = await rows.count();
  expect(count).toBeGreaterThan(0);
  // Each row is one link, and nothing else in it takes the focus.
  await expect(rows.locator("a, button, [tabindex]")).toHaveCount(0);
  for (let i = 0; i < count; i++) {
    await expect(rows.nth(i)).toHaveAttribute(
      "href",
      /^\/casa\/scadenze\/[0-9a-f-]{36}$/,
    );
  }
  // axe and screen readers see the deadline as a link named with its content.
  await expect(page.getByRole("link", { name: /Bollo dell'auto/ })).toHaveCount(
    1,
  );
});

// --- measures ---------------------------------------------------------------

test("testo al 200%: la coda della riga non copre il titolo", async ({
  page,
}, testInfo) => {
  test.skip(!isMobile(testInfo.project.name), "misura del telefono");
  await open(page, {
    deadlines: [
      {
        title: "Assicurazione straordinaria dell'automobile aziendale",
        dueDate: "2026-11-30",
        isPrivate: true,
        forMember: "Marco",
      },
    ],
  });
  const row = page.getByTestId("scadenza-riga");
  await expect(row).toBeVisible();
  await page.addStyleTag({ content: "html { font-size: 200%; }" });
  const overlap = await row.evaluate((element) => {
    const tail = element
      .querySelector(".riga-lista__coda")!
      .getBoundingClientRect();
    // The ink of the title, not its box: the words are what must not overlap.
    const range = document.createRange();
    range.selectNodeContents(element.querySelector(".riga-lista__titolo")!);
    return Math.max(
      ...Array.from(range.getClientRects(), (rect) => rect.right - tail.left),
    );
  });
  expect(overlap).toBeLessThanOrEqual(0);
});

test("Da fare: il primo gruppo resta staccato dal titolo di Casa", async ({
  page,
}, testInfo) => {
  test.skip(!isMobile(testInfo.project.name), "misura del telefono");
  await open(page, { deadlines: NORMAL_DEADLINES });
  await page.goto("/casa/da-fare");
  const first = page
    .locator('[data-casa-column="da-fare"] > .titolo-gruppo + .gruppo-righe')
    .first();
  await expect(first).toBeVisible();
  await expect(first).not.toHaveCSS("margin-top", "0px");
});

// --- touch areas ------------------------------------------------------------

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

test("aree di tocco di almeno 44 px (mobile)", async ({ page }, testInfo) => {
  test.skip(!isMobile(testInfo.project.name), "area di tocco: solo mobile");
  await open(page, { deadlines: NORMAL_DEADLINES });
  await page.evaluate(() => window.scrollTo(0, 0));
  const group = page.getByRole("group", { name: "Sezione della casa" });
  for (const [role, name] of [
    ["link", /^Spesa/],
    ["link", /^Da fare/],
    ["button", /^Scadenze/],
  ] as const) {
    const voice = group.getByRole(role, { name });
    expect(await hasTouchArea(voice), `voce ${name}`).toBe(true);
  }
  for (const label of ["Cerca", "Notifiche"]) {
    const control = page
      .getByRole("banner")
      .getByRole("link", { name: new RegExp(`^${label}`) });
    const box = (await control.first().boundingBox())!;
    expect(box.width, label).toBeGreaterThanOrEqual(40);
    expect(await hasTouchArea(control.first()), label).toBe(true);
  }
  const nav = page.getByRole("navigation", { name: /principale/i }).last();
  for (const link of await nav.getByRole("link").all()) {
    expect(await hasTouchArea(link)).toBe(true);
  }
});

test("aree di tocco: stato vuoto e errore (mobile)", async ({
  page,
}, testInfo) => {
  test.skip(!isMobile(testInfo.project.name), "area di tocco: solo mobile");
  await open(page, { deadlines: [] });
  const add = page.getByRole("button", { name: "Nuova scadenza" });
  await expect(add).toBeVisible();
  expect(await hasTouchArea(add)).toBe(true);
});

test("aree di tocco: errore di lettura (mobile)", async ({
  page,
}, testInfo) => {
  test.skip(!isMobile(testInfo.project.name), "area di tocco: solo mobile");
  await open(page, { reads: "error" }, false);
  const retry = page.getByRole("button", { name: "Riprova" });
  await expect(retry).toBeVisible();
  expect(await hasTouchArea(retry)).toBe(true);
});

// --- keyboard -----------------------------------------------------------------

/** Name of the focused element: aria-label, else its text. */
async function focusedLabel(page: Page) {
  return page.evaluate(() => {
    const el = document.activeElement;
    if (!el || el === document.body) return "(body)";
    const label = el.getAttribute("aria-label");
    const text = (el.textContent ?? "").replace(/\s+/g, " ").trim();
    return label ?? (text || el.tagName.toLowerCase());
  });
}

// On desktop the three columns have many things to reach: the walk is long.
async function tabThrough(page: Page, max = 90) {
  const seen: string[] = [];
  for (let i = 0; i < max; i++) {
    await page.keyboard.press("Tab");
    const label = await focusedLabel(page);
    // Stops at the end of the page or when the walk comes back to the start;
    // two fields can share a label, so a repeated label is not the end.
    if (label === "(body)" || label === seen[0]) break;
    seen.push(label);
  }
  return seen;
}

test("ordine del focus con le righe: ogni riga è un collegamento nell'ordine della pagina, nessuna trappola", async ({
  page,
}, testInfo) => {
  await open(page, { deadlines: NORMAL_DEADLINES });
  const seen = await tabThrough(page);
  console.log(`[focus ${testInfo.project.name}]`, JSON.stringify(seen));
  expect(seen[0]).toBe("Vai al contenuto");
  // Since #22 every row takes the focus once (it is a link), in the page order.
  const rows = seen
    .map((label, index) => ({ label, index }))
    .filter(({ label }) => /Bollo|Assicurazione|Rinnovo/.test(label));
  expect(rows.length).toBe(await page.getByTestId("scadenza-riga").count());
  // The order of §6 of the specification: the rows come after the switcher
  // and before the navigation at the bottom.
  if (isMobile(testInfo.project.name)) {
    // F5 (#506): the search link of the phone header is named «Cerca» (it was
    // «Cerca nel Nest»); it is the first stop after «Vai al contenuto».
    const idx = (re: RegExp) => seen.findIndex((l) => re.test(l));
    expect(idx(/^Cerca$/)).toBeGreaterThan(0);
    expect(idx(/^Spesa/)).toBeGreaterThan(idx(/^Cerca$/));
    expect(idx(/^Da fare/)).toBe(idx(/^Spesa/) + 1);
    expect(idx(/^Scadenze/)).toBe(idx(/^Da fare/) + 1);
    expect(idx(/^Nuova scadenza$/)).toBeGreaterThan(idx(/^Scadenze/));
    expect(rows[0]!.index).toBeGreaterThan(idx(/^Nuova scadenza$/));
    expect(idx(/^Oggi/)).toBeGreaterThan(rows[rows.length - 1]!.index);
  } else {
    expect(seen.length).toBeGreaterThan(5);
  }
  // The focus goes on: no trap (the walk ended by itself, not at the limit).
  expect(seen.length).toBeLessThan(90);
});

test("ordine del focus nello stato vuoto: «Nuova scadenza» prima della navigazione", async ({
  page,
}, testInfo) => {
  await open(page, { deadlines: [] });
  const seen = await tabThrough(page);
  console.log(`[focus vuoto ${testInfo.project.name}]`, JSON.stringify(seen));
  const add = seen.findIndex((l) => l === "Nuova scadenza");
  expect(add).toBeGreaterThan(-1);
  if (isMobile(testInfo.project.name)) {
    expect(seen.findIndex((l) => /^Scadenze/.test(l))).toBeLessThan(add);
    expect(seen.findIndex((l) => /^Oggi/.test(l))).toBeGreaterThan(add);
  }
});

test("anello di focus visibile: selettore, «Nuova scadenza»", async ({
  page,
}, testInfo) => {
  const ring = (el: Element) => {
    const cs = getComputedStyle(el);
    return {
      outline: cs.outlineStyle !== "none" && parseFloat(cs.outlineWidth) > 0,
      color: cs.outlineColor,
    };
  };
  await open(page, { deadlines: [] });
  await page.keyboard.press("Tab"); // make :focus-visible apply
  const targets = [page.getByRole("button", { name: "Nuova scadenza" })];
  if (isMobile(testInfo.project.name)) {
    targets.push(
      page
        .getByRole("group", { name: "Sezione della casa" })
        .getByRole("link", { name: /^Spesa/ }),
    );
  }
  for (const target of targets) {
    await target.focus();
    await page.keyboard.press("Shift+Tab");
    await page.keyboard.press("Tab");
    await expect(target).toBeFocused();
    const r = await target.evaluate(ring);
    expect(r.outline).toBe(true);
  }
});

test("anello di focus visibile su «Riprova» (errore)", async ({ page }) => {
  await open(page, { reads: "error" }, false);
  const retry = page.getByRole("button", { name: "Riprova" });
  await expect(retry).toBeVisible();
  await page.keyboard.press("Tab");
  await retry.focus();
  await page.keyboard.press("Shift+Tab");
  await page.keyboard.press("Tab");
  await expect(retry).toBeFocused();
  const outline = await retry.evaluate((el) => {
    const cs = getComputedStyle(el);
    return cs.outlineStyle !== "none" && parseFloat(cs.outlineWidth) > 0;
  });
  expect(outline).toBe(true);
});

test("«Riprova» riuscito: il focus va sul titolo «Scadenze»", async ({
  page,
}) => {
  const fake = await open(
    page,
    { deadlines: NORMAL_DEADLINES, reads: "error" },
    false,
  );
  const retry = page.getByRole("button", { name: "Riprova" });
  await expect(retry).toBeVisible();
  await retry.focus();
  fake.recover();
  await page.keyboard.press("Enter");
  await expect(page.getByTestId("scadenza-riga")).toHaveCount(4);
  await expect(
    page.getByRole("heading", { level: 2, name: /^Scadenze/ }),
  ).toBeFocused();
});

// --- motion ---------------------------------------------------------------------

test("movimento ridotto: gli scheletri stanno fermi", async ({
  browser,
  baseURL,
}) => {
  const context = await browser.newContext({
    reducedMotion: "reduce",
    locale: "it-IT",
    timezoneId: "Europe/Rome",
  });
  await signInAs(context, baseURL!, "A");
  const page = await context.newPage();
  await open(page, { deadlines: NORMAL_DEADLINES, reads: "slow" }, false);
  // The skeleton of the column, not the one of the route (loading.tsx): React
  // removes the latter when the page arrives, and a detached element has an
  // empty computed style. The reads are held, so the column one stays.
  const skeleton = page
    .locator('[data-casa-column="scadenze"] .skeleton:visible')
    .first();
  await expect(skeleton).toBeVisible();
  // toHaveCSS finds the element again if React replaces it in the meantime.
  await expect(skeleton).toHaveCSS("animation-name", "none");
  await context.close();
});
