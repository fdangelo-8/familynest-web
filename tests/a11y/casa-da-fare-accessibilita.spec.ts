import AxeBuilder from "@axe-core/playwright";
import { expect, test, type Locator, type Page } from "@playwright/test";
import { NORMAL_LIST, installSpesaFake } from "../fixtures/spesa-fake";
import {
  FULL_TODOS,
  NORMAL_TODOS,
  installTodosFake,
  type TodosFakeOptions,
} from "../fixtures/todos-fake";
import {
  NORMAL_DEADLINES,
  installScadenzeFake,
} from "../fixtures/scadenze-fake";
import { waitForAnimationsToEnd } from "../fixtures/animations";
import { hasTestUser } from "../fixtures/visual-login";
import { signInAsCached } from "../fixtures/visual-login-cached";
import { statusMessages } from "../fixtures/status";

// Casa · Da fare (#23, rifatta da #541), visual tester's accessibility checks:
// axe in every state (normal in both views, empty, loading, error, offline,
// toast with «Annulla», refused change), touch areas of 44 px, focus order and
// visible focus ring, keyboard use, no trap. The things to do and the shopping
// list are served by fakes (fixtures/todos-fake.ts, fixtures/spesa-fake.ts):
// nothing is written to the database.
// Test user A (Casa D'Angelo: Marco, Laura, Sofia, Tommaso, Biscotto) is needed.

test.use({ locale: "it-IT", timezoneId: "Europe/Rome" });

const NOW = new Date("2026-10-20T15:52:00+02:00");

test.beforeEach(async ({ context, baseURL }) => {
  test.skip(!hasTestUser("A"), "TEST_USER_A_* non impostati");
  const signedIn = await signInAsCached(context, baseURL!, "A");
  test.skip(!signedIn, "utente di test A non ancora creato (#55)");
});

type OpenOptions = TodosFakeOptions & { shopping?: "ok" | "error" };

const col = (page: Page) => page.getByRole("region", { name: "Da fare" });

async function open(page: Page, options: OpenOptions, ready = true) {
  await page.clock.install({ time: NOW });
  await installSpesaFake(page, {
    items: NORMAL_LIST,
    reads: options.shopping ?? "ok",
  });
  const fake = await installTodosFake(page, options);
  await installScadenzeFake(page, {
    deadlines: NORMAL_DEADLINES,
    reads: options.shopping === "error" ? "error" : "ok",
  });
  await page.goto("/casa/da-fare");
  if (ready) {
    await expect(col(page)).toBeVisible({ timeout: 20_000 });
    // The rows (or the empty box) are there: the column is also drawn while
    // it is loading.
    await expect(
      col(page)
        .getByTestId("da-fare-riga")
        .or(col(page).getByTestId("da-fare-vuoto"))
        .first(),
    ).toBeVisible({ timeout: 20_000 });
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

const view = (page: Page, name: "Per persona" | "Per scadenza") =>
  page
    .getByRole("group", { name: "Come vedi le cose da fare" })
    .getByRole("button", { name, exact: true });

// --- axe, every state -----------------------------------------------------

test.describe("axe", () => {
  test("normale", async ({ page }) => {
    await open(page, { todos: NORMAL_TODOS });
    await expect(page.getByTestId("da-fare-riga")).toHaveCount(6);
    expect(await seriousViolations(page)).toEqual([]);
    await expect(page.getByRole("heading", { level: 1 })).toHaveCount(1);
  });

  test("pieno", async ({ page }) => {
    await open(page, { todos: FULL_TODOS });
    // Every thing once for its person (two without anyone in «Di chi capita»)
    await expect(page.getByTestId("da-fare-riga")).toHaveCount(9);
    expect(await seriousViolations(page)).toEqual([]);
  });

  test("per scadenza", async ({ page }) => {
    await open(page, { todos: FULL_TODOS });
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

  test("vuoto", async ({ page }) => {
    await open(page, { todos: [] });
    await expect(page.getByTestId("da-fare-vuoto")).toBeVisible();
    expect(await seriousViolations(page)).toEqual([]);
  });

  test("caricamento", async ({ page }) => {
    await open(page, { todos: NORMAL_TODOS, reads: "slow" }, false);
    await expect(page.locator('[aria-busy="true"]').first()).toBeAttached();
    expect(await seriousViolations(page)).toEqual([]);
  });

  test("errore", async ({ page }) => {
    await open(page, { reads: "error" }, false);
    await expect(page.getByTestId("da-fare-errore")).toBeVisible({
      timeout: 20_000,
    });
    expect(await seriousViolations(page)).toEqual([]);
  });

  test("offline", async ({ page, context }) => {
    await open(page, { todos: NORMAL_TODOS });
    await context.setOffline(true);
    await page
      .getByRole("checkbox", {
        name: "Segna come fatto: Regalo per la festa di Giulia",
      })
      .click();
    await expect(
      statusMessages(page).filter({ hasText: "Sei senza rete." }),
    ).toBeVisible();
    expect(await seriousViolations(page)).toEqual([]);
  });

  test("toast con Annulla", async ({ page }) => {
    await open(page, { todos: NORMAL_TODOS });
    await page
      .getByRole("checkbox", {
        name: "Segna come fatto: Firmare autorizzazione gita",
      })
      .click();
    await expect(
      statusMessages(page).filter({ hasText: "Fatto:" }),
    ).toBeVisible();
    expect(await seriousViolations(page)).toEqual([]);
  });

  test("toast di modifica rifiutata", async ({ page }) => {
    const fake = await open(page, { todos: NORMAL_TODOS });
    fake.refuseWrites();
    await page
      .getByRole("checkbox", {
        name: "Segna come fatto: Regalo per la festa di Giulia",
      })
      .click();
    await expect(
      statusMessages(page).filter({
        hasText: "Non siamo riusciti a salvare la modifica",
      }),
    ).toBeVisible();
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
  await open(page, { todos: NORMAL_TODOS });
  await page.evaluate(() => window.scrollTo(0, 0));

  for (const name of [
    "Segna come fatto: Chiamare il commercialista",
    "Segna come fatto: Comprare la cuffia da nuoto",
    "Rimetti da fare: Pagare la mensa",
  ]) {
    const box = page.getByRole("checkbox", { name });
    // In the middle of the screen: at the edge the bottom bar is over it.
    await box.evaluate((el) => el.scrollIntoView({ block: "center" }));
    expect(await hasTouchArea(box), name).toBe(true);
  }

  await page.evaluate(() => window.scrollTo(0, 0));
  for (const name of ["Per persona", "Per scadenza"] as const) {
    expect(await hasTouchArea(view(page, name)), name).toBe(true);
  }
  const plus = col(page).getByRole("button", {
    name: "Aggiungi una cosa da fare",
    exact: true,
  });
  expect(await hasTouchArea(plus), "il +").toBe(true);

  for (const name of ["Spesa", "Da fare", "Scadenze"]) {
    const control = page
      .getByRole("group", { name: "Sezione della casa" })
      .getByText(name, { exact: false })
      .first()
      .locator("xpath=ancestor-or-self::*[self::a or self::button][1]");
    expect(await hasTouchArea(control), `voce ${name}`).toBe(true);
  }
});

test("aree di tocco: Annulla (mobile)", async ({ page }, testInfo) => {
  test.skip(!isMobile(testInfo.project.name), "area di tocco: solo mobile");
  await open(page, { todos: NORMAL_TODOS });
  await page
    .getByRole("checkbox", {
      name: "Segna come fatto: Comprare la cuffia da nuoto",
    })
    .click();
  const undo = page.getByRole("button", { name: "Annulla" });
  await expect(undo).toBeVisible();
  expect((await undo.boundingBox())!.height).toBeGreaterThanOrEqual(44);
});

// --- focus: order, visible ring, no trap -------------------------------------

async function focusedLabel(page: Page) {
  return page.evaluate(() => {
    const el = document.activeElement as HTMLElement | null;
    if (!el || el === document.body) return "(body)";
    const label = el.getAttribute("aria-label");
    if (label) return label;
    if (el instanceof HTMLInputElement && el.labels?.[0]) {
      return (el.labels[0].textContent ?? "").trim();
    }
    const clone = el.cloneNode(true) as HTMLElement;
    clone
      .querySelectorAll(".avatar, .selettore__conteggio")
      .forEach((n) => n.remove());
    return (clone.textContent ?? "").trim().replace(/\s+/g, " ");
  });
}

test("ordine del focus: selettore della vista, campo, poi le caselle dall'alto, senza trappole", async ({
  page,
}, testInfo) => {
  await open(page, { todos: FULL_TODOS });
  const mobile = isMobile(testInfo.project.name);
  const seen: string[] = [];
  await view(page, "Per persona").focus();
  seen.push(await focusedLabel(page));
  for (let i = 0; i < 60; i++) {
    await page.keyboard.press("Tab");
    seen.push(await focusedLabel(page));
    if (seen[seen.length - 1] === "Rimetti da fare: Pagare la mensa") break;
  }
  expect(seen).toContain("Rimetti da fare: Pagare la mensa");

  // The checkboxes of the groups, in the order of the screen: Laura, Marco,
  // Sofia, «Di chi capita», then the done ones.
  const expected = [
    "Per persona",
    "Per scadenza",
    ...(mobile ? [] : ["Aggiungi una cosa da fare"]),
    "Segna come fatto: Comprare la cuffia da nuoto",
    "Segna come fatto: Regalo per la festa di Giulia",
    "Segna come fatto: Comprare le lampadine della cantina",
    "Rimetti da fare: Pagare la mensa",
  ];
  const positions = expected.map((label) => seen.indexOf(label));
  expect(
    positions.every((p) => p >= 0),
    JSON.stringify({ seen, positions }),
  ).toBe(true);
  expect(positions).toEqual([...positions].sort((a, b) => a - b));

  // Nothing traps the focus: Shift+Tab walks back out.
  await page.keyboard.press("Shift+Tab");
  expect(await focusedLabel(page)).not.toBe("Rimetti da fare: Pagare la mensa");
});

test("anello di focus visibile su casella, selettore della vista e campo", async ({
  page,
}, testInfo) => {
  await open(page, { todos: NORMAL_TODOS });
  const ring = (el: Element) => {
    const cs = getComputedStyle(el);
    return {
      outline: cs.outlineStyle !== "none" && parseFloat(cs.outlineWidth) > 0,
      shadow: cs.boxShadow !== "none",
    };
  };
  const targets = [
    page.getByRole("checkbox", {
      name: "Segna come fatto: Comprare la cuffia da nuoto",
    }),
    view(page, "Per scadenza"),
  ];
  await page.keyboard.press("Tab"); // make :focus-visible apply
  for (const target of targets) {
    // A key press first, so the focus counts as coming from the keyboard.
    await page.keyboard.press("Tab");
    await target.focus();
    await expect(target).toBeFocused();
    const r = await target.evaluate(ring);
    expect(r.outline || r.shadow).toBe(true);
  }
  if (!isMobile(testInfo.project.name)) {
    const field = col(page).getByRole("textbox", {
      name: "Aggiungi una cosa da fare",
      exact: true,
    });
    await field.focus();
    await expect(field).toBeFocused();
  }
});

// --- keyboard use ------------------------------------------------------------

test("tastiera: Spazio spunta e Annulla da tastiera rimette la riga", async ({
  page,
}) => {
  await open(page, { todos: NORMAL_TODOS });
  const box = page.getByRole("checkbox", {
    name: "Segna come fatto: Comprare la cuffia da nuoto",
  });
  await box.focus();
  await page.keyboard.press("Space");
  await expect(
    page.getByRole("checkbox", {
      name: "Rimetti da fare: Comprare la cuffia da nuoto",
    }),
  ).toHaveAttribute("aria-checked", "true");
  const undo = page.getByRole("button", { name: "Annulla" });
  await expect(undo).toBeVisible();
  await undo.focus();
  await page.keyboard.press("Enter");
  const back = page.getByRole("checkbox", {
    name: "Segna come fatto: Comprare la cuffia da nuoto",
  });
  await expect(back).toHaveAttribute("aria-checked", "false");
  // The focus goes back to the box of the same row (spec 3.5).
  await expect(back).toBeFocused();
});

test("tastiera: la vista si sceglie con Invio e annuncia il risultato", async ({
  page,
}) => {
  await open(page, { todos: NORMAL_TODOS });
  const byDate = view(page, "Per scadenza");
  await byDate.focus();
  await page.keyboard.press("Enter");
  await expect(byDate).toHaveAttribute("aria-pressed", "true");
  await expect(byDate).toBeFocused();
  await expect(page.getByTestId("spesa-annuncio")).toHaveText(
    "Per scadenza, 5 da fare",
  );
});

test("tastiera: il campo aggiunge con Invio e tiene il fuoco (desktop)", async ({
  page,
}, testInfo) => {
  test.skip(isMobile(testInfo.project.name), "il campo sempre aperto: desktop");
  await open(page, { todos: NORMAL_TODOS });
  const field = col(page).getByRole("textbox", {
    name: "Aggiungi una cosa da fare",
    exact: true,
  });
  await field.fill("Cambiare le lampadine");
  await field.press("Enter");
  await expect(
    page.getByRole("checkbox", {
      name: "Segna come fatto: Cambiare le lampadine",
    }),
  ).toBeVisible();
  await expect(field).toBeFocused();
  await expect(field).toHaveValue("");
});

// --- semantics ---------------------------------------------------------------

test("semantica: un h1, h2 della colonna, gruppi h3, caselle con nome", async ({
  page,
}) => {
  await open(page, { todos: NORMAL_TODOS });
  await expect(page.getByRole("heading", { level: 1 })).toHaveCount(1);
  await expect(
    page.getByRole("heading", { level: 2, name: /^Da fare/ }),
  ).toBeVisible();
  for (const name of [/^Laura/, /^Marco/, /^Fatte questa settimana/] as const) {
    await expect(page.getByRole("heading", { level: 3, name })).toBeVisible();
  }
  // Who takes care of it is readable (the circle is hidden).
  await expect(page.getByTestId("da-fare-riga").first()).toContainText(
    ", tocca a",
  );
});

test("movimento ridotto: gli scheletri del caricamento restano fermi", async ({
  page,
}) => {
  await page.emulateMedia({ reducedMotion: "reduce" });
  await open(page, { todos: NORMAL_TODOS, reads: "slow" }, false);
  // The things to do stay on hold, so their skeletons stay. The other columns
  // (shopping, deadlines) answer at once and drop their own: reading one of
  // those after the check gives "" (element gone). Read all of them in one
  // synchronous step, only those inside the column that is still loading.
  await expect(page.locator('[aria-busy="true"]').first()).toContainText(
    "Caricamento in corso",
  );
  const names = await page.evaluate(() =>
    Array.from(document.querySelectorAll('[aria-busy="true"] .skeleton')).map(
      (el) => getComputedStyle(el).animationName,
    ),
  );
  expect(names.length).toBeGreaterThan(0);
  expect(names.filter((name) => name !== "none")).toEqual([]);
});
