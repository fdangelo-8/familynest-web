import { expect, test, type Locator, type Page } from "@playwright/test";
import { waitForAnimationsToEnd } from "../fixtures/animations";
import { waitHydrated } from "../fixtures/esplora";

// #618, C2: the sheet «Aggiungi una persona o un animale» on the gallery. The
// example decides the answer of the save from the name typed (demo only):
// «colore», «completo», «rete», «server» fail, «lento» takes 1.5 seconds, any
// other name saves. `ds-aggiungi-esito` reports the calls and the last values.

const tid = (page: Page, id: string) => page.getByTestId(id);
const dialog = (page: Page) => page.getByRole("dialog");
const report = (page: Page) => tid(page, "ds-aggiungi-esito");
const add = (sheet: Locator) =>
  sheet.getByRole("button", { name: "Aggiungi", exact: true });

async function last(page: Page) {
  return JSON.parse((await report(page).getAttribute("data-last")) ?? "{}");
}

test.beforeEach(async ({ page }) => {
  await page.goto("/design-system");
  await waitHydrated(tid(page, "ds-riga-persona"));
});

test.describe("AddMemberSheet · contenuto", () => {
  test("CA-1: titolo, scelte, nome, colore con l'aiuto, piede", async ({
    page,
  }) => {
    await tid(page, "ds-aggiungi-figlio").click();
    const sheet = dialog(page);
    await expect(sheet).toHaveAccessibleName(
      "Aggiungi una persona o un animale",
    );
    await expect(
      sheet.getByRole("group", { name: "Chi è" }).getByRole("button"),
    ).toHaveText(["Adulto", "Figlio o figlia", "Animale"]);
    await expect(sheet.getByLabel("Nome")).toHaveValue("Sofia");
    await expect(
      sheet.getByRole("radiogroup", { name: "Colore" }),
    ).toBeVisible();
    await expect(
      sheet.getByText("I colori spenti sono già di qualcun altro."),
    ).toBeVisible();
    await expect(
      sheet.getByRole("button", { name: "Annulla", exact: true }),
    ).toBeVisible();
    await expect(add(sheet)).toBeVisible();
  });

  test("CA-2, CA-3: kinds, title e defaultKind", async ({ page }) => {
    await tid(page, "ds-aggiungi-limitato").click();
    const sheet = dialog(page);
    await expect(sheet).toHaveAccessibleName("Aggiungi un figlio o un animale");
    const kinds = sheet
      .getByRole("group", { name: "Chi è" })
      .getByRole("button");
    await expect(kinds).toHaveText(["Figlio o figlia", "Animale"]);
    // defaultKind «pet» is in kinds: «Animale» is chosen.
    await expect(kinds.nth(1)).toHaveAttribute("aria-pressed", "true");
    await sheet.getByLabel("Nome").fill("Micio");
    await add(sheet).click();
    await expect(sheet).toBeHidden();
    expect((await last(page)).kind).not.toBe("adult");
  });

  test("CA-2, CA-3: con un solo tipo la scelta non c'è e vale il primo di kinds", async ({
    page,
  }) => {
    // defaultKind is «adult», which is not in kinds ([«pet»]).
    await tid(page, "ds-aggiungi-solo-animale").click();
    const sheet = dialog(page);
    await expect(sheet.getByRole("group", { name: "Chi è" })).toHaveCount(0);
    await expect(sheet.getByRole("button", { name: "Cane" })).toBeVisible();
    await sheet.getByLabel("Nome").fill("Micio");
    await add(sheet).click();
    await expect(sheet).toBeHidden();
    expect((await last(page)).kind).toBe("pet");
  });

  test("CA-4: «Figlio o figlia» ha la data di nascita con il suo aiuto", async ({
    page,
  }) => {
    await tid(page, "ds-aggiungi-figlio").click();
    const sheet = dialog(page);
    await expect(sheet.getByLabel("Data di nascita")).toBeVisible();
    await expect(
      sheet.getByText("Serve a calcolare l'età e a ricordare il compleanno."),
    ).toBeVisible();
    await sheet.getByRole("button", { name: "Adulto", exact: true }).click();
    await expect(sheet.getByLabel("Data di nascita")).toHaveCount(0);
  });

  test("CA-5: le pastiglie della specie, nessuna scelta, senza data", async ({
    page,
  }) => {
    await tid(page, "ds-aggiungi-limitato").click();
    const sheet = dialog(page);
    const species = sheet.getByRole("group", { name: "Che animale è" });
    await expect(species.getByRole("button")).toHaveText([
      "Cane",
      "Gatto",
      "Un altro animale",
    ]);
    for (const chip of await species.getByRole("button").all()) {
      await expect(chip).toHaveAttribute("aria-pressed", "false");
    }
    await expect(species.locator('use[href="#i-dog"]')).toHaveCount(1);
    await expect(species.locator('use[href="#i-cat"]')).toHaveCount(1);
    await expect(sheet.getByLabel("Data di nascita")).toHaveCount(0);
    await species.getByRole("button", { name: "Gatto" }).click();
    await sheet.getByLabel("Nome").fill("Micio");
    await add(sheet).click();
    await expect(sheet).toBeHidden();
    expect(await last(page)).toMatchObject({ species: "cat", birthDate: null });
  });

  test("CA-5: senza toccare nessuna pastiglia la specie è null", async ({
    page,
  }) => {
    await tid(page, "ds-aggiungi-limitato").click();
    const sheet = dialog(page);
    await sheet.getByLabel("Nome").fill("Micio");
    await add(sheet).click();
    await expect(sheet).toBeHidden();
    expect(await last(page)).toMatchObject({ species: null });
  });

  test("CA-6: nome vuoto, errore, aria-invalid, fuoco, nessuna chiamata", async ({
    page,
  }) => {
    await tid(page, "ds-aggiungi-animale-errore").click();
    const sheet = dialog(page);
    await add(sheet).click();
    await expect(
      sheet.getByText("Scrivi il nome per continuare."),
    ).toBeVisible();
    await expect(sheet.getByLabel("Nome")).toHaveAttribute(
      "aria-invalid",
      "true",
    );
    await expect(sheet.getByLabel("Nome")).toBeFocused();
    await expect(report(page)).toHaveAttribute("data-calls", "0");
  });

  test("CA-7: il nome si ripulisce e ha al massimo 40 caratteri", async ({
    page,
  }) => {
    await tid(page, "ds-aggiungi-limitato").click();
    const sheet = dialog(page);
    const name = sheet.getByLabel("Nome");
    await expect(name).toHaveAttribute("maxlength", "40");
    await name.fill("  Sofia   Maria  ");
    await add(sheet).click();
    await expect(sheet).toBeHidden();
    expect((await last(page)).name).toBe("Sofia Maria");

    await tid(page, "ds-aggiungi-limitato").click();
    const again = dialog(page).getByLabel("Nome");
    await again.click();
    await page.keyboard.type("x".repeat(41));
    await expect(again).toHaveValue("x".repeat(40));
  });

  test("CA-8: una data nel futuro dà l'errore e non salva", async ({
    page,
  }) => {
    await tid(page, "ds-aggiungi-futuro").click();
    const sheet = dialog(page);
    await add(sheet).click();
    await expect(
      sheet.getByText(
        "Questa data è nel futuro: scegli un giorno fino a oggi.",
      ),
    ).toBeVisible();
    await expect(report(page)).toHaveAttribute("data-calls", "0");
  });

  test("CA-9: i 10 colori nell'ordine, due spenti con il nome, Menta scelto", async ({
    page,
  }) => {
    await tid(page, "ds-aggiungi-limitato").click();
    const radios = dialog(page).getByRole("radiogroup").getByRole("radio");
    await expect(radios).toHaveCount(10);
    const names = [
      "Corallo, già di Marco",
      "Glicine, già di Laura",
      "Menta",
      "Blu",
      "Rosa",
      "Azzurro",
      "Sabbia",
      "Ardesia",
      "Ambra",
      "Cannella",
    ];
    for (const [index, name] of names.entries()) {
      await expect(radios.nth(index)).toHaveAccessibleName(name);
    }
    await expect(radios.nth(0)).toBeDisabled();
    await expect(radios.nth(1)).toBeDisabled();
    await expect(radios.nth(2)).toHaveAttribute("aria-checked", "true");
  });
});

test.describe("AddMemberSheet · esiti del salvataggio", () => {
  const cases: ReadonlyArray<[string, string]> = [
    [
      "colore",
      "Questo colore l'ha appena preso qualcun altro: scegline un altro.",
    ],
    [
      "completo",
      "Il Nest è al completo: ci stanno al massimo 10 tra persone e animali.",
    ],
    [
      "rete",
      "Non siamo riusciti a salvare. Controlla la connessione e riprova.",
    ],
    [
      "server",
      "Non siamo riusciti a salvare per un problema nostro. Riprova tra qualche minuto.",
    ],
  ];

  for (const [name, text] of cases) {
    test(`CA-10: «${name}» tiene il foglio aperto con i valori e mostra l'errore`, async ({
      page,
    }) => {
      await tid(page, "ds-aggiungi-limitato").click();
      const sheet = dialog(page);
      await sheet.getByLabel("Nome").fill(name);
      await add(sheet).click();
      await expect(sheet.getByText(text, { exact: true })).toBeVisible();
      await expect(sheet.getByLabel("Nome")).toHaveValue(name);
      const retry = sheet.getByRole("button", { name: "Riprova", exact: true });
      if (name === "rete" || name === "server") {
        // Only a failure that may pass by itself offers «Riprova».
        await expect(retry).toBeVisible();
        await expect(report(page)).toHaveAttribute("data-calls", "1");
        await retry.click();
        await expect(report(page)).toHaveAttribute("data-calls", "2");
        await expect(sheet.getByText(text, { exact: true })).toBeVisible();
      } else {
        await expect(retry).toHaveCount(0);
      }
      if (name === "colore") {
        // The colour that was chosen (Menta) is now off.
        await expect(
          sheet.getByRole("radio", { name: "Menta, già usato" }),
        ).toBeDisabled();
      }
    });
  }

  test("CA-11: un secondo tocco durante il salvataggio non chiama di nuovo", async ({
    page,
  }) => {
    await tid(page, "ds-aggiungi-limitato").click();
    const sheet = dialog(page);
    await sheet.getByLabel("Nome").fill("lento");
    await add(sheet).click();
    await expect(add(sheet)).toHaveAttribute("aria-busy", "true");
    await waitForAnimationsToEnd(page);
    await add(sheet).click({ force: true });
    await expect(report(page)).toHaveAttribute("data-calls", "1");
    await expect(sheet).toBeHidden();
    await expect(report(page)).toHaveAttribute("data-calls", "1");
  });

  test("CA-12: dopo il salvataggio onSaved una volta, il foglio si chiude e il fuoco torna", async ({
    page,
  }) => {
    const opener = tid(page, "ds-aggiungi-limitato");
    await opener.click();
    const sheet = dialog(page);
    await sheet.getByLabel("Nome").fill("Micio");
    await add(sheet).click();
    await expect(sheet).toBeHidden();
    await expect(report(page)).toHaveAttribute("data-saved", "1");
    await expect(opener).toBeFocused();
  });

  test("CA-12: Annulla, la X ed Esc chiudono senza salvare", async ({
    page,
  }) => {
    const opener = tid(page, "ds-aggiungi-limitato");
    for (const close of ["annulla", "x", "esc"]) {
      await opener.click();
      const sheet = dialog(page);
      await sheet.getByLabel("Nome").fill("Micio");
      if (close === "annulla") {
        await sheet
          .getByRole("button", { name: "Annulla", exact: true })
          .click();
      } else if (close === "x") {
        await sheet.getByRole("button", { name: "Chiudi" }).click();
      } else {
        await page.keyboard.press("Escape");
      }
      await expect(sheet).toBeHidden();
    }
    await expect(report(page)).toHaveAttribute("data-calls", "0");
    await expect(report(page)).toHaveAttribute("data-saved", "0");
  });
});

test.describe("AddMemberSheet · forma e aree di tocco", () => {
  test("CA-13: sotto 900 px o sotto 600 di altezza è un foglio dal basso", async ({
    page,
  }) => {
    for (const [width, height, shape] of [
      [899, 844, ".foglio"],
      [1280, 560, ".foglio"],
      [900, 844, ".modale--singola"],
      [1280, 800, ".modale--singola"],
    ] as const) {
      await page.setViewportSize({ width, height });
      await tid(page, "ds-aggiungi-limitato").click();
      await expect(dialog(page), `${width}x${height}`).toHaveClass(
        new RegExp(shape.replace(/^\./, "")),
      );
      if (shape === ".foglio") {
        await expect(dialog(page)).not.toHaveClass(/modale/);
      }
      await page.keyboard.press("Escape");
      await expect(dialog(page)).toBeHidden();
    }
  });

  test("CA-14: a 390 px ogni comando ha un'area di tocco di almeno 44 × 44", async ({
    page,
  }) => {
    await page.setViewportSize({ width: 390, height: 844 });
    await tid(page, "ds-aggiungi-limitato").click();
    const sheet = dialog(page);
    await expect(sheet).toBeVisible();
    const targets = [
      sheet.getByRole("button", { name: "Chiudi" }),
      sheet.getByRole("group", { name: "Chi è" }).getByRole("button").first(),
      sheet
        .getByRole("group", { name: "Che animale è" })
        .getByRole("button")
        .first(),
      sheet.getByRole("radiogroup").getByRole("radio", { name: "Menta" }),
      sheet.getByRole("button", { name: "Annulla", exact: true }),
      add(sheet),
    ];
    for (const target of targets) {
      await target.scrollIntoViewIfNeeded();
      const box = (await target.boundingBox())!;
      // The area counts as the element, or a pseudo-element that covers it:
      // look for the element at the four points of a 44 px square.
      const hit = await target.evaluate((el) => {
        const r = el.getBoundingClientRect();
        const cx = r.x + r.width / 2;
        const cy = r.y + r.height / 2;
        return [
          [cx - 21, cy - 21],
          [cx + 21, cy - 21],
          [cx - 21, cy + 21],
          [cx + 21, cy + 21],
        ].every(([x, y]) => {
          const found = document.elementFromPoint(x!, y!);
          return found !== null && el.contains(found);
        });
      });
      expect(
        box.width >= 43.5 && box.height >= 43.5 ? true : hit,
        await target.innerText().catch(() => "controllo"),
      ).toBe(true);
    }
  });
});
