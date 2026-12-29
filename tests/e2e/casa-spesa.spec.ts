import { createClient } from "@supabase/supabase-js";
import {
  expect,
  test as plain,
  type Browser,
  type BrowserContext,
  type Locator,
  type Page,
  type TestInfo,
} from "@playwright/test";
import {
  signInAs,
  skipReason,
  usersConfigured,
  type TestUserKey,
} from "../fixtures/auth";
import {
  addShopping,
  apiAs,
  clearAllByUi,
  clearTakenByUi,
  HOME_A,
  HOME_B,
  idsOfShopping,
  isPhone,
  readShopping,
  showSpesaField,
  spesaField,
  spesaTitle,
  svuotaButton,
  svuotaSheet,
  takeShopping,
  tearShopping,
  test,
  waitSpesaReady,
  watchRealtime,
} from "../fixtures/spesa";

// Casa · Spesa (#540, A7): one test for every acceptance criterion. Dati L1:
// Nest A (Marco), Latte, Pane, Uova, Mele and Yogurt added in this order, then
// Mele and, a second later, Yogurt taken: 3 to take and 2 taken.
//
// The tests need a seeded database: they are skipped without it. Every test
// starts from empty lists, creates its data through the API and leaves the
// lists empty (fixtures/spesa.ts). Desktop and mobile share the two Nests, so
// the tests run one at a time (lock).

const SAVE_FAILED =
  "Non siamo riusciti a salvare la modifica. Riprova tra qualche secondo.";

// ------------------------------------------------------------------- locators

const toTakeSection = (page: Page) => page.getByTestId("spesa-da-prendere");
const takenSection = (page: Page) => page.getByTestId("spesa-presi");
const titles = (section: Locator) => section.locator(".riga-lista__titolo");
const toast = (page: Page) => page.getByTestId("toast");
// Next.js keeps an empty role="alert" (route announcer) in every page.
const alerts = (page: Page) =>
  page.getByRole("alert").filter({ hasText: /\S/ });
const offlineNote = (page: Page) =>
  page.getByRole("status").filter({ hasText: "Sei senza rete." });
const takenHeading = (page: Page) =>
  page.getByRole("heading", { level: 3, name: /^Prese,/ });
const emptyState = (page: Page) => page.getByTestId("spesa-vuoto");
const confirmDialog = (page: Page) =>
  page.getByRole("alertdialog", { name: "Svuotare tutta la lista?" });
const undoButton = (page: Page) =>
  toast(page).getByRole("button", { name: "Annulla" });

async function openSpesa(
  page: Page,
  baseURL: string | undefined,
  user: TestUserKey = "A",
): Promise<void> {
  await signInAs(page.context(), baseURL as string, user);
  await page.goto("/casa/spesa");
  await waitSpesaReady(page);
}

/** A second browser of the same Nest, with the viewport of the project. */
async function openSecond(
  browser: Browser,
  baseURL: string | undefined,
  testInfo: TestInfo,
  user: TestUserKey,
): Promise<{ context: BrowserContext; page: Page }> {
  const context = await browser.newContext({
    baseURL,
    viewport: testInfo.project.use.viewport ?? undefined,
  });
  const page = await context.newPage();
  await openSpesa(page, baseURL, user);
  return { context, page };
}

/** Dati L1: 3 to take (Latte, Pane, Uova) and 2 taken (Yogurt, then Mele). */
async function seedL1(quantities: Record<string, string> = {}): Promise<void> {
  const named = ["Latte", "Pane", "Uova", "Mele", "Yogurt"].map((name) =>
    quantities[name] ? { name, quantity: quantities[name] } : name,
  );
  await addShopping("A", named);
  await takeShopping("A", ["Mele"]);
  await new Promise((resolve) => setTimeout(resolve, 1100));
  await takeShopping("A", ["Yogurt"]);
}

/** Counts the requests that write to `shopping_items` (insert only). */
function countInserts(page: Page): () => number {
  let count = 0;
  page.on("request", (request) => {
    if (
      request.method() === "POST" &&
      /\/rest\/v1\/shopping_items/.test(request.url())
    ) {
      count += 1;
    }
  });
  return () => count;
}

// ------------------------------------------------------- access and structure

plain.describe("accesso", () => {
  plain("senza sessione /casa/spesa porta a /accesso", async ({ page }) => {
    await page.goto("/casa/spesa");
    await expect(page).toHaveURL(/\/accesso$/);
  });

  plain(
    "l'utente C, senza Nest, viene portato su /onboarding",
    async ({ page, baseURL }) => {
      plain.skip(!usersConfigured("C"), skipReason("C"));
      await signInAs(page.context(), baseURL as string, "C");
      await page.goto("/casa/spesa");
      await expect(page).toHaveURL(/\/onboarding$/);
    },
  );
});

// ----------------------------------------------------------------- struttura

test.describe("struttura", () => {
  test("CA-1: h2 «Spesa» con 3, le righe, «Prese» con 2 e la nota, niente forbici", async ({
    page,
    baseURL,
  }) => {
    await seedL1();
    await openSpesa(page, baseURL);
    await expect(spesaTitle(page)).toHaveAccessibleName("Spesa 3 da prendere");
    await expect(titles(toTakeSection(page))).toHaveText([
      "Latte",
      "Pane",
      "Uova",
    ]);
    const taken = takenSection(page);
    await expect(takenHeading(page)).toHaveAccessibleName("Prese, 2 cose");
    await expect(takenHeading(page)).toHaveText("Prese · 2");
    await expect(titles(taken)).toHaveText(["Yogurt", "Mele"]);
    await expect(
      taken.getByText("Le cose prese spariscono dopo 12 ore."),
    ).toBeVisible();
    await expect(page.getByText("Da prendere", { exact: true })).toHaveCount(0);
    await expect(page.getByText("Presi", { exact: true })).toHaveCount(0);
    await expect(page.locator(".strappo")).toHaveCount(0);
    await expect(page.getByRole("heading", { level: 1 })).toHaveCount(1);
  });

  test("CA-2: la quantità sotto il titolo e il pallino «M»", async ({
    page,
    baseURL,
  }) => {
    await seedL1({ Latte: "2 bottiglie" });
    await openSpesa(page, baseURL);
    const latte = toTakeSection(page)
      .getByRole("listitem")
      .filter({ hasText: "Latte" });
    await expect(latte.locator(".riga-lista__info")).toHaveText("2 bottiglie");
    await expect(latte.locator(".avatar")).toHaveText("M");
  });
});

// ------------------------------------------------------------ il + e il campo

test.describe("il + e il campo", () => {
  test("CA-3: il + apre il campo con il fuoco, i chip senza quelli già in lista (telefono)", async ({
    page,
    baseURL,
  }) => {
    test.skip(!isPhone(page), "telefono");
    await seedL1();
    await openSpesa(page, baseURL);
    const plus = page.getByTestId("spesa-piu");
    await expect(plus).toHaveAttribute("aria-expanded", "false");
    await plus.click();
    await expect(plus).toHaveAttribute("aria-expanded", "true");
    const input = spesaField(page);
    await expect(input).toBeFocused();
    await expect(input).toHaveAttribute("placeholder", "Cosa manca?");
    const chips = page.getByRole("group", { name: "Le più comuni" });
    await expect(chips.getByRole("button")).toHaveText([
      "Frutta",
      "Caffè",
      "Carta igienica",
      // The dog of the Nest (Biscotto) has its own thing
      "Crocchette per Biscotto",
    ]);
    await expect(
      chips.getByRole("button", { name: "Aggiungi Frutta" }),
    ).toBeVisible();
  });

  test("CA-4: «  Detersivo   per i piatti » diventa una cosa, 4 da prendere, campo vuoto con il fuoco", async ({
    page,
    baseURL,
  }) => {
    await seedL1();
    await openSpesa(page, baseURL);
    await showSpesaField(page);
    const input = spesaField(page);
    await input.fill("  Detersivo   per i piatti ");
    await input.press("Enter");
    await expect(titles(toTakeSection(page)).last()).toHaveText(
      "Detersivo per i piatti",
    );
    await expect(spesaTitle(page)).toHaveAccessibleName("Spesa 4 da prendere");
    await expect(input).toHaveValue("");
    await expect(input).toBeFocused();
    await expect
      .poll(async () => (await readShopping("A")).toTake)
      .toContain("Detersivo per i piatti");
  });

  test("CA-5: le virgole dividono, il doppione dà il toast, 5 da prendere", async ({
    page,
    baseURL,
  }) => {
    await seedL1();
    await openSpesa(page, baseURL);
    await showSpesaField(page);
    const input = spesaField(page);
    await input.fill("carta da forno, limoni,, latte, Limoni");
    await input.press("Enter");
    await expect(titles(toTakeSection(page))).toHaveText([
      "Latte",
      "Pane",
      "Uova",
      "carta da forno",
      "limoni",
    ]);
    await expect(toast(page)).toHaveText("Latte è già in lista.");
    await expect(spesaTitle(page)).toHaveAccessibleName("Spesa 5 da prendere");
    await expect
      .poll(async () => (await readShopping("A")).toTake)
      .toEqual(["Latte", "Pane", "Uova", "carta da forno", "limoni"]);
  });

  test("CA-6: campo vuoto, spazi o «, ,» non partono; 81 caratteri diventano 80", async ({
    page,
    baseURL,
  }) => {
    await seedL1();
    await openSpesa(page, baseURL);
    await showSpesaField(page);
    const inserts = countInserts(page);
    const input = spesaField(page);
    await input.press("Enter");
    await input.fill("    ");
    await input.press("Enter");
    await input.fill(", ,");
    await input.press("Enter");
    await input.fill("a".repeat(81));
    await expect(input).toHaveValue("a".repeat(80));
    await input.fill("");
    // Nothing left the page: wait for a refetch-free moment, then count.
    await expect.poll(() => inserts()).toBe(0);
    await expect(titles(toTakeSection(page))).toHaveCount(3);
  });

  test("CA-7: Esc chiude il campo, il fuoco torna sul +, il testo resta (telefono)", async ({
    page,
    baseURL,
  }) => {
    test.skip(!isPhone(page), "telefono");
    await seedL1();
    await openSpesa(page, baseURL);
    await showSpesaField(page);
    const inserts = countInserts(page);
    const input = spesaField(page);
    await input.fill("Lampadine");
    await input.press("Escape");
    await expect(spesaField(page)).toHaveCount(0);
    const plus = page.getByTestId("spesa-piu");
    await expect(plus).toBeFocused();
    await expect(plus).toHaveAttribute("aria-expanded", "false");
    await plus.click();
    await expect(spesaField(page)).toHaveValue("Lampadine");
    expect(inserts()).toBe(0);
  });

  test("CA-8: un insert che risponde 500 toglie la riga, dà il toast e rimette il testo", async ({
    page,
    baseURL,
  }) => {
    await seedL1();
    await openSpesa(page, baseURL);
    await showSpesaField(page);
    await page.route(/\/rest\/v1\/shopping_items/, async (route) => {
      if (route.request().method() === "POST") {
        await route.fulfill({
          status: 500,
          contentType: "application/json",
          headers: { "access-control-allow-origin": "*" },
          body: JSON.stringify({ code: "XX000", message: "boom" }),
        });
        return;
      }
      await route.continue();
    });
    const input = spesaField(page);
    await input.fill("Lampadine");
    await input.press("Enter");
    await expect(toast(page)).toHaveText(SAVE_FAILED);
    await expect(titles(toTakeSection(page))).toHaveText([
      "Latte",
      "Pane",
      "Uova",
    ]);
    await expect(input).toHaveValue("Lampadine");
  });
});

// -------------------------------------------------------------------- spunta

test.describe("spunta", () => {
  test("CA-9: il tondo si riempie subito, dopo l'attesa Latte è la prima di «Prese»", async ({
    page,
    baseURL,
  }) => {
    await seedL1();
    await openSpesa(page, baseURL);
    await page.getByRole("checkbox", { name: "Preso: Latte" }).click();
    // The name changes with the tick: «Rimetti in lista: Latte».
    await expect(
      page.getByRole("checkbox", { name: "Rimetti in lista: Latte" }),
    ).toBeChecked();
    await expect(titles(toTakeSection(page)).first()).toHaveText("Latte");
    await expect(titles(takenSection(page)).first()).toHaveText("Latte");
    await expect(takenHeading(page)).toHaveText("Prese · 3");
    await expect(spesaTitle(page)).toHaveAccessibleName("Spesa 2 da prendere");
    await expect
      .poll(async () => (await readShopping("A")).taken)
      .toEqual(["Latte", "Yogurt", "Mele"]);
  });

  test("CA-10: «Rimetti in lista: Mele» la porta per ultima tra quelle da prendere", async ({
    page,
    baseURL,
  }) => {
    await seedL1();
    await openSpesa(page, baseURL);
    await page
      .getByRole("checkbox", { name: "Rimetti in lista: Mele" })
      .click();
    await expect(titles(toTakeSection(page))).toHaveText([
      "Latte",
      "Pane",
      "Uova",
      "Mele",
    ]);
    await expect
      .poll(async () => (await readShopping("A")).toTake)
      .toEqual(["Latte", "Pane", "Uova", "Mele"]);
  });

  test("CA-11: con tutto preso c'è «Tutto preso» e «Prese» con 5", async ({
    page,
    baseURL,
  }) => {
    await seedL1();
    await takeShopping("A", ["Latte", "Pane", "Uova"]);
    await openSpesa(page, baseURL);
    await expect(page.getByTestId("spesa-tutto-preso")).toHaveText(
      "Tutto preso",
    );
    await expect(toTakeSection(page)).toHaveCount(0);
    await expect(takenHeading(page)).toHaveText("Prese · 5");
  });
});

// -------------------------------------------------------------------- Svuota

test.describe("Svuota", () => {
  test("CA-12: il foglio «Svuota la lista» con le due scelte e i numeri", async ({
    page,
    baseURL,
  }) => {
    await seedL1();
    await openSpesa(page, baseURL);
    await svuotaButton(page).click();
    const sheet = svuotaSheet(page);
    await expect(sheet).toBeVisible();
    const taken = sheet.getByRole("radio", { name: /^Togli le cose prese/ });
    await expect(taken).toBeChecked();
    await expect(taken).toContainText("2 cose. Quelle da prendere restano.");
    await expect(
      sheet.getByRole("radio", { name: /^Svuota tutta la lista/ }),
    ).toContainText("5 cose: le 3 da prendere e le 2 prese.");
    await expect(sheet.getByTestId("sheet-azione-piede")).toHaveText(
      "Togli le cose prese",
    );
    await expect(sheet.getByTestId("sheet-annulla")).toHaveText("Annulla");
  });

  test("CA-13: «Togli le cose prese» senza conferma, toast per 10 secondi", async ({
    page,
    baseURL,
  }) => {
    await seedL1();
    await openSpesa(page, baseURL);
    await page.clock.install();
    await clearTakenByUi(page);
    await expect(confirmDialog(page)).toHaveCount(0);
    await expect(svuotaSheet(page)).toHaveCount(0);
    await expect(takenSection(page)).toHaveCount(0);
    await expect(toast(page)).toContainText("2 cose tolte dalla lista.");
    await expect(undoButton(page)).toBeVisible();
    await expect
      .poll(async () => await readShopping("A"))
      .toEqual({ toTake: ["Latte", "Pane", "Uova"], taken: [] });
    await page.clock.runFor(9000);
    await expect(toast(page)).toBeVisible();
    await page.clock.runFor(2000);
    await expect(toast(page)).toHaveCount(0);
  });

  test("CA-14: «Annulla» rimette Mele e Yogurt in «Prese»", async ({
    page,
    baseURL,
  }) => {
    await seedL1();
    await openSpesa(page, baseURL);
    await clearTakenByUi(page);
    await expect(takenSection(page)).toHaveCount(0);
    await undoButton(page).click();
    await expect(titles(takenSection(page))).toHaveText(["Yogurt", "Mele"]);
    await expect
      .poll(async () => (await readShopping("A")).taken)
      .toEqual(["Yogurt", "Mele"]);
  });

  test("CA-15: «Svuota tutta la lista» chiede la conferma con i numeri", async ({
    page,
    baseURL,
  }) => {
    await seedL1();
    await openSpesa(page, baseURL);
    await svuotaButton(page).click();
    const sheet = svuotaSheet(page);
    await sheet.getByRole("radio", { name: /^Svuota tutta la lista/ }).click();
    await sheet.getByTestId("sheet-azione-piede").click();
    const dialog = confirmDialog(page);
    await expect(dialog).toBeVisible();
    await expect(dialog).toContainText(
      "Tolgo 5 cose, anche le 3 ancora da prendere. Vale per tutti nel Nest. Subito dopo puoi ancora annullare.",
    );
    await expect(dialog.getByRole("button", { name: "Annulla" })).toBeVisible();
    await expect(
      dialog.getByRole("button", { name: "Svuota tutto" }),
    ).toBeVisible();
  });

  test("CA-16: «Svuota tutto» svuota il Nest, lista vuota e toast", async ({
    page,
    baseURL,
  }) => {
    await seedL1();
    await openSpesa(page, baseURL);
    await clearAllByUi(page);
    await expect(emptyState(page)).toBeVisible();
    await expect(
      emptyState(page).getByRole("heading", {
        name: isPhone(page) ? "La lista è vuota" : "La spesa è vuota",
      }),
    ).toBeVisible();
    await expect(svuotaButton(page)).toHaveCount(0);
    await expect(toast(page)).toContainText("Lista svuotata: 5 cose tolte.");
    await expect(undoButton(page)).toBeVisible();
    await expect
      .poll(async () => await readShopping("A"))
      .toEqual({ toTake: [], taken: [] });
    if (isPhone(page)) {
      await expect(
        emptyState(page).getByRole("button", { name: "Aggiungi alla spesa" }),
      ).toBeVisible();
      await expect(
        emptyState(page).getByText(
          "Scrivi la prima cosa che manca: la vedono tutti, subito.",
        ),
      ).toBeVisible();
    }
  });

  test("CA-17: «Annulla» del toast rimette tutto nello stesso ordine", async ({
    page,
    baseURL,
  }) => {
    await seedL1();
    await openSpesa(page, baseURL);
    await clearAllByUi(page);
    await expect(emptyState(page)).toBeVisible();
    await undoButton(page).click();
    await expect(titles(toTakeSection(page))).toHaveText([
      "Latte",
      "Pane",
      "Uova",
    ]);
    await expect(titles(takenSection(page))).toHaveText(["Yogurt", "Mele"]);
    await expect
      .poll(async () => await readShopping("A"))
      .toEqual({
        toTake: ["Latte", "Pane", "Uova"],
        taken: ["Yogurt", "Mele"],
      });
  });

  test("CA-18: «Annulla» della conferma non toglie niente e il fuoco torna su «Svuota»", async ({
    page,
    baseURL,
  }) => {
    await seedL1();
    await openSpesa(page, baseURL);
    let calls = 0;
    await page.route(/\/rpc\/clear_shopping_list/, async (route) => {
      calls += 1;
      await route.continue();
    });
    await svuotaButton(page).click();
    const sheet = svuotaSheet(page);
    await sheet.getByRole("radio", { name: /^Svuota tutta la lista/ }).click();
    await sheet.getByTestId("sheet-azione-piede").click();
    await confirmDialog(page).getByRole("button", { name: "Annulla" }).click();
    await expect(confirmDialog(page)).toHaveCount(0);
    await expect(svuotaButton(page)).toBeFocused();
    await expect(titles(toTakeSection(page))).toHaveCount(3);
    expect(calls).toBe(0);
    expect(await readShopping("A")).toEqual({
      toTake: ["Latte", "Pane", "Uova"],
      taken: ["Yogurt", "Mele"],
    });
  });

  test("CA-19: senza cose prese «Togli le cose prese» è disattivata", async ({
    page,
    baseURL,
  }) => {
    await addShopping("A", ["Latte", "Pane", "Uova"]);
    await openSpesa(page, baseURL);
    await svuotaButton(page).click();
    const sheet = svuotaSheet(page);
    const taken = sheet.getByRole("radio", { name: /^Togli le cose prese/ });
    await expect(taken).toHaveAttribute("aria-disabled", "true");
    await expect(taken).toContainText("Nessuna cosa presa.");
    await expect(
      sheet.getByRole("radio", { name: /^Svuota tutta la lista/ }),
    ).toBeChecked();
    await expect(sheet.getByTestId("sheet-azione-piede")).toHaveText(
      "Svuota tutta la lista",
    );
  });

  test("CA-20: se clear_shopping_list risponde 500 la lista resta e c'è il toast", async ({
    page,
    baseURL,
  }) => {
    await seedL1();
    await openSpesa(page, baseURL);
    await page.route(/\/rpc\/clear_shopping_list/, async (route) => {
      await route.fulfill({
        status: 500,
        contentType: "application/json",
        headers: { "access-control-allow-origin": "*" },
        body: JSON.stringify({ code: "XX000", message: "boom" }),
      });
    });
    await clearAllByUi(page);
    await expect(toast(page)).toHaveText(SAVE_FAILED);
    await expect(page.getByTestId("spesa-riga")).toHaveCount(5);
    await expect(confirmDialog(page)).toHaveCount(0);
  });

  test("CA-21: due browser, lo svuotamento arriva al secondo entro 5 secondi", async ({
    page,
    browser,
    baseURL,
  }, testInfo) => {
    test.slow();
    await seedL1();
    const realtimeListens = watchRealtime(page);
    await openSpesa(page, baseURL);
    const second = await openSecond(browser, baseURL, testInfo, "A");
    try {
      await expect.poll(realtimeListens, { timeout: 20_000 }).toBe(true);
      await clearAllByUi(page);
      await expect(emptyState(second.page)).toBeVisible({ timeout: 5000 });
      await expect(emptyState(second.page).getByRole("heading")).toHaveText(
        isPhone(second.page) ? "La lista è vuota" : "La spesa è vuota",
      );
    } finally {
      await second.context.close();
    }
  });

  test("CA-22: restore lenta di un secondo, «Annulla» e ricarico subito: le 5 cose tornano", async ({
    page,
    baseURL,
  }) => {
    await seedL1();
    await page.addInitScript(() => {
      const original = window.fetch.bind(window);
      window.fetch = (input, init) => {
        const url =
          typeof input === "string"
            ? input
            : input instanceof URL
              ? input.href
              : input.url;
        if (!url.includes("/rpc/restore_shopping_items") || init?.keepalive) {
          return original(input, init);
        }
        return new Promise<Response>((resolve, reject) => {
          window.setTimeout(() => {
            original(input, init).then(resolve, reject);
          }, 1000);
        });
      };
    });
    await openSpesa(page, baseURL);
    await clearAllByUi(page);
    await expect(emptyState(page)).toBeVisible();
    await undoButton(page).click();
    await page.reload();
    await expect
      .poll(async () => await readShopping("A"), { timeout: 10_000 })
      .toEqual({
        toTake: ["Latte", "Pane", "Uova"],
        taken: ["Yogurt", "Mele"],
      });
  });
});

// ------------------------------------------------------ vuota e dodici ore

test.describe("lista vuota e 12 ore", () => {
  test("CA-23: il pulsante del vuoto apre il campo con il fuoco (telefono)", async ({
    page,
    baseURL,
  }) => {
    test.skip(!isPhone(page), "telefono");
    await openSpesa(page, baseURL);
    await expect(emptyState(page)).toBeVisible();
    await emptyState(page)
      .getByRole("button", { name: "Aggiungi alla spesa" })
      .click();
    await expect(spesaField(page)).toBeFocused();
    await expect(page.getByTestId("spesa-piu")).toHaveAttribute(
      "aria-expanded",
      "true",
    );
  });

  test("CA-24: passate le 12 ore le cose prese spariscono da sole", async ({
    page,
    baseURL,
  }) => {
    test.slow();
    await seedL1();
    const realtimeListens = watchRealtime(page);
    await openSpesa(page, baseURL);
    await expect.poll(realtimeListens, { timeout: 20_000 }).toBe(true);
    const admin = createClient(
      process.env.NEXT_PUBLIC_SUPABASE_URL as string,
      process.env.SUPABASE_SECRET_KEY as string,
      { auth: { persistSession: false } },
    );
    const at = new Date(Date.now() + (12 * 60 + 1) * 60_000).toISOString();
    const { error } = await admin.rpc("run_shopping_purge", {
      p_household_id: HOME_A,
      p_at: at,
    });
    expect(error).toBeNull();
    await expect(takenSection(page)).toHaveCount(0, { timeout: 10_000 });
    await expect(titles(toTakeSection(page))).toHaveText([
      "Latte",
      "Pane",
      "Uova",
    ]);
  });
});

// ----------------------------------------------- righe in dissolvenza (#1078)

/** Holds the fade of the rows, to look at the page while they leave. */
async function slowFade(page: Page): Promise<void> {
  await page.addStyleTag({
    content:
      ".riga-lista.riga-lista--esce { animation-duration: 60s !important; }",
  });
}

const leavingRows = (page: Page) => page.locator(".riga-lista--esce");

/** `finish()` fires `animationend` as a real end does. */
async function endFade(page: Page): Promise<void> {
  await leavingRows(page).evaluateAll((nodes) =>
    nodes.forEach((node) => node.getAnimations().forEach((a) => a.finish())),
  );
  await expect(leavingRows(page)).toHaveCount(0);
}

test.describe("dissolvenza e fuoco (#1078)", () => {
  test("«Togli le cose prese»: le prese escono in dissolvenza, «Annulla» le tiene", async ({
    page,
    baseURL,
  }) => {
    await seedL1();
    await openSpesa(page, baseURL);
    await slowFade(page);
    await clearTakenByUi(page);
    await expect(leavingRows(page)).toHaveCount(2);
    await expect(page.locator("li[inert]")).toHaveCount(2);
    // «Svuota» is still there and keeps the focus: the list is not empty.
    await expect(svuotaButton(page)).toBeFocused();
    await undoButton(page).click();
    await expect(leavingRows(page)).toHaveCount(0);
    await expect(titles(takenSection(page))).toHaveText(["Yogurt", "Mele"]);
  });

  test("«Svuota tutto»: lo stato vuoto compare dopo l'uscita delle righe, il fuoco non si perde", async ({
    page,
    baseURL,
  }) => {
    await seedL1();
    await openSpesa(page, baseURL);
    await slowFade(page);
    await clearAllByUi(page);
    await expect(leavingRows(page)).toHaveCount(5);
    await expect(emptyState(page)).toHaveCount(0);
    const target = isPhone(page)
      ? page.getByRole("heading", { level: 2, name: "Spesa", exact: true })
      : spesaField(page);
    await expect(target).toBeFocused();
    await endFade(page);
    await expect(emptyState(page)).toBeVisible();
    await expect(svuotaButton(page)).toHaveCount(0);
    await expect(target).toBeFocused();
  });

  test("tolta da altri la riga con il fuoco, il fuoco va sul titolo", async ({
    page,
    baseURL,
  }) => {
    await seedL1();
    const realtimeListens = watchRealtime(page);
    await openSpesa(page, baseURL);
    await expect.poll(realtimeListens, { timeout: 20_000 }).toBe(true);
    await slowFade(page);
    await page
      .getByRole("checkbox", { name: "Rimetti in lista: Mele" })
      .focus();
    await tearShopping("A");
    await expect(leavingRows(page)).toHaveCount(2, { timeout: 10_000 });
    await expect(spesaTitle(page)).toBeFocused();
  });

  test("il foglio si apre con il fuoco sulla scheda scelta", async ({
    page,
    baseURL,
  }) => {
    await seedL1();
    await openSpesa(page, baseURL);
    await svuotaButton(page).click();
    await expect(
      svuotaSheet(page).getByRole("radio", { name: /^Togli le cose prese/ }),
    ).toBeFocused();
  });

  test("senza cose prese il fuoco va sulla scheda «Svuota tutta la lista»", async ({
    page,
    baseURL,
  }) => {
    await addShopping("A", ["Latte"]);
    await openSpesa(page, baseURL);
    await svuotaButton(page).click();
    await expect(
      svuotaSheet(page).getByRole("radio", { name: /^Svuota tutta la lista/ }),
    ).toBeFocused();
  });
});

// ------------------------------------------------------------------ senza rete

test.describe("senza rete", () => {
  test("CA-25: offline si aggiunge e si spunta, tornata la rete tutto parte", async ({
    page,
    baseURL,
  }) => {
    await seedL1();
    await openSpesa(page, baseURL);
    await showSpesaField(page);
    await page.context().setOffline(true);
    const input = spesaField(page);
    await input.fill("Lampadine");
    await input.press("Enter");
    await page.getByRole("checkbox", { name: "Preso: Pane" }).click();
    await expect(offlineNote(page)).toContainText("Sei senza rete.");
    await expect(page.getByRole("button", { name: "Riprova" })).toHaveCount(0);
    await expect(
      toTakeSection(page)
        .getByRole("listitem")
        .filter({ hasText: "Lampadine" })
        .locator(".riga-lista__info"),
    ).toHaveText("In attesa di connessione");
    await expect(
      takenSection(page)
        .getByRole("listitem")
        .filter({ hasText: "Pane" })
        .locator(".riga-lista__info"),
    ).toHaveText("Preso da te · in attesa di connessione");
    await page.context().setOffline(false);
    await expect(offlineNote(page)).toHaveCount(0, { timeout: 5000 });
    await expect(page.getByText("in attesa di connessione")).toHaveCount(0, {
      timeout: 5000,
    });
    await expect
      .poll(async () => await readShopping("A"))
      .toEqual({
        toTake: ["Latte", "Uova", "Lampadine"],
        taken: ["Pane", "Yogurt", "Mele"],
      });
  });

  test("CA-26: offline «Svuota tutta la lista» è disattivata, «Togli le cose prese» parte al ritorno", async ({
    page,
    baseURL,
  }) => {
    await seedL1();
    await openSpesa(page, baseURL);
    await page.context().setOffline(true);
    await svuotaButton(page).click();
    const sheet = svuotaSheet(page);
    const all = sheet.getByRole("radio", { name: /^Svuota tutta la lista/ });
    await expect(all).toHaveAttribute("aria-disabled", "true");
    await expect(all).toContainText("Serve la connessione.");
    await sheet.getByTestId("sheet-azione-piede").click();
    await expect(takenSection(page)).toHaveCount(0);
    await page.context().setOffline(false);
    await expect
      .poll(async () => await readShopping("A"), { timeout: 5000 })
      .toEqual({ toTake: ["Latte", "Pane", "Uova"], taken: [] });
  });
});

// ------------------------------------------------------------- computer 1280

test.describe("computer", () => {
  test("CA-27: la voce Spesa, il titolo con «Svuota» e il campo con il suggerimento «N»", async ({
    page,
    baseURL,
  }) => {
    test.skip(isPhone(page), "computer");
    await seedL1();
    await openSpesa(page, baseURL);
    const nav = page.getByRole("navigation", { name: "Sezioni di Casa" });
    const entry = nav.getByRole("link", { name: /^Spesa/ });
    await expect(entry).toHaveAttribute("aria-current", "page");
    await expect(entry).toContainText("3 da prendere");
    await expect(spesaTitle(page)).toHaveText("Spesa 3 da prendere");
    await expect(svuotaButton(page)).toBeVisible();
    await expect(page.getByTestId("spesa-piu")).toHaveCount(0);
    await expect(spesaField(page)).toBeVisible();
    await expect(page.locator(".campo-rapido-2 kbd.tasto")).toHaveText("N");
    await expect(takenHeading(page)).toBeVisible();
  });

  test("CA-28: lista vuota, testo del computer, niente pulsante e fuoco nel campo", async ({
    page,
    baseURL,
  }) => {
    test.skip(isPhone(page), "computer");
    await openSpesa(page, baseURL);
    await expect(
      emptyState(page).getByText("La spesa è vuota", { exact: true }),
    ).toBeVisible();
    await expect(
      emptyState(page).getByText(
        "Scrivi qui sopra la prima cosa. Con una virgola ne aggiungi più di una: «latte, pane, uova».",
      ),
    ).toBeVisible();
    await expect(emptyState(page).getByRole("button")).toHaveCount(0);
    await expect(spesaField(page)).toBeFocused();
  });

  test("CA-29: N porta il fuoco nel campo; con il fuoco nel campo scrive «n»", async ({
    page,
    baseURL,
  }) => {
    test.skip(isPhone(page), "computer");
    await seedL1();
    await openSpesa(page, baseURL);
    await page.getByRole("heading", { level: 1 }).evaluate((node) => {
      (node as HTMLElement).focus();
    });
    await page.keyboard.press("n");
    await expect(spesaField(page)).toBeFocused();
    await page.keyboard.press("n");
    await expect(spesaField(page)).toHaveValue("n");
  });

  test("CA-30: «Togli le cose prese» e «Svuota tutto» danno gli stessi risultati", async ({
    page,
    baseURL,
  }) => {
    await seedL1();
    await openSpesa(page, baseURL);
    await clearTakenByUi(page);
    await expect(toast(page)).toContainText("2 cose tolte dalla lista.");
    await clearAllByUi(page);
    await expect(toast(page)).toContainText("Lista svuotata: 3 cose tolte.");
    await expect
      .poll(async () => await readShopping("A"))
      .toEqual({ toTake: [], taken: [] });
  });
});

// ------------------------------------------------------ isolamento e privacy

test.describe("isolamento e privacy", () => {
  test("CA-31: Giulia non vede le cose del Nest A, né nel documento né nelle risposte", async ({
    page,
    baseURL,
  }) => {
    await seedL1();
    const ids = await idsOfShopping("A");
    expect(ids).toHaveLength(5);
    // The raw text of every response (the document with its RSC payload, where
    // the quotes are escaped, and the calls to the API), not only the DOM.
    const bodies: string[] = [];
    page.on("response", async (response) => {
      try {
        const type = response.headers()["content-type"] ?? "";
        if (/image|font|css|javascript/.test(type)) return;
        bodies.push(await response.text());
      } catch {
        // a redirect or a closed page has no body
      }
    });
    await openSpesa(page, baseURL, "B");
    await expect(page.getByTestId("spesa-riga")).toHaveCount(0);
    const all = [await page.content(), ...bodies].join("\n");
    for (const name of ["Latte", "Pane", "Uova", "Mele", "Yogurt"]) {
      expect(all, `${name} nelle risposte di rete`).not.toMatch(
        new RegExp(`name\\\\*":\\\\*"${name}\\\\*"`),
      );
      await expect(
        page.getByRole("listitem").filter({ hasText: name }),
      ).toHaveCount(0);
    }
    for (const id of ids)
      expect(all, "id di una cosa del Nest A").not.toContain(id);
    expect(all).not.toContain(HOME_A);
  });

  test("CA-32: Giulia non può svuotare né rimettere le cose del Nest A", async () => {
    await seedL1();
    const marco = await apiAs("A");
    const { data: removed, error } = await marco.rpc("clear_shopping_list");
    expect(error).toBeNull();
    const ids = (removed ?? []).map((row) => row.id);
    expect(ids).toHaveLength(5);
    const giulia = await apiAs("B");
    const clear = await giulia.rpc("clear_shopping_list");
    expect(clear.error).toBeNull();
    const restore = await giulia.rpc("restore_shopping_items", {
      item_ids: ids,
    });
    expect(restore.error).not.toBeNull();
    expect(await readShopping("A")).toEqual({ toTake: [], taken: [] });
    // The Nest A gets its things back only with its own session.
    const back = await marco.rpc("restore_shopping_items", { item_ids: ids });
    expect(back.error).toBeNull();
    await expect
      .poll(async () => (await readShopping("A")).toTake.length)
      .toBe(3);
    expect((await readShopping("A")).taken).toHaveLength(2);
    expect(await idsOfShopping("A")).toHaveLength(5);
    expect(await idsOfShopping("A")).toEqual(expect.arrayContaining(ids));
    expect(HOME_B).not.toBe(HOME_A);
  });

  test("CA-33: nel browser non resta il nome né l'id delle cose", async ({
    page,
    baseURL,
  }) => {
    test.slow();
    await seedL1();
    const ids = await idsOfShopping("A");
    const names = ["Latte", "Pane", "Uova", "Mele", "Yogurt", "Lampadine"];
    const inBrowser = () =>
      page.evaluate(async () => {
        const databases = (await indexedDB.databases?.()) ?? [];
        const caches_ = "caches" in window ? await caches.keys() : [];
        return JSON.stringify([
          { ...localStorage },
          { ...sessionStorage },
          document.cookie,
          databases.map((db) => db.name),
          caches_,
        ]);
      });
    const expectClean = async (label: string) => {
      const stored = await inBrowser();
      for (const name of names) {
        expect(stored, `${label}: ${name}`).not.toContain(name);
      }
      for (const id of ids) expect(stored, `${label}: id`).not.toContain(id);
    };
    await openSpesa(page, baseURL);
    await expectClean("dopo la lettura");
    await clearTakenByUi(page);
    await expect(takenSection(page)).toHaveCount(0);
    await clearAllByUi(page);
    await expect(emptyState(page)).toBeVisible();
    await expectClean("dopo lo svuotamento");
    expect(await readShopping("A")).toEqual({ toTake: [], taken: [] });

    // Offline (CA-25): the queue that waits for the network is not kept in the
    // browser either.
    await undoButton(page).click();
    await expect(toTakeSection(page)).toBeVisible();
    await page.context().setOffline(true);
    await showSpesaField(page);
    const input = spesaField(page);
    await input.fill("Lampadine");
    await input.press("Enter");
    await page.getByRole("checkbox", { name: "Preso: Pane" }).click();
    await expect(offlineNote(page)).toContainText("Sei senza rete.");
    await expectClean("offline");
    await page.context().setOffline(false);
    await expect(offlineNote(page)).toHaveCount(0, { timeout: 5000 });
    await expectClean("tornata la rete");
  });
});

// --------------------------------------------------- caricamento e errore

test.describe("caricamento ed errore", () => {
  test("durante la lettura si vede un contenitore aria-busy e niente «Svuota»", async ({
    page,
    baseURL,
  }) => {
    await seedL1();
    await signInAs(page.context(), baseURL as string, "A");
    // The reading waits until the checks of the loading state are done.
    let release: () => void = () => {};
    const gate = new Promise<void>((resolve) => {
      release = resolve;
    });
    await page.route(/\/rest\/v1\/shopping_items/, async (route) => {
      await gate;
      await route.continue();
    });
    await page.goto("/casa/spesa");
    // Visible only: while the page streams in, a hidden copy of the container
    // can exist for an instant (#817, #1085).
    const busy = page.getByTestId("spesa-caricamento").filter({
      visible: true,
    });
    await expect(busy).toHaveAttribute("aria-busy", "true");
    await expect(busy).toContainText("Caricamento in corso");
    await expect(svuotaButton(page)).toHaveCount(0);
    release();
    await waitSpesaReady(page);
    await expect(svuotaButton(page)).toBeVisible();
  });

  test("una spunta rifiutata dal server rimette la riga com'era", async ({
    page,
    baseURL,
  }) => {
    await seedL1();
    await openSpesa(page, baseURL);
    await page.route(/\/rest\/v1\/shopping_items/, async (route) => {
      if (route.request().method() === "PATCH") {
        await route.fulfill({
          status: 403,
          contentType: "application/json",
          headers: { "access-control-allow-origin": "*" },
          body: JSON.stringify({ code: "42501", message: "denied" }),
        });
        return;
      }
      await route.continue();
    });
    await page.getByRole("checkbox", { name: "Preso: Latte" }).click();
    await expect(toast(page)).toHaveText(SAVE_FAILED);
    await expect(titles(toTakeSection(page))).toHaveText([
      "Latte",
      "Pane",
      "Uova",
    ]);
    await expect(alerts(page)).toHaveCount(0);
  });
});

// ------------------------------------------------------------ tempo reale

test.describe("tempo reale", () => {
  test("quello che Paolo aggiunge compare da Giulia entro 5 secondi", async ({
    page,
    browser,
    baseURL,
  }, testInfo) => {
    test.slow();
    await addShopping("B", ["Biscotti"]);
    const realtimeListens = watchRealtime(page);
    await openSpesa(page, baseURL, "B");
    await expect.poll(realtimeListens, { timeout: 20_000 }).toBe(true);
    const second = await openSecond(browser, baseURL, testInfo, "B2");
    try {
      await showSpesaField(second.page);
      const input = spesaField(second.page);
      await input.fill("Yogurt");
      await input.press("Enter");
      await expect(titles(toTakeSection(page))).toHaveText(
        ["Biscotti", "Yogurt"],
        { timeout: 5000 },
      );
      await expect(spesaTitle(page)).toHaveAccessibleName(
        "Spesa 2 da prendere",
      );
    } finally {
      await second.context.close();
    }
  });

  test("senza il canale del tempo reale la pagina rilegge da sola entro 5 secondi", async ({
    page,
    browser,
    baseURL,
  }, testInfo) => {
    await addShopping("B", ["Biscotti"]);
    // The realtime socket is closed as soon as it opens: only the re-read of
    // the page is left.
    await page.routeWebSocket(/\/realtime\/v1\/websocket/, (socket) => {
      void socket.close();
    });
    await openSpesa(page, baseURL, "B");
    await expect(titles(toTakeSection(page))).toHaveText(["Biscotti"]);
    const second = await openSecond(browser, baseURL, testInfo, "B2");
    try {
      await showSpesaField(second.page);
      const input = spesaField(second.page);
      await input.fill("Yogurt");
      await input.press("Enter");
      await expect(titles(toTakeSection(page))).toHaveText(
        ["Biscotti", "Yogurt"],
        { timeout: 5000 },
      );
    } finally {
      await second.context.close();
    }
  });

  test("il «Preso», «Togli le cose prese» e «Annulla» di Paolo arrivano a Giulia entro 5 secondi", async ({
    page,
    browser,
    baseURL,
  }, testInfo) => {
    test.slow();
    await addShopping("B", ["Yogurt", "Biscotti", "Mele"]);
    const realtimeListens = watchRealtime(page);
    await openSpesa(page, baseURL, "B");
    await expect.poll(realtimeListens, { timeout: 20_000 }).toBe(true);
    const second = await openSecond(browser, baseURL, testInfo, "B2");
    try {
      await second.page
        .getByRole("checkbox", { name: "Preso: Yogurt" })
        .click();
      await expect(titles(takenSection(second.page))).toHaveText(["Yogurt"]);
      await expect(titles(takenSection(page))).toHaveText(["Yogurt"], {
        timeout: 5000,
      });
      await expect(titles(toTakeSection(page))).toHaveText([
        "Biscotti",
        "Mele",
      ]);

      await clearTakenByUi(second.page);
      await expect(takenSection(page)).toHaveCount(0, { timeout: 5000 });
      await expect(titles(toTakeSection(page))).toHaveText([
        "Biscotti",
        "Mele",
      ]);

      await undoButton(second.page).click();
      await expect(titles(takenSection(page))).toHaveText(["Yogurt"], {
        timeout: 5000,
      });
    } finally {
      await second.context.close();
    }
  });

  test("una modifica altrui che toglie la riga a fuoco sposta il fuoco sul titolo «Spesa»", async ({
    page,
    baseURL,
  }) => {
    test.slow();
    await addShopping("A", ["Latte", "Pane"]);
    await takeShopping("A", ["Pane"]);
    const realtimeListens = watchRealtime(page);
    await openSpesa(page, baseURL, "A");
    const pane = page.getByRole("checkbox", { name: "Rimetti in lista: Pane" });
    await pane.focus();
    await expect(pane).toBeFocused();
    // The change is made only when the server is already watching the table.
    await expect.poll(realtimeListens, { timeout: 20_000 }).toBe(true);
    await tearShopping("A");
    await expect(takenSection(page)).toHaveCount(0, { timeout: 6000 });
    await expect(spesaTitle(page)).toBeFocused();
  });
});

// ------------------------------------------------- errore di lettura e Riprova

/** Every read and write of the things answers 500 until `unroute` is called. */
async function failShoppingReads(page: Page): Promise<() => Promise<void>> {
  const pattern = /\/rest\/v1\/shopping_items/;
  await page.route(pattern, async (route) => {
    if (route.request().method() === "OPTIONS") {
      await route.continue();
      return;
    }
    await route.fulfill({
      status: 500,
      contentType: "application/json",
      headers: {
        "access-control-allow-origin": "*",
        "access-control-allow-headers": "*",
      },
      body: JSON.stringify({ code: "XX000", message: "boom internal detail" }),
    });
  });
  return () => page.unroute(pattern);
}

test.describe("errore di lettura", () => {
  test("telefono: errore di pagina, nessun dettaglio tecnico; «Riprova» a lettura tornata mostra la lista", async ({
    page,
    baseURL,
  }) => {
    test.skip(!isPhone(page), "Caso a 390 px");
    await addShopping("A", ["Latte"]);
    const restore = await failShoppingReads(page);
    await signInAs(page.context(), baseURL as string, "A");
    await page.goto("/casa/spesa");
    const error = alerts(page);
    await expect(error).toContainText("Questa pagina non si è caricata", {
      timeout: 20_000,
    });
    await expect(error).toContainText(
      "Controlla la connessione e riprova. Se il problema resta, torna a Oggi.",
    );
    await expect(error.getByRole("button", { name: "Riprova" })).toBeVisible();
    await expect(error).not.toContainText("boom");
    await expect(error).not.toContainText("XX000");
    await expect(page.getByText("Latte")).toHaveCount(0);
    await expect(svuotaButton(page)).toHaveCount(0);

    await restore();
    await error.getByRole("button", { name: "Riprova" }).click();
    await waitSpesaReady(page);
    await expect(titles(toTakeSection(page))).toHaveText(["Latte"]);
    await expect(alerts(page)).toHaveCount(0);
  });

  test("computer: l'errore è nella colonna «Spesa» e «Riprova» rilegge solo la lista, con il fuoco sul titolo", async ({
    page,
    baseURL,
  }) => {
    test.skip(isPhone(page), "Caso a 1280 px");
    await addShopping("A", ["Latte"]);
    const restore = await failShoppingReads(page);
    await signInAs(page.context(), baseURL as string, "A");
    await page.goto("/casa/spesa");
    const error = page.getByTestId("spesa-errore");
    await expect(error).toContainText(
      "Non riusciamo a caricare la spesa. Controlla la connessione e riprova.",
      { timeout: 20_000 },
    );
    await expect(error).not.toContainText("boom");
    // Not the error of the page: the other entries of Casa are there.
    await expect(page.getByText("Questa pagina non si è caricata")).toHaveCount(
      0,
    );
    await expect(
      page.getByRole("navigation", { name: "Sezioni di Casa" }),
    ).toBeVisible();

    await restore();
    const reads: string[] = [];
    page.on("request", (request) => {
      if (/\/rest\/v1\//.test(request.url())) reads.push(request.url());
    });
    await error.getByRole("button", { name: "Riprova" }).click();
    await waitSpesaReady(page);
    await expect(titles(toTakeSection(page))).toHaveText(["Latte"]);
    await expect(alerts(page)).toHaveCount(0);
    // The list was read again (with the people it needs), not the other
    // columns of the page.
    expect(reads.some((url) => url.includes("/rest/v1/shopping_items"))).toBe(
      true,
    );
    for (const url of reads) {
      expect(url).not.toMatch(/\/rest\/v1\/(todos|deadlines)/);
    }
    // The button is gone: the focus goes to the title of the column.
    await expect(spesaTitle(page)).toBeFocused();
  });
});
