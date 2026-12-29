import AxeBuilder from "@axe-core/playwright";
import { expect, test, type Locator, type Page } from "@playwright/test";
import { waitForAnimationsToEnd } from "../fixtures/animations";
import {
  CALL,
  CALL_SELECTED,
  CENA,
  DA_VERIFICARE,
  IMPORTED_LINK,
  NOW,
  detailUrl,
  installEventFake,
  type EventFakeOptions,
} from "../fixtures/dettaglio-impegno-fake";
import { hasTestUser } from "../fixtures/visual-login";
import { signInAsCached } from "../fixtures/visual-login-cached";
import { statusMessages } from "../fixtures/status";

// Page «Impegno» (A3, #536), accessibility checks of the visual tester: axe in
// every state (detail, «Da verificare», private, imported, the two sheets,
// «Modifica», the save and delete dialogs, the messages, loading, gone, read
// error), keyboard (order of the focus, visible ring, no trap, focus given
// back, «Annulla» of the message), touch areas of 44 px with elementFromPoint.
// The event is served by a fake of the database functions
// (fixtures/dettaglio-impegno-fake.ts): nothing is written to the database.
// Test user A (Casa D'Angelo: Marco, Laura, Sofia, Tommaso, Biscotto) is needed.

test.use({
  locale: "it-IT",
  timezoneId: "Europe/Rome",
  reducedMotion: "reduce",
});

test.beforeEach(async ({ context, baseURL }) => {
  test.skip(!hasTestUser("A"), "TEST_USER_A_* non impostati");
  const signedIn = await signInAsCached(context, baseURL!, "A");
  test.skip(!signedIn, "utente di test A non ancora creato (#55)");
});

async function open(
  page: Page,
  options: EventFakeOptions = {},
  { day = "2026-11-18", ready = true }: { day?: string; ready?: boolean } = {},
) {
  await page.clock.install({ time: NOW });
  const fake = await installEventFake(page, options);
  await page.goto(detailUrl(day));
  if (ready) {
    await expect(page.getByTestId("impegno-dettaglio")).toBeVisible({
      timeout: 20_000,
    });
  }
  return fake;
}

const main = (page: Page) => page.getByRole("main");
const isMobile = (name: string) => name === "mobile";

const editButton = (page: Page) =>
  page.getByRole("button", { name: "Modifica", exact: true });
const editSheet = (page: Page) =>
  page.getByRole("dialog", { name: "Modifica l'impegno", exact: true });
const saveButton = (page: Page) =>
  editSheet(page).getByRole("button", { name: "Salva", exact: true });
const ridesSheet = (page: Page) =>
  page.getByRole("dialog", { name: "Chi porta e chi riprende", exact: true });
const visibilitySheet = (page: Page) =>
  page.getByRole("dialog", { name: "Chi lo vede", exact: true });

async function openEdit(page: Page) {
  await editButton(page).click();
  await expect(editSheet(page)).toBeVisible();
  // The sheet fades in (F4c): elements at reduced opacity are not measured.
  await waitForAnimationsToEnd(page);
}

async function openRides(page: Page, name = "Cambia chi lo porta") {
  await main(page).getByRole("button", { name, exact: true }).click();
  await expect(ridesSheet(page)).toBeVisible();
  await waitForAnimationsToEnd(page);
}

/** Nuoto, title changed: the save dialog with two choices. */
async function openChoiceDialog(page: Page) {
  await openEdit(page);
  await editSheet(page).getByLabel("Titolo").fill("Nuoto");
  await saveButton(page).click();
  await expect(page.getByRole("alertdialog")).toBeVisible();
  await waitForAnimationsToEnd(page);
}

/** Nuoto, Tommaso added: the save dialog with the only choice. */
async function openAllDialog(page: Page) {
  await openEdit(page);
  await editSheet(page)
    .getByRole("group", { name: "Chi", exact: true })
    .getByRole("button", { name: /Tommaso/ })
    .click();
  await saveButton(page).click();
  await expect(page.getByRole("alertdialog")).toBeVisible();
  await waitForAnimationsToEnd(page);
}

/** The Call «Solo io» repeating every Thursday: «Cambia chi lo vede», «Tutti in casa», «Fatto» (#833). */
async function openRepeatingAsk(page: Page) {
  await open(
    page,
    {
      row: {
        ...CALL,
        recurrence: "weekly",
        recurrence_weekdays: [4],
        recurrence_until: "2027-03-18",
      },
    },
    { day: "2026-11-19" },
  );
  await main(page)
    .getByRole("button", { name: "Cambia chi lo vede", exact: true })
    .click();
  await expect(visibilitySheet(page)).toBeVisible();
  await visibilitySheet(page)
    .getByRole("radio", { name: "Tutti in casa" })
    .check();
  await waitForAnimationsToEnd(page);
  await visibilitySheet(page)
    .getByRole("button", { name: "Fatto", exact: true })
    .click();
  const ask = page.getByRole("alertdialog", {
    name: "Salvare le modifiche a «Call con Acme»?",
    exact: true,
  });
  await expect(ask).toBeVisible();
  await waitForAnimationsToEnd(page);
  return ask;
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

// --- axe, every state -------------------------------------------------------------

test.describe("axe", () => {
  test("dettaglio con un figlio: un h1, due h2, titolo del documento", async ({
    page,
  }) => {
    await open(page);
    expect(await seriousViolations(page)).toEqual([]);
    await expect(page.getByRole("heading", { level: 1 })).toHaveCount(1);
    await expect(main(page).getByRole("heading", { level: 2 })).toHaveText([
      "Chi porta e chi riprende",
      "Dettagli",
    ]);
    await expect(page.getByRole("main")).toHaveCount(1);
    await expect(page).toHaveTitle("FamilyNest · Impegno");
  });

  test("dettaglio di un impegno che non si ripete e senza figli", async ({
    page,
  }) => {
    await open(page, { row: CENA }, { day: "2026-11-20" });
    expect(await seriousViolations(page)).toEqual([]);
  });

  test("«Da verificare»", async ({ page }) => {
    await open(page, { row: DA_VERIFICARE }, { day: "2026-11-21" });
    await expect(page.getByTestId("impegno-da-verificare")).toBeVisible();
    expect(await seriousViolations(page)).toEqual([]);
  });

  test("privato visto da chi l'ha creato", async ({ page }) => {
    await open(page, { row: CALL }, { day: "2026-11-19" });
    await expect(page.getByTestId("impegno-anteprima")).toBeVisible();
    expect(await seriousViolations(page)).toEqual([]);
    // The lock is decorative: «occupato» is already written.
    await expect(
      page.getByTestId("impegno-anteprima").locator("svg[aria-hidden='true']"),
    ).not.toHaveCount(0);
  });

  test("impegno importato", async ({ page }) => {
    await open(page, { row: CENA, link: IMPORTED_LINK }, { day: "2026-11-20" });
    expect(await seriousViolations(page)).toEqual([]);
  });

  test("foglio «Chi porta e chi riprende»", async ({ page }) => {
    await open(page);
    await openRides(page);
    expect(await seriousViolations(page)).toEqual([]);
  });

  test("foglio «Chi porta e chi riprende» con l'errore", async ({ page }) => {
    const fake = await open(page);
    await openRides(page);
    await ridesSheet(page)
      .getByRole("group", { name: "Lo porta", exact: true })
      .getByRole("button", { name: "Marco", exact: true })
      .click();
    fake.failWrites("network");
    await ridesSheet(page).getByRole("button", { name: "Fatto" }).click();
    await expect(
      ridesSheet(page).getByText(
        "Non riusciamo a salvare le modifiche. Controlla la connessione e riprova.",
        { exact: true },
      ),
    ).toBeVisible();
    await waitForAnimationsToEnd(page);
    expect(await seriousViolations(page)).toEqual([]);
  });

  test("foglio «Chi lo vede»", async ({ page }) => {
    await open(page, { row: CALL }, { day: "2026-11-19" });
    await main(page)
      .getByRole("button", { name: "Cambia chi lo vede", exact: true })
      .click();
    await expect(visibilitySheet(page)).toBeVisible();
    await waitForAnimationsToEnd(page);
    expect(await seriousViolations(page)).toEqual([]);
  });

  test("foglio «Chi lo vede» di un impegno che si ripete: la scelta «Solo da questa volta in poi» o «Tutto l'impegno» (#833)", async ({
    page,
  }) => {
    await open(
      page,
      {
        row: {
          ...CALL,
          recurrence: "weekly",
          recurrence_weekdays: [4],
          recurrence_until: "2027-03-18",
        },
      },
      { day: "2026-11-19" },
    );
    await main(page)
      .getByRole("button", { name: "Cambia chi lo vede", exact: true })
      .click();
    await expect(visibilitySheet(page)).toBeVisible();
    await waitForAnimationsToEnd(page);
    await visibilitySheet(page)
      .getByRole("button", { name: "Fatto", exact: true })
      .click();
    const ask = page.getByRole("alertdialog", {
      name: "Salvare le modifiche a «Call con Acme»?",
      exact: true,
    });
    await expect(ask).toBeVisible();
    await waitForAnimationsToEnd(page);
    await expect(
      ask.getByRole("button", { name: "Solo da questa volta in poi" }),
    ).toBeVisible();
    await expect(
      ask.getByRole("button", { name: "Tutto l'impegno" }),
    ).toBeVisible();
    expect(await seriousViolations(page)).toEqual([]);
    // Esc closes the question only; the sheet stays.
    await page.keyboard.press("Escape");
    await expect(ask).toHaveCount(0);
    await expect(visibilitySheet(page)).toBeVisible();
  });

  test("foglio «Chi lo vede» con «Solo alcune persone»", async ({ page }) => {
    await open(page, { row: CALL_SELECTED }, { day: "2026-11-19" });
    await main(page)
      .getByRole("button", { name: "Cambia chi lo vede", exact: true })
      .click();
    await expect(visibilitySheet(page)).toBeVisible();
    await waitForAnimationsToEnd(page);
    expect(await seriousViolations(page)).toEqual([]);
  });

  test("«Modifica l'impegno»", async ({ page }) => {
    await open(page);
    await openEdit(page);
    expect(await seriousViolations(page)).toEqual([]);
  });

  test("«Modifica l'impegno» con l'errore del titolo", async ({ page }) => {
    await open(page);
    await openEdit(page);
    const title = editSheet(page).getByLabel("Titolo");
    await title.fill("");
    await saveButton(page).click();
    await expect(title).toHaveAttribute("aria-invalid", "true");
    await expect(title).toBeFocused();
    await expect(
      editSheet(page).getByText("Scrivi il titolo dell'impegno.", {
        exact: true,
      }),
    ).toBeVisible();
    // The field is described by its error.
    const describedBy = await title.getAttribute("aria-describedby");
    expect(describedBy).toBeTruthy();
    expect(
      await page.evaluate(
        (ids) =>
          ids
            .split(" ")
            .map((id) => document.getElementById(id)?.textContent ?? "")
            .join(" "),
        describedBy!,
      ),
    ).toContain("Scrivi il titolo dell'impegno.");
    expect(await seriousViolations(page)).toEqual([]);
  });

  test("dialogo di salvataggio con due scelte", async ({ page }) => {
    await open(page);
    await openChoiceDialog(page);
    expect(await seriousViolations(page)).toEqual([]);
  });

  test("dialogo di salvataggio con una sola scelta", async ({ page }) => {
    await open(page);
    await openAllDialog(page);
    expect(await seriousViolations(page)).toEqual([]);
  });

  test("dialogo di salvataggio con l'errore (role=alert, fuoco sull'avviso)", async ({
    page,
  }) => {
    const fake = await open(page);
    await openChoiceDialog(page);
    fake.failWrites("network");
    const dialog = page.getByRole("alertdialog");
    await dialog.getByRole("button", { name: "Salva solo questo" }).click();
    const alert = dialog.getByRole("alert");
    await expect(alert).toHaveText(
      "Non riusciamo a salvare le modifiche. Controlla la connessione e riprova.",
    );
    await expect(alert).toBeFocused();
    expect(await seriousViolations(page)).toEqual([]);
  });

  test("dialogo di eliminazione (impegno che si ripete)", async ({ page }) => {
    await open(page);
    await main(page)
      .getByRole("button", { name: "Elimina l'impegno", exact: true })
      .click();
    const dialog = page.getByRole("alertdialog");
    await expect(dialog).toHaveAccessibleName("Eliminare «Nuoto Sofia»?");
    await waitForAnimationsToEnd(page);
    expect(await seriousViolations(page)).toEqual([]);
  });

  test("dialogo di eliminazione (impegno singolo)", async ({ page }) => {
    await open(page, { row: CENA }, { day: "2026-11-20" });
    await main(page)
      .getByRole("button", { name: "Elimina l'impegno", exact: true })
      .click();
    await expect(page.getByRole("alertdialog")).toBeVisible();
    await waitForAnimationsToEnd(page);
    expect(await seriousViolations(page)).toEqual([]);
  });

  test("caricamento: aria-busy, testo nascosto, «Modifica» spento", async ({
    page,
  }) => {
    await open(page, { reads: "slow" }, { ready: false });
    const skeleton = page.getByTestId("impegno-scheletro");
    await expect(skeleton).toBeVisible({ timeout: 20_000 });
    await expect(skeleton).toHaveAttribute("aria-busy", "true");
    await expect(page.getByText("Caricamento in corso")).toBeAttached();
    await expect(editButton(page)).toHaveAttribute("aria-disabled", "true");
    expect(await seriousViolations(page)).toEqual([]);
  });

  test("«Questo impegno non c'è più»", async ({ page }) => {
    await open(page, { reads: "missing" }, { ready: false });
    await expect(page.getByRole("heading", { level: 1 })).toHaveText(
      "Questo impegno non c'è più",
    );
    await expect(
      page.getByRole("link", { name: "Vai al calendario", exact: true }),
    ).toHaveAttribute("href", "/calendario");
    await expect(editButton(page)).toHaveCount(0);
    expect(await seriousViolations(page)).toEqual([]);
  });

  test("lettura non riuscita", async ({ page }) => {
    await open(page, { reads: "error" }, { ready: false });
    await expect(page.getByRole("heading", { level: 1 })).toHaveText(
      "Questa pagina non si è caricata",
      { timeout: 20_000 },
    );
    await expect(page.getByRole("button", { name: "Riprova" })).toBeVisible();
    await expect(editButton(page)).toHaveCount(0);
    expect(await seriousViolations(page)).toEqual([]);
  });

  test("messaggio «Modifiche salvate» (role=status)", async ({ page }) => {
    await open(page, { row: CENA }, { day: "2026-11-20" });
    await openEdit(page);
    await editSheet(page).getByLabel("Titolo").fill("Cena da Marta e Luca");
    await saveButton(page).click();
    const toast = statusMessages(page).filter({
      hasText: "Modifiche salvate",
    });
    await expect(toast).toBeVisible();
    await waitForAnimationsToEnd(page);
    // Focus goes back to the control that opened the sheet.
    await expect(editButton(page)).toBeFocused();
    expect(await seriousViolations(page)).toEqual([]);
  });

  test("dopo «Sì, confermo»: riquadro e segni spariscono", async ({ page }) => {
    await open(page, { row: DA_VERIFICARE }, { day: "2026-11-21" });
    await page
      .getByRole("button", { name: "Sì, confermo", exact: true })
      .click();
    await expect(page.getByTestId("impegno-da-verificare")).toHaveCount(0);
    await expect(page.getByText("· da verificare")).toHaveCount(0);
    expect(await seriousViolations(page)).toEqual([]);
  });
});

// --- names ---------------------------------------------------------------------------

test.describe("nomi accessibili", () => {
  test("«Cambia», «Indicazioni» e «Elimina»: il nome comincia con il testo visibile", async ({
    page,
  }) => {
    await open(page);
    const directions = main(page).getByRole("link", {
      name: "Indicazioni per Piscina comunale, si apre in un'altra scheda",
      exact: true,
    });
    await expect(directions).toHaveText("Indicazioni");
    await expect(directions).toHaveAttribute("target", "_blank");
    expect(await directions.getAttribute("rel")).toContain("noopener");
    for (const [name, visible] of [
      ["Cambia chi lo porta", "Cambia"],
      ["Cambia chi lo riprende", "Cambia"],
      ["Elimina l'impegno", "Elimina l'impegno"],
    ] as const) {
      const control = main(page).getByRole("button", { name, exact: true });
      await expect(control).toHaveText(visible);
    }
  });

  test("«Sì, confermo» e righe segnate «da verificare»", async ({ page }) => {
    await open(page, { row: DA_VERIFICARE }, { day: "2026-11-21" });
    await expect(
      page.getByRole("button", { name: "Sì, confermo", exact: true }),
    ).toBeVisible();
    await expect(
      main(page).getByRole("button", { name: "Cambia l'ora", exact: true }),
    ).toHaveText("Cambia");
    await expect(
      main(page).getByRole("button", { name: "Cambia per chi", exact: true }),
    ).toHaveText("Cambia");
  });
});

// --- keyboard -----------------------------------------------------------------------

/** How the focused element shows the focus: outline, inset ring of a field, or none. */
async function focusRing(page: Page) {
  return page.evaluate(() => {
    const el = document.activeElement as HTMLElement | null;
    if (!el) return "nessuno";
    const own = getComputedStyle(el);
    if (own.outlineStyle !== "none" && parseFloat(own.outlineWidth) > 0) {
      return "contorno";
    }
    if (/inset/.test(own.boxShadow) && /(1\.5|2)px/.test(own.boxShadow)) {
      return "interno";
    }
    const box = el.closest(
      ".campo__select-box, .campo__input, .campo__scatola",
    );
    if (box) {
      const s = getComputedStyle(box);
      if (/inset/.test(s.boxShadow) && /(1\.5|2)px/.test(s.boxShadow)) {
        return "interno";
      }
      if (s.outlineStyle !== "none" && parseFloat(s.outlineWidth) > 0) {
        return "contorno";
      }
    }
    return "nessuno";
  });
}

/** The name of the focused element: its label, or its text. */
async function focusName(page: Page) {
  return page.evaluate(() => {
    const el = document.activeElement as HTMLElement | null;
    if (!el) return "";
    return (
      el.getAttribute("aria-label") ??
      (el.textContent ?? "").trim().replace(/\s+/g, " ")
    );
  });
}

/** Tab once, going through the parts of a date or time field as one stop. */
async function nextStop(page: Page) {
  const before = await page.evaluateHandle(() => document.activeElement);
  for (let i = 0; i < 6; i++) {
    await page.keyboard.press("Tab");
    const same = await page.evaluate(
      (el) => el === document.activeElement,
      before,
    );
    if (!same) return;
  }
}

const inside = (page: Page, selector: string) =>
  page.evaluate(
    (sel) => document.activeElement?.closest(sel) !== null,
    selector,
  );

test.describe("tastiera", () => {
  test("CA-41: ordine del fuoco nel dettaglio, anello visibile, nessun tabindex positivo", async ({
    page,
  }) => {
    await open(page);
    expect(
      await page.evaluate(
        () =>
          Array.from(document.querySelectorAll("[tabindex]")).filter(
            (el) => Number(el.getAttribute("tabindex")) > 0,
          ).length,
      ),
    ).toBe(0);
    const back = page
      .getByRole("link", { name: "Indietro", exact: true })
      .or(page.getByRole("button", { name: "Indietro", exact: true }))
      .filter({ visible: true })
      .first();
    await back.focus();
    expect(await focusRing(page)).toBe("contorno");
    const seen: string[] = [];
    const rings: { where: string; ring: string }[] = [];
    for (let i = 0; i < 16; i++) {
      await page.keyboard.press("Tab");
      const where = await focusName(page);
      seen.push(where);
      rings.push({ where, ring: await focusRing(page) });
      if (where === "Elimina l'impegno") break;
    }
    const start = seen.indexOf("Modifica");
    expect(start, JSON.stringify(seen)).toBeGreaterThanOrEqual(0);
    // Between «Indietro» and «Modifica»: at most the bar of the desktop.
    expect(start).toBeLessThanOrEqual(3);
    expect(seen.slice(start)).toEqual([
      "Modifica",
      "Cambia chi lo porta",
      "Cambia chi lo riprende",
      "Indicazioni per Piscina comunale, si apre in un'altra scheda",
      "Elimina l'impegno",
    ]);
    for (const { where, ring } of rings) {
      expect(ring, `anello su ${where}`).not.toBe("nessuno");
    }
  });

  test("«Da verificare»: «Sì, confermo» viene dopo «Modifica» e prima delle righe", async ({
    page,
  }) => {
    await open(page, { row: DA_VERIFICARE }, { day: "2026-11-21" });
    await editButton(page).focus();
    const seen: string[] = [];
    for (let i = 0; i < 6; i++) {
      await page.keyboard.press("Tab");
      seen.push(await focusName(page));
    }
    expect(seen.slice(0, 3)).toEqual([
      "Sì, confermo",
      "Cambia l'ora",
      "Cambia per chi",
    ]);
    expect(await focusRing(page)).not.toBe("nessuno");
  });

  test("foglio «Chi porta e chi riprende»: fuoco dentro, trappola, Esc e ritorno", async ({
    page,
  }) => {
    await open(page);
    const opener = main(page).getByRole("button", {
      name: "Cambia chi lo porta",
      exact: true,
    });
    await opener.click();
    await expect(ridesSheet(page)).toBeVisible();
    await waitForAnimationsToEnd(page);
    expect(await inside(page, '[role="dialog"]')).toBe(true);
    for (let i = 0; i < 14; i++) {
      await page.keyboard.press("Tab");
      expect(await inside(page, '[role="dialog"]')).toBe(true);
    }
    for (let i = 0; i < 14; i++) {
      await page.keyboard.press("Shift+Tab");
      expect(await inside(page, '[role="dialog"]')).toBe(true);
    }
    expect(await focusRing(page)).not.toBe("nessuno");
    await page.keyboard.press("Escape");
    await expect(ridesSheet(page)).toHaveCount(0);
    await expect(opener).toBeFocused();
  });

  test("foglio «Chi porta e chi riprende»: «Annulla» chiude senza salvare", async ({
    page,
  }) => {
    const fake = await open(page);
    const opener = main(page).getByRole("button", {
      name: "Cambia chi lo riprende",
      exact: true,
    });
    await opener.click();
    await expect(ridesSheet(page)).toBeVisible();
    await ridesSheet(page)
      .getByRole("button", { name: "Annulla", exact: true })
      .click();
    await expect(ridesSheet(page)).toHaveCount(0);
    await expect(opener).toBeFocused();
    expect(fake.writes()).toEqual([]);
  });

  test("foglio «Chi lo vede»: Esc chiude e il fuoco torna a «Cambia»", async ({
    page,
  }) => {
    await open(page, { row: CALL }, { day: "2026-11-19" });
    const opener = main(page).getByRole("button", {
      name: "Cambia chi lo vede",
      exact: true,
    });
    await opener.click();
    await expect(visibilitySheet(page)).toBeVisible();
    await waitForAnimationsToEnd(page);
    expect(await inside(page, '[role="dialog"]')).toBe(true);
    await page.keyboard.press("Escape");
    await expect(visibilitySheet(page)).toHaveCount(0);
    await expect(opener).toBeFocused();
  });

  test("«Modifica l'impegno»: nessuna trappola e Esc riporta a «Modifica»", async ({
    page,
  }) => {
    await open(page, { row: CENA }, { day: "2026-11-20" });
    await openEdit(page);
    const seen: string[] = [];
    for (let i = 0; i < 40; i++) {
      await nextStop(page);
      // Always inside the sheet (the focus is trapped).
      expect(await inside(page, '[role="dialog"]')).toBe(true);
      expect(await focusRing(page), await focusName(page)).not.toBe("nessuno");
      seen.push(await focusName(page));
      if (seen.length > 3 && seen[seen.length - 1] === seen[0]) break;
    }
    // «Chiudi» and «Salva» are reachable.
    expect(seen).toContain("Chiudi");
    expect(seen).toContain("Salva");
    await page.keyboard.press("Escape");
    await expect(editSheet(page)).toHaveCount(0);
    await expect(editButton(page)).toBeFocused();
  });

  test("dialogo di salvataggio: il fuoco parte da «Annulla», ordine e trappola", async ({
    page,
  }) => {
    await open(page);
    await openChoiceDialog(page);
    const dialog = page.getByRole("alertdialog");
    await expect(dialog.getByRole("button", { name: "Annulla" })).toBeFocused();
    const seen: string[] = [];
    for (let i = 0; i < 6; i++) {
      await page.keyboard.press("Tab");
      expect(await inside(page, '[role="alertdialog"]')).toBe(true);
      seen.push(await focusName(page));
    }
    expect(seen.slice(0, 3).sort()).toEqual(
      ["Annulla", "Salva solo questo", "Salva tutti i prossimi"].sort(),
    );
    for (let i = 0; i < 6; i++) {
      await page.keyboard.press("Shift+Tab");
      expect(await inside(page, '[role="alertdialog"]')).toBe(true);
    }
    expect(await focusRing(page)).not.toBe("nessuno");
  });

  test("dialogo di salvataggio: Esc chiude solo il dialogo e il fuoco torna a «Salva»", async ({
    page,
  }) => {
    await open(page);
    await openChoiceDialog(page);
    await page.keyboard.press("Escape");
    await expect(page.getByRole("alertdialog")).toHaveCount(0);
    await expect(editSheet(page)).toBeVisible();
    await expect(editSheet(page).getByLabel("Titolo")).toHaveValue("Nuoto");
    await expect(saveButton(page)).toBeFocused();
  });

  test("#833: scelta «Solo da questa volta in poi» / «Tutto l'impegno»: fuoco, ordine, trappola, Esc", async ({
    page,
  }) => {
    const ask = await openRepeatingAsk(page);
    await expect(ask.getByRole("button", { name: "Annulla" })).toBeFocused();
    const seen: string[] = [];
    for (let i = 0; i < 6; i++) {
      await page.keyboard.press("Tab");
      expect(await inside(page, '[role="alertdialog"]')).toBe(true);
      seen.push(await focusName(page));
    }
    expect(seen.slice(0, 3).sort()).toEqual(
      ["Annulla", "Solo da questa volta in poi", "Tutto l'impegno"].sort(),
    );
    expect(await focusRing(page)).not.toBe("nessuno");
    await page.keyboard.press("Escape");
    await expect(ask).toHaveCount(0);
    await expect(visibilitySheet(page)).toBeVisible();
  });

  test("#833: la scelta con l'errore non ha violazioni e l'errore è annunciato", async ({
    page,
  }) => {
    await page.route(
      /\/rest\/v1\/rpc\/update_event_visibility(\?|$)/,
      (route) =>
        route.request().method() === "OPTIONS"
          ? route.fulfill({
              status: 204,
              headers: {
                "access-control-allow-origin": "*",
                "access-control-allow-headers": "*",
                "access-control-allow-methods": "POST,OPTIONS",
              },
            })
          : route.fulfill({
              status: 500,
              contentType: "application/json",
              headers: { "access-control-allow-origin": "*" },
              body: JSON.stringify({ code: "XX000", message: "fake failure" }),
            }),
    );
    const ask = await openRepeatingAsk(page);
    await ask.getByRole("button", { name: "Tutto l'impegno" }).click();
    await expect(ask.getByRole("alert")).toHaveText(
      "Non riusciamo a salvare le modifiche. Controlla la connessione e riprova.",
      { timeout: 20_000 },
    );
    await waitForAnimationsToEnd(page);
    expect(await seriousViolations(page)).toEqual([]);
  });

  test("CA-22: dialogo di eliminazione, fuoco su «Annulla», Esc e «Annulla» riportano a «Elimina l'impegno»", async ({
    page,
  }) => {
    const fake = await open(page);
    const remove = main(page).getByRole("button", {
      name: "Elimina l'impegno",
      exact: true,
    });
    await remove.click();
    const dialog = page.getByRole("alertdialog");
    // The focus is on «Annulla», not on the red button.
    await expect(dialog.getByRole("button", { name: "Annulla" })).toBeFocused();
    await waitForAnimationsToEnd(page);
    const seen: string[] = [];
    for (let i = 0; i < 4; i++) {
      await page.keyboard.press("Tab");
      expect(await inside(page, '[role="alertdialog"]')).toBe(true);
      seen.push(await focusName(page));
    }
    expect(seen).toContain("Questo e tutti i prossimi");
    await page.keyboard.press("Escape");
    await expect(dialog).toHaveCount(0);
    await expect(remove).toBeFocused();
    await remove.click();
    await page
      .getByRole("alertdialog")
      .getByRole("button", { name: "Annulla" })
      .click();
    await expect(page.getByRole("alertdialog")).toHaveCount(0);
    await expect(remove).toBeFocused();
    expect(
      fake.writes().filter((write) => write.name === "delete_event_occurrence"),
    ).toEqual([]);
  });

  test("messaggio «Eliminato …»: «Annulla» ha l'anello e con Invio annulla", async ({
    page,
  }) => {
    // No page clock: the message lasts 5 real seconds, enough for the keys.
    const fake = await installEventFake(page);
    await page.goto(detailUrl());
    await expect(page.getByTestId("impegno-dettaglio")).toBeVisible({
      timeout: 20_000,
    });
    await main(page)
      .getByRole("button", { name: "Elimina l'impegno", exact: true })
      .click();
    await page
      .getByRole("alertdialog")
      .getByRole("button", { name: "Solo mercoledì 18", exact: true })
      .click();
    await expect(page).toHaveURL(/\/calendario\?settimana=/);
    const toast = statusMessages(page).filter({ hasText: "Eliminato" });
    await expect(toast).toBeVisible();
    // Reaching it with Tab is CA-43 of the functional tests (tests/e2e/impegno-a3-chiusura.spec.ts):
    // here it is the ring, the name and the key that count.
    const undo = toast.getByRole("button", { name: "Annulla", exact: true });
    // A key first: the last input was the mouse, and a script focus after a
    // mouse click does not show the ring (`:focus-visible`).
    await page.keyboard.press("Shift");
    await undo.focus();
    await expect(undo).toBeFocused();
    expect(await focusRing(page)).not.toBe("nessuno");
    await page.keyboard.press("Enter");
    await expect(toast).toBeHidden();
    expect(
      fake.writes().filter((write) => write.name === "delete_event_occurrence"),
    ).toEqual([]);
  });

  test("errore di lettura: «Riprova» poi «Torna a Oggi», con l'anello", async ({
    page,
  }) => {
    await open(page, { reads: "error" }, { ready: false });
    await expect(page.getByRole("heading", { level: 1 })).toHaveText(
      "Questa pagina non si è caricata",
      { timeout: 20_000 },
    );
    // Tab reaches «Riprova» and then «Torna a Oggi», in this order.
    const retry = page.getByRole("button", { name: "Riprova", exact: true });
    await retry.focus();
    expect(await focusRing(page)).not.toBe("nessuno");
    await page.keyboard.press("Tab");
    expect(await focusName(page)).toBe("Torna a Oggi");
  });
});

// --- touch areas --------------------------------------------------------------------

/**
 * True when the 44 x 44 px square around the centre of the control hits the
 * control (or something inside it): the touch area is the whole square.
 */
async function hasTouchArea(target: Locator, size = 44) {
  await target.evaluate((el) =>
    el.scrollIntoView({ block: "center", inline: "nearest" }),
  );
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

async function expectTouchAreas(controls: Locator[]) {
  for (const control of controls) {
    const name =
      (await control.getAttribute("aria-label")) ??
      (await control.innerText().catch(() => "")) ??
      "";
    expect(await hasTouchArea(control), `area di tocco: ${name}`).toBe(true);
  }
}

test.describe("aree di tocco di almeno 44 px (mobile)", () => {
  test.beforeEach(({}, testInfo) => {
    test.skip(!isMobile(testInfo.project.name), "area di tocco: solo mobile");
  });

  test("dettaglio con un figlio", async ({ page }) => {
    await open(page);
    await expectTouchAreas([
      page
        .getByRole("link", { name: "Indietro", exact: true })
        .or(page.getByRole("button", { name: "Indietro", exact: true }))
        .filter({ visible: true })
        .first(),
      editButton(page),
      main(page).getByRole("button", {
        name: "Cambia chi lo porta",
        exact: true,
      }),
      main(page).getByRole("button", {
        name: "Cambia chi lo riprende",
        exact: true,
      }),
      main(page).getByRole("link", { name: /^Indicazioni/ }),
      main(page).getByRole("button", {
        name: "Elimina l'impegno",
        exact: true,
      }),
    ]);
  });

  test("#833: la scelta «Solo da questa volta in poi» / «Tutto l'impegno»", async ({
    page,
  }) => {
    const ask = await openRepeatingAsk(page);
    await expectTouchAreas([
      ask.getByRole("button", { name: "Solo da questa volta in poi" }),
      ask.getByRole("button", { name: "Tutto l'impegno" }),
      ask.getByRole("button", { name: "Annulla" }),
    ]);
  });

  test("«Da verificare»", async ({ page }) => {
    await open(page, { row: DA_VERIFICARE }, { day: "2026-11-21" });
    await expectTouchAreas([
      page.getByRole("button", { name: "Sì, confermo", exact: true }),
      main(page).getByRole("button", { name: "Cambia l'ora", exact: true }),
      main(page).getByRole("button", { name: "Cambia per chi", exact: true }),
    ]);
  });

  test("privato visto da chi l'ha creato", async ({ page }) => {
    await open(page, { row: CALL }, { day: "2026-11-19" });
    await expectTouchAreas([
      main(page).getByRole("button", {
        name: "Cambia chi lo vede",
        exact: true,
      }),
    ]);
  });

  test("fogli", async ({ page }) => {
    await open(page);
    await openRides(page);
    const controls: Locator[] = [
      ridesSheet(page).getByRole("button", { name: "Chiudi" }),
      ridesSheet(page).getByRole("button", { name: "Fatto", exact: true }),
      ridesSheet(page).getByRole("button", { name: "Annulla", exact: true }),
    ];
    for (const group of ["Lo porta", "Lo riprende"]) {
      const buttons = await ridesSheet(page)
        .getByRole("group", { name: group, exact: true })
        .getByRole("button")
        .all();
      expect(buttons.length, group).toBeGreaterThan(1);
      controls.push(...buttons);
    }
    await expectTouchAreas(controls);
  });

  test("«Modifica l'impegno»", async ({ page }) => {
    await open(page);
    await openEdit(page);
    const form = editSheet(page);
    const controls: Locator[] = [
      form.getByRole("button", { name: "Chiudi" }),
      saveButton(page),
      form.getByLabel("Titolo"),
      form.getByLabel("Dove"),
      form.getByLabel("Note"),
    ];
    for (const group of ["Chi", "Chi lo vede"]) {
      const buttons = await form
        .getByRole("group", { name: group, exact: true })
        .getByRole("button")
        .all();
      expect(buttons.length, group).toBeGreaterThan(1);
      controls.push(...buttons);
    }
    await expectTouchAreas(controls);
  });

  test("dialoghi", async ({ page }) => {
    await open(page);
    await openChoiceDialog(page);
    await expectTouchAreas(
      await page.getByRole("alertdialog").getByRole("button").all(),
    );
  });

  test("dialogo di eliminazione", async ({ page }) => {
    await open(page);
    await main(page)
      .getByRole("button", { name: "Elimina l'impegno", exact: true })
      .click();
    await expect(page.getByRole("alertdialog")).toBeVisible();
    await waitForAnimationsToEnd(page);
    await expectTouchAreas(
      await page.getByRole("alertdialog").getByRole("button").all(),
    );
  });

  test("«Non c'è più»", async ({ page }) => {
    await open(page, { reads: "missing" }, { ready: false });
    await expectTouchAreas([
      page.getByRole("link", { name: "Vai al calendario", exact: true }),
    ]);
  });

  test("errore di lettura", async ({ page }) => {
    await open(page, { reads: "error" }, { ready: false });
    await expect(page.getByRole("button", { name: "Riprova" })).toBeVisible({
      timeout: 20_000,
    });
    await expectTouchAreas([
      page.getByRole("button", { name: "Riprova" }),
      page.getByRole("link", { name: "Torna a Oggi" }),
    ]);
  });
});

// --- #830: the delete confirmation as a bottom sheet -----------------------------------

test.describe("#830: conferma di eliminazione, foglio dal basso", () => {
  test("telefono: axe, fuoco su «Annulla», Tab senza trappola, Esc", async ({
    page,
  }, testInfo) => {
    test.skip(!isMobile(testInfo.project.name), "il foglio è del telefono");
    await open(page);
    const remove = main(page).getByRole("button", {
      name: "Elimina l'impegno",
      exact: true,
    });
    await remove.click();
    const sheet = page.getByRole("alertdialog");
    await expect(sheet).toHaveClass(/\bfoglio\b/);
    await expect(sheet).toHaveAccessibleName("Eliminare «Nuoto Sofia»?");
    await expect(sheet).toHaveAttribute("aria-modal", "true");
    await expect(sheet.getByRole("button", { name: "Annulla" })).toBeFocused();
    await waitForAnimationsToEnd(page);
    expect(await seriousViolations(page)).toEqual([]);
    // Tab never leaves the sheet and reaches the X and «Annulla».
    const seen: string[] = [];
    for (let i = 0; i < 6; i++) {
      await page.keyboard.press("Tab");
      expect(await inside(page, '[role="alertdialog"]')).toBe(true);
      seen.push(await focusName(page));
    }
    expect(seen).toEqual(expect.arrayContaining(["Chiudi", "Annulla"]));
    await page.keyboard.press("Escape");
    await expect(sheet).toHaveCount(0);
    await expect(remove).toBeFocused();
  });

  test("impegno singolo: dialogo k3-03 anche sul telefono, senza X", async ({
    page,
  }) => {
    await open(page, { row: CENA }, { day: "2026-11-20" });
    await main(page)
      .getByRole("button", { name: "Elimina l'impegno", exact: true })
      .click();
    const dialog = page.getByRole("alertdialog");
    await expect(dialog).toHaveClass(/\bdialogo\b/);
    await expect(dialog.getByRole("button", { name: "Chiudi" })).toHaveCount(0);
    await waitForAnimationsToEnd(page);
    expect(await seriousViolations(page)).toEqual([]);
  });

  test("finestra bassa 1280×500: foglio, axe e fuoco su «Annulla»", async ({
    page,
  }, testInfo) => {
    test.skip(testInfo.project.name !== "desktop", "una sola volta");
    await page.setViewportSize({ width: 1280, height: 500 });
    await open(page);
    await main(page)
      .getByRole("button", { name: "Elimina l'impegno", exact: true })
      .click();
    const sheet = page.getByRole("alertdialog");
    await expect(sheet).toHaveClass(/\bfoglio\b/);
    await expect(sheet.getByRole("button", { name: "Annulla" })).toBeFocused();
    await waitForAnimationsToEnd(page);
    expect(await seriousViolations(page)).toEqual([]);
  });
});
