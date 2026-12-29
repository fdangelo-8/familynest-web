import AxeBuilder from "@axe-core/playwright";
import { expect, test, type Locator, type Page } from "@playwright/test";
import {
  ALL_TAKEN_LIST,
  FEW_LIST,
  NORMAL_LIST,
  installSpesaFake,
  type FakeOptions,
} from "../fixtures/spesa-fake";
import {
  NORMAL_DEADLINES,
  installScadenzeFake,
} from "../fixtures/scadenze-fake";
import { waitForAnimationsToEnd } from "../fixtures/animations";
import { isPhone } from "../fixtures/spesa";
import { installTodosFake } from "../fixtures/todos-fake";
import { hasTestUser, signInAs } from "../fixtures/visual-login";

// Casa · Spesa (#540, A7): axe in every state, touch areas, focus order and
// focus moves, announcements. The list is served by a fake
// (fixtures/spesa-fake.ts): nothing is written to the database. Test user A
// (Casa D'Angelo: Marco, Laura, the dog Biscotto) is needed.

test.use({ locale: "it-IT", timezoneId: "Europe/Rome" });

test.beforeEach(async ({ context, baseURL }) => {
  test.skip(!hasTestUser("A"), "TEST_USER_A_* non impostati");
  const signedIn = await signInAs(context, baseURL!, "A");
  test.skip(!signedIn, "utente di test A non ancora creato (#55)");
});

async function open(
  page: Page,
  options: FakeOptions,
  ready = true,
  deadlines: "ok" | "error" = "ok",
) {
  const fake = await installSpesaFake(page, options);
  // The deadlines are the third column; if the list cannot be read they fail
  // too (on desktop the whole-page error needs all the lists to fail).
  await installScadenzeFake(page, {
    deadlines: NORMAL_DEADLINES,
    reads: options.reads === "error" || deadlines === "error" ? "error" : "ok",
  });
  if (options.reads === "error") {
    await installTodosFake(page, { reads: "error" });
  }
  await page.goto("/casa/spesa");
  if (ready) {
    await expect(page.getByRole("region", { name: "Spesa" })).toBeVisible({
      timeout: 20_000,
    });
    // The column is also drawn while it loads: wait until it is read.
    await expect(page.locator('[aria-busy="true"]')).toHaveCount(0, {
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
const svuota = (page: Page) =>
  page.getByRole("button", { name: "Svuota", exact: true });
const sheet = (page: Page) =>
  page.getByRole("dialog", { name: "Svuota la lista" });
const confirm = (page: Page) =>
  page.getByRole("alertdialog", { name: "Svuotare tutta la lista?" });

/** In the sheet: chooses «Svuota tutta la lista» and goes on to the confirmation. */
async function chooseAll(page: Page) {
  await sheet(page)
    .getByRole("radio", { name: /^Svuota tutta/ })
    .click();
  await sheet(page).getByTestId("sheet-azione-piede").click();
}

/** Opens the field on the phone (nothing to do on the computer). */
async function showField(page: Page) {
  // Decided by the width, not by looking for the «+»: the server draws the
  // phone shape, and on the computer the «+» leaves at hydration (#1085).
  if (isPhone(page)) await page.getByTestId("spesa-piu").click();
  await expect(
    page.getByRole("textbox", { name: "Aggiungi alla spesa" }),
  ).toBeVisible();
}

// --- axe, every state -----------------------------------------------------

test.describe("axe", () => {
  test("normale", async ({ page }) => {
    await open(page, { items: NORMAL_LIST });
    await expect(page.getByTestId("spesa-riga")).toHaveCount(7);
    expect(await seriousViolations(page)).toEqual([]);
    await expect(page.getByRole("heading", { level: 1 })).toHaveCount(1);
    await expect(
      page.getByRole("heading", { level: 2, name: /^Spesa/ }),
    ).toBeVisible();
  });

  test("vuoto", async ({ page }) => {
    await open(page, { items: [] });
    await expect(page.getByTestId("spesa-vuoto")).toBeVisible();
    await expect(svuota(page)).toHaveCount(0);
    expect(await seriousViolations(page)).toEqual([]);
  });

  test("tutto preso", async ({ page }) => {
    await open(page, { items: ALL_TAKEN_LIST });
    await expect(page.getByText("Tutto preso")).toBeVisible();
    expect(await seriousViolations(page)).toEqual([]);
  });

  test("campo aperto con le più comuni", async ({ page }) => {
    await open(page, { items: FEW_LIST });
    await showField(page);
    await expect(
      page.getByRole("group", { name: "Le più comuni" }),
    ).toBeVisible();
    expect(await seriousViolations(page)).toEqual([]);
  });

  test("foglio «Svuota la lista»", async ({ page }) => {
    await open(page, { items: NORMAL_LIST });
    await svuota(page).click();
    await expect(sheet(page)).toBeVisible();
    expect(await seriousViolations(page)).toEqual([]);
  });

  test("foglio «Svuota la lista» senza cose prese e senza rete", async ({
    page,
    context,
  }) => {
    await open(page, { items: [{ name: "Latte", by: "Laura" }] });
    await context.setOffline(true);
    await svuota(page).click();
    const radios = sheet(page).getByRole("radio");
    await expect(radios.nth(0)).toHaveAttribute("aria-disabled", "true");
    await expect(radios.nth(1)).toHaveAttribute("aria-disabled", "true");
    await expect(sheet(page).getByTestId("sheet-azione-piede")).toHaveAttribute(
      "aria-disabled",
      "true",
    );
    expect(await seriousViolations(page)).toEqual([]);
  });

  test("conferma di «Svuota tutta la lista»", async ({ page }) => {
    await open(page, { items: NORMAL_LIST });
    await svuota(page).click();
    await chooseAll(page);
    await expect(confirm(page)).toBeVisible();
    expect(await seriousViolations(page)).toEqual([]);
  });

  test("caricamento", async ({ page }) => {
    await open(page, { items: NORMAL_LIST, reads: "slow" }, false);
    const busy = page.locator('[aria-busy="true"][aria-live="polite"]');
    await expect(busy).toContainText("Caricamento in corso");
    await expect(svuota(page)).toHaveCount(0);
    expect(await seriousViolations(page)).toEqual([]);
  });

  test("errore di lettura", async ({ page }, testInfo) => {
    await open(page, { reads: "error" }, false);
    // Phone: the error of the page. Computer: the error of the column.
    await expect(
      isMobile(testInfo.project.name)
        ? page.getByRole("heading", { name: "Questa pagina non si è caricata" })
        : page.getByText("Non riusciamo a caricare la spesa."),
    ).toBeVisible();
    expect(await seriousViolations(page)).toEqual([]);
  });

  test("senza rete", async ({ page, context }) => {
    await open(page, { items: NORMAL_LIST });
    await context.setOffline(true);
    await page.getByRole("checkbox", { name: "Preso: Pane" }).click();
    await expect(
      page.getByRole("status").filter({ hasText: "Sei senza rete." }),
    ).toBeVisible();
    // The write waits for the connection: the thing taken says so.
    await expect(
      page
        .getByTestId("spesa-presi")
        .getByRole("listitem")
        .filter({ hasText: "Pane" })
        .locator(".riga-lista__info"),
    ).toHaveText("Preso da te · in attesa di connessione");
    expect(await seriousViolations(page)).toEqual([]);
  });

  test("toast di «Togli le cose prese»", async ({ page }) => {
    await open(page, { items: NORMAL_LIST });
    await svuota(page).click();
    await sheet(page).getByTestId("sheet-azione-piede").click();
    await expect(page.getByTestId("toast")).toContainText(
      "3 cose tolte dalla lista.",
    );
    // The sheet and the taken rows fade out: axe reads them once gone.
    await expect(sheet(page)).toHaveCount(0);
    await expect(page.getByTestId("spesa-riga")).toHaveCount(4);
    await waitForAnimationsToEnd(page);
    expect(await seriousViolations(page)).toEqual([]);
  });

  test("toast del doppione e della modifica rifiutata", async ({ page }) => {
    const fake = await open(page, { items: NORMAL_LIST });
    await showField(page);
    const input = page.getByRole("textbox", { name: "Aggiungi alla spesa" });
    await input.fill("latte");
    await input.press("Enter");
    await expect(page.getByTestId("toast")).toContainText(
      "Latte è già in lista.",
    );
    expect(await seriousViolations(page)).toEqual([]);
    fake.refuseWrites();
    await input.fill("Burro");
    await input.press("Enter");
    await expect(page.getByTestId("toast")).toContainText(
      "Non siamo riusciti a salvare la modifica.",
    );
    expect(await seriousViolations(page)).toEqual([]);
  });

  test("tablet (800 px)", async ({ page }, testInfo) => {
    test.skip(testInfo.project.name !== "desktop", "una sola volta");
    await page.setViewportSize({ width: 800, height: 900 });
    await open(page, { items: NORMAL_LIST });
    await expect(page.getByTestId("spesa-riga")).toHaveCount(7);
    expect(await seriousViolations(page)).toEqual([]);
  });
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
  await open(page, { items: FEW_LIST });
  await page.evaluate(() => window.scrollTo(0, 0));

  expect(await hasTouchArea(svuota(page)), "Svuota").toBe(true);
  expect(await hasTouchArea(page.getByTestId("spesa-piu")), "+").toBe(true);
  expect(
    await hasTouchArea(page.getByRole("checkbox", { name: "Preso: Latte" })),
  ).toBe(true);
  expect(
    await hasTouchArea(
      page.getByRole("checkbox", { name: "Rimetti in lista: Pane" }),
    ),
  ).toBe(true);

  await showField(page);
  for (const name of ["Aggiungi Pane", "Aggiungi Crocchette per Biscotto"]) {
    const chip = page.getByRole("button", { name });
    // The line of chips scrolls sideways: bring the chip in view first.
    await chip.scrollIntoViewIfNeeded();
    expect(await hasTouchArea(chip), name).toBe(true);
  }
  const field = page.getByRole("textbox", { name: "Aggiungi alla spesa" });
  expect((await field.boundingBox())!.height).toBeGreaterThanOrEqual(44);
});

test("aree di tocco del foglio e del toast (mobile)", async ({
  page,
}, testInfo) => {
  test.skip(!isMobile(testInfo.project.name), "area di tocco: solo mobile");
  await open(page, { items: NORMAL_LIST });
  await svuota(page).click();
  await expect(sheet(page)).toBeVisible();
  // The sheet slides in: measure it when it has stopped.
  await waitForAnimationsToEnd(page);
  for (const name of [/^Togli le cose prese/, /^Svuota tutta la lista/]) {
    const box = (await sheet(page).getByRole("radio", { name }).boundingBox())!;
    expect(box.height).toBeGreaterThanOrEqual(44);
  }
  for (const target of [
    sheet(page).getByTestId("sheet-annulla"),
    sheet(page).getByTestId("sheet-azione-piede"),
    sheet(page).getByTestId("sheet-chiudi"),
  ]) {
    expect(await hasTouchArea(target)).toBe(true);
  }
  await sheet(page).getByTestId("sheet-azione-piede").click();
  const undo = page.getByTestId("toast").getByRole("button", {
    name: "Annulla",
  });
  await expect(undo).toBeVisible();
  expect((await undo.boundingBox())!.height).toBeGreaterThanOrEqual(44);
});

// --- focus: order, moves -----------------------------------------------------

async function focusedLabel(page: Page) {
  return page.evaluate(() => {
    const el = document.activeElement as HTMLElement | null;
    if (!el || el === document.body) return "(body)";
    const label = el.getAttribute("aria-label");
    const text = (el.textContent ?? "").trim().replace(/\s+/g, " ");
    return label ?? (el.tagName === "INPUT" ? "campo" : text);
  });
}

test("ordine del focus: «Svuota», il + (telefono), il campo, i chip, le righe", async ({
  page,
}, testInfo) => {
  test.skip(!isMobile(testInfo.project.name), "telefono");
  await open(page, { items: FEW_LIST });
  await showField(page);
  await svuota(page).focus();
  const seen: string[] = [await focusedLabel(page)];
  for (let i = 0; i < 6; i += 1) {
    await page.keyboard.press("Tab");
    seen.push(await focusedLabel(page));
  }
  expect(seen).toEqual([
    "Svuota",
    "Aggiungi alla spesa",
    "campo",
    "Aggiungi Pane",
    "Aggiungi Uova",
    "Aggiungi Frutta",
    "Aggiungi Caffè",
  ]);
});

test("focus: Esc nel foglio riporta il focus su «Svuota»", async ({ page }) => {
  await open(page, { items: NORMAL_LIST });
  await svuota(page).focus();
  await page.keyboard.press("Enter");
  await expect(sheet(page)).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(sheet(page)).toHaveCount(0);
  await expect(svuota(page)).toBeFocused();
});

test("focus: «Annulla» della conferma riporta il focus su «Svuota»", async ({
  page,
}) => {
  await open(page, { items: NORMAL_LIST });
  await svuota(page).click();
  await chooseAll(page);
  await confirm(page).getByRole("button", { name: "Annulla" }).click();
  await expect(confirm(page)).toHaveCount(0);
  await expect(svuota(page)).toBeFocused();
});

test("focus: svuotata la lista il focus va sul titolo (telefono) o nel campo (computer)", async ({
  page,
}, testInfo) => {
  await open(page, { items: NORMAL_LIST });
  await svuota(page).click();
  await chooseAll(page);
  await confirm(page).getByRole("button", { name: "Svuota tutto" }).click();
  await expect(page.getByTestId("spesa-vuoto")).toBeVisible();
  if (isMobile(testInfo.project.name)) {
    await expect(
      page.getByRole("heading", { level: 2, name: "Spesa" }),
    ).toBeFocused();
  } else {
    await expect(
      page.getByRole("textbox", { name: "Aggiungi alla spesa" }),
    ).toBeFocused();
  }
});

test("focus: la spunta resta sul tondo della stessa riga", async ({ page }) => {
  await open(page, { items: NORMAL_LIST });
  const box = page.getByRole("checkbox", { name: "Preso: Pane" });
  await box.focus();
  await page.keyboard.press("Space");
  await expect(
    page
      .getByTestId("spesa-presi")
      .getByRole("checkbox", { name: "Rimetti in lista: Pane" }),
  ).toBeFocused();
});

// --- live regions --------------------------------------------------------------

test("annunci: l'aggiunta di più cose si legge nella regione della pagina", async ({
  page,
}) => {
  await open(page, { items: NORMAL_LIST });
  await showField(page);
  const input = page.getByRole("textbox", { name: "Aggiungi alla spesa" });
  await input.fill("carta da forno, limoni");
  await input.press("Enter");
  await expect(page.getByTestId("spesa-annuncio")).toHaveText(
    "Aggiunto: carta da forno, limoni",
  );
});

test("annunci: «Annulla» dello svuotamento si legge nella regione della pagina", async ({
  page,
}) => {
  await open(page, { items: NORMAL_LIST });
  await svuota(page).click();
  await sheet(page).getByTestId("sheet-azione-piede").click();
  await page
    .getByTestId("toast")
    .getByRole("button", { name: "Annulla" })
    .click();
  await expect(page.getByTestId("spesa-annuncio")).toHaveText(
    "Rimesse in lista: 3 cose.",
  );
  await expect(svuota(page)).toBeFocused();
});

test("regioni live: la nota «Sei senza rete.» è role=status", async ({
  page,
  context,
}) => {
  await open(page, { items: NORMAL_LIST });
  await context.setOffline(true);
  await page.getByRole("checkbox", { name: "Preso: Pane" }).click();
  await expect(
    page.getByRole("status").filter({ hasText: "Sei senza rete." }),
  ).toBeVisible();
});

test("regioni live: una sola per la pagina, più i toast e gli avvisi", async ({
  page,
}) => {
  await open(page, { items: NORMAL_LIST });
  await expect(page.locator('main [aria-live="polite"]')).toHaveCount(1);
  const live = page.getByTestId("spesa-annuncio");
  await expect(live).toHaveAttribute("aria-live", "polite");
  // It is hidden from sight, not from screen readers.
  expect(await live.evaluate((el) => getComputedStyle(el).display)).not.toBe(
    "none",
  );
  expect(await live.evaluate((el) => getComputedStyle(el).visibility)).toBe(
    "visible",
  );
  // The toast announces itself (role=status), the alert is role=alert.
  await svuota(page).click();
  await sheet(page).getByTestId("sheet-azione-piede").click();
  await expect(
    page.getByRole("status").filter({ hasText: "3 cose tolte dalla lista." }),
  ).toBeVisible();
  await expect(page.locator('main [aria-live="polite"]')).toHaveCount(1);
});

test("il doppione e la modifica rifiutata si annunciano come stato", async ({
  page,
}) => {
  const fake = await open(page, { items: NORMAL_LIST });
  await showField(page);
  const field = page.getByRole("textbox", { name: "Aggiungi alla spesa" });
  await field.fill("pane");
  await field.press("Enter");
  await expect(
    page.getByRole("status").filter({ hasText: "Pane è già in lista." }),
  ).toBeVisible();
  fake.refuseWrites();
  await page.getByRole("checkbox", { name: "Preso: Latte" }).click();
  await expect(
    page
      .getByRole("status")
      .filter({ hasText: "Non siamo riusciti a salvare" }),
  ).toBeVisible();
});

test("anello di focus visibile su tondo, chip, «Svuota» e campo", async ({
  page,
}) => {
  await open(page, { items: FEW_LIST });
  await showField(page);
  const ring = (el: Element) => {
    const cs = getComputedStyle(el);
    return {
      outline: cs.outlineStyle !== "none" && parseFloat(cs.outlineWidth) > 0,
      shadow: cs.boxShadow !== "none",
    };
  };

  // Without a realtime channel the list is read again every few seconds, and a
  // reading that lands on a focused row puts the focus back on it after the
  // next render, even if it has moved meanwhile (#1085). The next readings are
  // held: once the first one has left, the earlier ones are long over.
  let held = false;
  await page.route("**/rest/v1/shopping_items*", async (route) => {
    if (route.request().method() !== "GET") return route.fallback();
    held = true;
  });
  await expect.poll(() => held, { timeout: 15_000 }).toBe(true);

  await page.keyboard.press("Tab"); // make :focus-visible apply
  for (const target of [
    page.getByRole("checkbox", { name: "Preso: Latte" }),
    page.getByRole("button", { name: "Aggiungi Pane" }),
    svuota(page),
  ]) {
    await target.focus();
    await page.keyboard.press("Shift+Tab");
    await page.keyboard.press("Tab");
    await expect(target).toBeFocused();
    const r = await target.evaluate(ring);
    expect(r.outline || r.shadow).toBe(true);
  }

  // The field has no outline of its own: the ring is on its container (spec).
  await page.getByRole("textbox", { name: "Aggiungi alla spesa" }).focus();
  const container = page.locator("form.campo-rapido-2");
  const shadow = await container.evaluate(
    (el) => getComputedStyle(el).boxShadow,
  );
  expect(shadow).not.toBe("none");
  expect(shadow).toContain("16, 38, 42"); // --color-inchiostro (#196)
});

// --- text at 200% ----------------------------------------------------------

test("testo al 200%: foglio, righe tolte e lista vuota senza scorrere di lato", async ({
  page,
  context,
}) => {
  const cdp = await context.newCDPSession(page);
  await cdp.send("Page.setFontSizes", { fontSizes: { standard: 32 } });
  await open(page, { items: NORMAL_LIST });
  const noSideScroll = async (state: string) =>
    expect(
      await page.evaluate(
        () => document.documentElement.scrollWidth - window.innerWidth,
      ),
      state,
    ).toBeLessThanOrEqual(0);

  await noSideScroll("lista");
  await svuota(page).click();
  await expect(sheet(page)).toBeVisible();
  await waitForAnimationsToEnd(page);
  await noSideScroll("foglio");
  await sheet(page).getByTestId("sheet-azione-piede").click();
  await expect(page.getByTestId("spesa-riga")).toHaveCount(4);
  await noSideScroll("prese tolte");
  await svuota(page).click();
  await chooseAll(page);
  await confirm(page).getByRole("button", { name: "Svuota tutto" }).click();
  await expect(page.getByTestId("spesa-vuoto")).toBeVisible();
  await noSideScroll("vuoto");
});

// --- reduced motion ---------------------------------------------------------

test.describe("movimento ridotto", () => {
  test.use({ reducedMotion: "reduce" });

  test("scheletri fermi nel caricamento", async ({ page }) => {
    await open(page, { items: NORMAL_LIST, reads: "slow" }, false);
    // Visible only: hidden streaming copy (#817, #1085).
    await expect(
      page.getByTestId("spesa-caricamento").filter({ visible: true }),
    ).toContainText("Caricamento in corso");
    // Read in one synchronous step, only inside the column of Spesa: the other
    // columns answer at once and drop their own skeletons.
    const names = await page.evaluate(() =>
      Array.from(
        document.querySelectorAll(
          '[data-testid="spesa-caricamento"] .skeleton',
        ),
      ).map((el) => getComputedStyle(el).animationName),
    );
    expect(names.length).toBeGreaterThan(0);
    expect(names.filter((name) => name !== "none")).toEqual([]);
  });

  test("le righe tolte escono con una dissolvenza breve", async ({ page }) => {
    await open(page, { items: NORMAL_LIST });
    // Every start of an animation on a row, with what was asked for it.
    await page.evaluate(() => {
      const seen: string[] = [];
      (window as unknown as { fades: string[] }).fades = seen;
      document.addEventListener("animationstart", (event) => {
        const row = event.target as HTMLElement;
        if (!row.matches(".riga-lista")) return;
        const style = getComputedStyle(row);
        seen.push(`${style.animationName} ${style.animationDuration}`);
      });
    });
    await svuota(page).click();
    await sheet(page).getByTestId("sheet-azione-piede").click();
    await expect(page.getByTestId("spesa-riga")).toHaveCount(4);
    const fades = () =>
      page.evaluate(() => (window as unknown as { fades: string[] }).fades);
    // --durata-salto, opacity only (decision of 13/11).
    expect(await fades()).toEqual(Array(3).fill("sparisce 0.15s"));
    await page
      .getByTestId("toast")
      .getByRole("button", { name: "Annulla" })
      .click();
    await expect(page.getByTestId("spesa-riga")).toHaveCount(7);
    await expect
      .poll(async () => (await fades()).slice(3))
      .toEqual(Array(3).fill("appare 0.15s"));
  });

  test("i tondi non si animano", async ({ page }) => {
    await open(page, { items: NORMAL_LIST });
    const box = page.getByRole("checkbox", { name: "Preso: Latte" });
    const duration = await box.evaluate(
      (el) => getComputedStyle(el).transitionDuration,
    );
    expect(duration.split(",").every((d) => parseFloat(d) === 0)).toBe(true);
  });
});
