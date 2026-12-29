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
      // Only a failure that may pass by itself offers «Riprova».
      const canRetry = name === "rete" || name === "server";
      // The action is the end of the sentence (#1082): the whole notice says
      // the message and, when there is one, «Riprova», and nothing else.
      const alert = sheet.getByRole("alert");
      const said = canRetry ? `${text} Riprova` : text;
      await expect(alert).toBeVisible();
      await expect(alert).toHaveText(said);
      await expect(sheet.getByLabel("Nome")).toHaveValue(name);
      const retry = sheet.getByRole("button", { name: "Riprova", exact: true });
      if (canRetry) {
        await expect(retry).toBeVisible();
        await expect(report(page)).toHaveAttribute("data-calls", "1");
        await retry.click();
        await expect(report(page)).toHaveAttribute("data-calls", "2");
        await expect(alert).toBeVisible();
        await expect(alert).toHaveText(said);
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

// Misure delle tavole `telefono/avvio/2-di-4-aggiungi-una-figlia` e
// `...-un-animale-senza-nome` (390 px) e della tavola del computer (1280 px).
test.describe("AddMemberSheet · come nelle tavole", () => {
  const COLOR_NAMES = [
    "Corallo",
    "Glicine",
    "Menta",
    "Blu",
    "Rosa",
    "Azzurro",
    "Sabbia",
    "Ardesia",
    "Ambra",
    "Cannella",
  ];

  const resolved = (locator: Locator, expression: string, prop: string) =>
    locator.evaluate(
      (el, [expr, property]) => {
        const probe = document.createElement("span");
        probe.style.display = "block";
        probe.style.setProperty(property as string, expr as string);
        el.appendChild(probe);
        const value = getComputedStyle(probe).getPropertyValue(
          property as string,
        );
        probe.remove();
        return value;
      },
      [expression, prop],
    );

  for (const [width, height] of [
    [390, 844],
    [1280, 800],
  ] as const) {
    test(`colore a ${width} px: pallini da 44 con il nome sotto, cinque colonne a tutta larghezza`, async ({
      page,
    }) => {
      await page.setViewportSize({ width, height });
      await tid(page, "ds-aggiungi-figlio").click();
      const sheet = dialog(page);
      await expect(sheet).toBeVisible();
      await waitForAnimationsToEnd(page);
      const group = sheet.getByRole("radiogroup");
      const dots = group.locator(".scelta-colore__pallino");
      await expect(dots).toHaveCount(10);
      await expect(group.locator(".scelta-colore__nome")).toHaveText(
        COLOR_NAMES,
      );
      const groupBox = (await group.boundingBox())!;
      const dotBoxes = await dots.evaluateAll((nodes) =>
        nodes.map((n) => {
          const r = n.getBoundingClientRect();
          return { x: r.x, y: r.y, w: r.width, h: r.height };
        }),
      );
      const nameBoxes = await group
        .locator(".scelta-colore__nome")
        .evaluateAll((nodes) =>
          nodes.map((n) => {
            const r = n.getBoundingClientRect();
            return { y: r.y, h: r.height };
          }),
        );
      for (const [i, box] of dotBoxes.entries()) {
        expect(Math.round(box.w), `pallino ${i}`).toBe(44);
        expect(Math.round(box.h), `pallino ${i}`).toBe(44);
        // The name is below the circle.
        expect(nameBoxes[i]!.y).toBeGreaterThanOrEqual(box.y + box.h);
      }
      // Five columns, two rows, the first row on the same line.
      expect(
        new Set(dotBoxes.slice(0, 5).map((b) => Math.round(b.y))).size,
      ).toBe(1);
      expect(new Set(dotBoxes.slice(5).map((b) => Math.round(b.y))).size).toBe(
        1,
      );
      expect(dotBoxes[5]!.y).toBeGreaterThan(dotBoxes[0]!.y + 44);
      // Spread over the whole width: centres one fifth of the group apart.
      const centres = dotBoxes.slice(0, 5).map((b) => b.x + b.w / 2);
      for (let i = 1; i < 5; i += 1) {
        expect(
          Math.abs(centres[i]! - centres[i - 1]! - groupBox.width / 5),
        ).toBeLessThanOrEqual(1);
      }
      expect(centres[0]! - groupBox.x).toBeCloseTo(groupBox.width / 10, 0);
      // Taken colours (Corallo, Glicine) are dimmed in their tint.
      const taken = group.getByRole("radio", { name: "Corallo, già di Marco" });
      await expect(taken).toBeDisabled();
      // The switched-off circle shows the initial of whoever has the colour (#913).
      await expect(taken.locator(".scelta-colore__pallino")).toHaveText("M");
      await expect(
        group
          .getByRole("radio", { name: "Menta", exact: true })
          .locator(".scelta-colore__pallino"),
      ).toHaveText("");
      expect(
        await taken
          .locator(".scelta-colore__pallino")
          .evaluate((el) => getComputedStyle(el).backgroundColor),
      ).toBe(
        await resolved(
          taken,
          "var(--color-membro-corallo-tinta)",
          "background-color",
        ),
      );
    });
  }

  test("«Chi è» a 390 px: pista grigia a tutta larghezza, tre voci uguali, testo da 13", async ({
    page,
  }) => {
    await page.setViewportSize({ width: 390, height: 844 });
    await tid(page, "ds-aggiungi-figlio").click();
    const sheet = dialog(page);
    await expect(sheet).toBeVisible();
    await waitForAnimationsToEnd(page);
    const track = sheet.getByRole("group", { name: "Chi è" });
    const box = (await track.boundingBox())!;
    expect(Math.round(box.x)).toBe(24);
    expect(Math.round(box.width)).toBe(342);
    expect(Math.round(box.height)).toBe(44);
    expect(
      await track.evaluate((el) => getComputedStyle(el).backgroundColor),
    ).toBe(await resolved(track, "var(--color-carta-2)", "background-color"));
    const items = track.getByRole("button");
    const widths = await items.evaluateAll((nodes) =>
      nodes.map((n) => n.getBoundingClientRect().width),
    );
    expect(widths).toHaveLength(3);
    for (const w of widths) {
      expect(Math.abs(w - widths[0]!)).toBeLessThanOrEqual(1);
    }
    for (const item of await items.all()) {
      await expect(item).toHaveCSS("font-size", "13px");
    }
    // The chosen one is a white pill with a shadow.
    const chosen = track.getByRole("button", { name: "Figlio o figlia" });
    expect(
      await chosen.evaluate((el) => getComputedStyle(el).backgroundColor),
    ).toBe(
      await resolved(chosen, "var(--color-superficie)", "background-color"),
    );
    expect(
      await chosen.evaluate((el) => getComputedStyle(el).boxShadow),
    ).not.toBe("none");
  });

  test("pastiglie dell'animale a 390 px: misure della tavola, tutte su una riga", async ({
    page,
  }) => {
    await page.setViewportSize({ width: 390, height: 844 });
    await tid(page, "ds-aggiungi-animale-errore").click();
    const chips = dialog(page)
      .getByRole("group", { name: "Che animale è" })
      .getByRole("button");
    await expect(chips).toHaveCount(3);
    await waitForAnimationsToEnd(page);
    const boxes = await chips.evaluateAll((nodes) =>
      nodes.map((n) => {
        const r = n.getBoundingClientRect();
        return { y: r.y, w: r.width, h: r.height };
      }),
    );
    expect(new Set(boxes.map((b) => Math.round(b.y))).size).toBe(1);
    // Tavola: about 87, 90 and 135 px wide, 40 high.
    for (const [i, expected] of [87, 90, 135].entries()) {
      expect(
        Math.abs(boxes[i]!.w - expected),
        `pastiglia ${i}`,
      ).toBeLessThanOrEqual(6);
      expect(Math.round(boxes[i]!.h)).toBe(40);
    }
    await expect(chips.nth(2)).toHaveCSS("font-size", "13px");
  });

  test("foglio a 390 px: a metà altezza, con il velo e la pagina sotto", async ({
    page,
  }) => {
    await page.setViewportSize({ width: 390, height: 844 });
    for (const [id, top] of [
      ["ds-aggiungi-figlio", 215],
      ["ds-aggiungi-animale-errore", 231],
    ] as const) {
      await tid(page, id).click();
      const sheet = dialog(page);
      await expect(sheet).toBeVisible();
      await waitForAnimationsToEnd(page);
      const box = (await sheet.boundingBox())!;
      // Tavola: the sheet starts at about 215 (daughter) and 231 (pet).
      expect(Math.abs(box.y - top), id).toBeLessThanOrEqual(12);
      expect(Math.round(box.width)).toBe(390);
      expect(box.y + box.height).toBeCloseTo(844, 0);
      await expect(tid(page, "velo")).toBeVisible();
      // The page is seen above the sheet, under the veil.
      expect(
        await page.evaluate(
          (y) => document.elementFromPoint(195, y)?.getAttribute("data-testid"),
          Math.round(box.y / 2),
        ),
      ).toBe("velo");
      await page.keyboard.press("Escape");
      await expect(sheet).toBeHidden();
    }
  });

  test("data di nascita: «14 maggio 2017», senza il giorno della settimana", async ({
    page,
  }) => {
    await tid(page, "ds-aggiungi-figlio").click();
    const field = dialog(page).getByRole("button", {
      name: "Data di nascita, 14 maggio 2017",
    });
    await expect(field).toBeVisible();
    await expect(field).toContainText("14 maggio 2017");
    await expect(field).not.toContainText("Domenica");
  });

  test("animale: si apre con l'errore del nome; Corallo, Glicine, Menta e Blu spenti", async ({
    page,
  }) => {
    await tid(page, "ds-aggiungi-animale-errore").click();
    const sheet = dialog(page);
    await expect(sheet.getByLabel("Nome")).toHaveAttribute(
      "aria-invalid",
      "true",
    );
    await expect(
      sheet.getByText("Scrivi il nome per continuare."),
    ).toBeVisible();
    const radios = sheet.getByRole("radiogroup").getByRole("radio");
    for (const index of [0, 1, 2, 3]) {
      await expect(radios.nth(index)).toBeDisabled();
    }
    for (const index of [4, 5, 6, 7, 9]) {
      await expect(radios.nth(index)).toBeEnabled();
    }
    await expect(radios.nth(8)).toHaveAttribute("aria-checked", "true");
    await expect(report(page)).toHaveAttribute("data-calls", "0");
  });
});
