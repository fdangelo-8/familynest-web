import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import {
  expect,
  test as plain,
  type Locator,
  type Page,
} from "@playwright/test";
import { signInAs, type TestUserKey } from "../fixtures/auth";
import {
  checkMessagesFile,
  describeFindings,
  scanSource,
} from "../fixtures/i18n-scan";
import {
  addShopping,
  clearAllByUi,
  readShopping,
  showSpesaField,
  spesaField,
  spesaTitle,
  svuotaButton,
  svuotaSheet,
  takeShopping,
  test,
  waitSpesaReady,
  isPhone,
} from "../fixtures/spesa";

// Casa · Spesa (#540, A7): the criteria and the decisions of the issue that
// casa-spesa.spec.ts does not check one by one. Dati L1 as there: Nest A
// (Marco), Latte, Pane, Uova to take, Mele and Yogurt taken. Row fade and the
// first focus of the sheet are deferred to #1033 and are not tested here.

const SAVE_FAILED =
  "Non siamo riusciti a salvare la modifica. Riprova tra qualche secondo.";

const toast = (page: Page) => page.getByTestId("toast");
const toTakeSection = (page: Page) => page.getByTestId("spesa-da-prendere");
const takenSection = (page: Page) => page.getByTestId("spesa-presi");
const titles = (section: Locator) => section.locator(".riga-lista__titolo");

async function openSpesa(
  page: Page,
  baseURL: string | undefined,
  user: TestUserKey = "A",
): Promise<void> {
  await signInAs(page.context(), baseURL as string, user);
  await page.goto("/casa/spesa");
  await waitSpesaReady(page);
}

async function seedL1(): Promise<void> {
  await addShopping("A", ["Latte", "Pane", "Uova", "Mele", "Yogurt"]);
  await takeShopping("A", ["Mele"]);
  await new Promise((resolve) => setTimeout(resolve, 1100));
  await takeShopping("A", ["Yogurt"]);
}

// -------------------------------------------------------------------- i18n

plain.describe("testi", () => {
  plain(
    "CA-i18n: nessun testo di Casa · Spesa sta nei componenti, tutti sono in messages/it.ts",
    () => {
      const root = process.cwd();
      const folder = "src/components/casa-spesa";
      const files = readdirSync(join(root, folder), { recursive: true })
        .map(String)
        .filter((name) => /\.tsx?$/.test(name))
        .map((name) => `${folder}/${name}`);
      expect(files.length).toBeGreaterThan(4);

      const found = files.flatMap((file) => {
        const source = readFileSync(join(root, file), "utf8");
        return file.endsWith("/messages/it.ts")
          ? checkMessagesFile(source, file)
          : scanSource(source, {
              path: file,
              onlyRules: ["jsx-text", "jsx-attr", "literal", "metadata"],
            });
      });
      expect(describeFindings(found)).toEqual([]);

      // The visible texts of the criteria really live in the message file.
      const messages = readFileSync(
        join(root, folder, "messages/it.ts"),
        "utf8",
      );
      for (const text of [
        "Svuota la lista",
        "Togli le cose prese",
        "Svuota tutta la lista",
        "Nessuna cosa presa.",
        "Serve la connessione.",
        "Svuotare tutta la lista?",
        "Svuota tutto",
        "Tutto preso",
        "Le cose prese spariscono dopo 12 ore.",
        "Le più comuni",
        "Frutta",
        "Carta igienica",
        "Cosa manca?",
        "La lista è vuota",
        "La spesa è vuota",
      ]) {
        expect(messages, text).toContain(text);
      }
      // The common things are no longer written in the model.
      const model = readFileSync(join(root, folder, "model.ts"), "utf8");
      expect(model).not.toContain("Carta igienica");
      expect(model).not.toContain("Frutta");
    },
  );
});

// -------------------------------------------------- errors of «Togli prese»

test.describe("Svuota, casi che il requisito nomina", () => {
  test("CA-20 (modo «Togli le cose prese»): se la funzione risponde 500 le righe restano e c'è il toast", async ({
    page,
    baseURL,
  }) => {
    await seedL1();
    await openSpesa(page, baseURL);
    try {
      await page.route(/\/rpc\/clear_checked_shopping_items/, async (route) => {
        await route.fulfill({
          status: 500,
          contentType: "application/json",
          headers: { "access-control-allow-origin": "*" },
          body: JSON.stringify({ code: "XX000", message: "boom" }),
        });
      });
      await svuotaButton(page).click();
      await svuotaSheet(page).getByTestId("sheet-azione-piede").click();
      await expect(toast(page)).toHaveText(SAVE_FAILED);
      await expect(page.getByTestId("spesa-riga")).toHaveCount(5);
      await expect(titles(takenSection(page))).toHaveText(["Yogurt", "Mele"]);
    } finally {
      await page.unrouteAll({ behavior: "ignoreErrors" });
    }
    expect(await readShopping("A")).toEqual({
      toTake: ["Latte", "Pane", "Uova"],
      taken: ["Yogurt", "Mele"],
    });
  });

  test("CA-16 (toast): «Lista svuotata» resta 10 secondi, non 9 e non 11", async ({
    page,
    baseURL,
  }) => {
    await seedL1();
    await openSpesa(page, baseURL);
    await page.clock.install();
    await clearAllByUi(page);
    await expect(toast(page)).toContainText("Lista svuotata: 5 cose tolte.");
    await page.clock.runFor(9000);
    await expect(toast(page)).toBeVisible();
    await page.clock.runFor(2000);
    await expect(toast(page)).toHaveCount(0);
  });

  test("CA-12 e CA-13 (singolare): con una sola cosa presa «1 cosa» e «1 cosa tolta dalla lista.»", async ({
    page,
    baseURL,
  }) => {
    await addShopping("A", ["Latte", "Pane", "Mele"]);
    await takeShopping("A", ["Mele"]);
    await openSpesa(page, baseURL);
    await svuotaButton(page).click();
    const sheet = svuotaSheet(page);
    await expect(
      sheet.getByRole("radio", { name: /^Togli le cose prese/ }),
    ).toContainText("1 cosa. Quelle da prendere restano.");
    await expect(
      sheet.getByRole("radio", { name: /^Svuota tutta la lista/ }),
    ).toContainText("3 cose: le 2 da prendere e 1 presa.");
    await sheet.getByTestId("sheet-azione-piede").click();
    await expect(toast(page)).toContainText("1 cosa tolta dalla lista.");
    await expect
      .poll(async () => await readShopping("A"))
      .toEqual({ toTake: ["Latte", "Pane"], taken: [] });
  });

  test("CA-13: «Annulla» nella finestra «Svuota la lista» non toglie niente", async ({
    page,
    baseURL,
  }) => {
    await seedL1();
    await openSpesa(page, baseURL);
    await svuotaButton(page).click();
    const sheet = svuotaSheet(page);
    await sheet.getByTestId("sheet-annulla").click();
    await expect(sheet).toHaveCount(0);
    await expect(svuotaButton(page)).toBeFocused();
    await expect(page.getByTestId("spesa-riga")).toHaveCount(5);
    expect(await readShopping("A")).toEqual({
      toTake: ["Latte", "Pane", "Uova"],
      taken: ["Yogurt", "Mele"],
    });
  });
});

// ------------------------------------------------- il + , la × e i chip

test.describe("il campo e i chip", () => {
  test("CA-7 (decisione 8): la × chiude il campo, i chip spariscono, il fuoco torna sul + e il testo resta (telefono)", async ({
    page,
    baseURL,
  }) => {
    test.skip(!isPhone(page), "telefono");
    await seedL1();
    await openSpesa(page, baseURL);
    const plus = page.getByTestId("spesa-piu");
    await plus.click();
    await expect(
      page.getByRole("group", { name: "Le più comuni" }),
    ).toBeVisible();
    await spesaField(page).fill("Lampadine");
    await plus.click();
    await expect(spesaField(page)).toHaveCount(0);
    await expect(
      page.getByRole("group", { name: "Le più comuni" }),
    ).toHaveCount(0);
    await expect(plus).toBeFocused();
    await expect(plus).toHaveAttribute("aria-expanded", "false");
    await plus.click();
    await expect(spesaField(page)).toHaveValue("Lampadine");
    expect(await readShopping("A")).toEqual({
      toTake: ["Latte", "Pane", "Uova"],
      taken: ["Yogurt", "Mele"],
    });
  });

  test("CA-3 (chip): toccare «Aggiungi Frutta» la aggiunge e il fuoco resta nel campo", async ({
    page,
    baseURL,
  }) => {
    await addShopping("A", ["Latte"]);
    await openSpesa(page, baseURL);
    await showSpesaField(page);
    await page
      .getByRole("group", { name: "Le più comuni" })
      .getByRole("button", { name: "Aggiungi Frutta" })
      .click();
    await expect(titles(toTakeSection(page))).toHaveText(["Latte", "Frutta"]);
    await expect(spesaField(page)).toBeFocused();
    await expect
      .poll(async () => (await readShopping("A")).toTake)
      .toEqual(["Latte", "Frutta"]);
  });

  test("CA-3 (chip): le cose già in lista non hanno il chip, quelle aggiunte lo perdono", async ({
    page,
    baseURL,
  }) => {
    await addShopping("A", ["Latte"]);
    await openSpesa(page, baseURL);
    await showSpesaField(page);
    const chips = page.getByRole("group", { name: "Le più comuni" });
    await expect(
      chips.getByRole("button", { name: "Aggiungi Latte" }),
    ).toHaveCount(0);
    await expect(
      chips.getByRole("button", { name: "Aggiungi Pane" }),
    ).toBeVisible();
    await chips.getByRole("button", { name: "Aggiungi Pane" }).click();
    await expect(titles(toTakeSection(page))).toHaveText(["Latte", "Pane"]);
    await expect(
      chips.getByRole("button", { name: "Aggiungi Pane" }),
    ).toHaveCount(0);
  });
});

// -------------------------------------------------------------- tutto preso

test.describe("tutto preso", () => {
  test("CA-11 (fuoco): presa l'ultima cosa da tastiera il fuoco va sul titolo «Spesa»", async ({
    page,
    baseURL,
  }) => {
    await addShopping("A", ["Latte"]);
    await openSpesa(page, baseURL);
    await page.getByRole("checkbox", { name: "Preso: Latte" }).focus();
    await page.keyboard.press("Space");
    await expect(page.getByTestId("spesa-tutto-preso")).toHaveText(
      "Tutto preso",
    );
    await expect(spesaTitle(page)).toBeFocused();
    await expect(spesaTitle(page)).toHaveAccessibleName("Spesa");
    await expect(titles(takenSection(page))).toHaveText(["Latte"]);
    await expect
      .poll(async () => await readShopping("A"))
      .toEqual({ toTake: [], taken: ["Latte"] });
  });
});
