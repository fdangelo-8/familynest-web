import type { Page } from "@playwright/test";
import { pickDay } from "../fixtures/campi-data-ora";
import { expect, test, type CasaNest } from "../fixtures/casa";
import {
  assigneesOf,
  deadlinesOf,
  holdRpc,
  idsOf,
  secondBrowser,
  toastWith,
} from "../fixtures/aggiungi-casa";

// The sheet «Nuova scadenza» (A9, #542): creation, validation, «Solo io» and
// the old address of Aggiungi. The browser clock is fixed at Tuesday 20 October
// 2026, 15:52 in Rome. Every test builds its own throwaway Nests. No test uses
// a health-related deadline (D1).

test.use({ locale: "it-IT", timezoneId: "Europe/Rome" });

const NOW = new Date("2026-10-20T13:52:00Z");

const newSheet = (page: Page) =>
  page.getByRole("dialog", { name: "Nuova scadenza" });
const what = (page: Page) =>
  newSheet(page).getByLabel("Che cosa scade", { exact: true });
const when = (page: Page) =>
  // A date button is named «<label>, <day>» once it has a day
  newSheet(page).getByLabel(/^Quando(,|$)/);
const add = (page: Page) =>
  newSheet(page).getByRole("button", { name: "Aggiungi", exact: true });
const change = (page: Page, row: string) =>
  newSheet(page).getByRole("button", { name: `Cambia ${row}`, exact: true });
const sub = (page: Page, name: string) =>
  page.getByRole("dialog", { name, exact: true });
const done = (page: Page, name: string) =>
  sub(page, name).getByRole("button", { name: "Fatto", exact: true });

async function openNew(
  page: Page,
  baseURL: string | undefined,
  nest: CasaNest,
  who: string,
  path = "/casa/scadenze",
) {
  await page.clock.install({ time: NOW });
  await nest.signIn(page, baseURL, who);
  await page.goto(path);
  if (path === "/casa/scadenze") {
    // The list has been read, so the page is hydrated: a click before that is
    // lost (run 52160990963, part 1)
    await expect(page.locator('[aria-busy="true"]')).toHaveCount(0, {
      timeout: 20_000,
    });
    await page
      .getByRole("button", { name: "Nuova scadenza", exact: true })
      .click();
  }
  await expect(what(page)).toBeVisible({ timeout: 20_000 });
}

test.describe("Nuova scadenza", () => {
  test("valori di partenza, e «Aggiungi» spento finché mancano cosa e quando", async ({
    page,
    baseURL,
    casa,
  }) => {
    await openNew(page, baseURL, casa, "Marco");
    const s = newSheet(page);
    await expect(add(page)).toBeDisabled();
    await what(page).fill("Bollo auto");
    await expect(add(page)).toBeDisabled();
    await pickDay(when(page), "2026-12-07");
    await expect(add(page)).toBeEnabled();
    for (const value of [
      "Tutta la casa",
      "30 giorni, 7 giorni e 1 giorno prima",
      "Tutti gli adulti",
      "Tutti in casa",
    ]) {
      await expect(s.getByText(value, { exact: true })).toBeVisible();
    }
    // «Si ripete» starts closed, on «Mai»
    await expect(
      s.getByRole("button", { name: /^Si ripete Mai/ }),
    ).toHaveAttribute("aria-expanded", "false");
  });

  test("salvare crea la scadenza con gli avvisi 30, 7 e 1 e dice quale", async ({
    page,
    baseURL,
    casa,
  }) => {
    await openNew(page, baseURL, casa, "Marco");
    await what(page).fill("Bollo auto");
    await pickDay(when(page), "2026-12-07");
    await add(page).click();

    await expect(newSheet(page)).toHaveCount(0);
    await expect(
      toastWith(page, "Aggiunta. Bollo auto, 7 dicembre."),
    ).toBeVisible();
    const rows = await deadlinesOf(casa, "Marco");
    expect(rows).toHaveLength(1);
    expect(rows[0]).toMatchObject({
      title: "Bollo auto",
      due_date: "2026-12-07",
      for_member_id: null,
      is_private: false,
      note: null,
    });
    expect([...rows[0]!.reminder_days].sort((a, b) => b - a)).toEqual([
      30, 7, 1,
    ]);
  });

  test("«Riguarda» e «Avviso» si scelgono nei fogli piccoli e si salvano", async ({
    page,
    baseURL,
    casa,
  }) => {
    await openNew(page, baseURL, casa, "Marco");
    await what(page).fill("Rinnovo carta d'identità");
    await pickDay(when(page), "2027-03-15");

    await change(page, "Riguarda").click();
    const about = sub(page, "Riguarda");
    await about.getByRole("radio", { name: "Sofia", exact: true }).click();
    await done(page, "Riguarda").click();
    await expect(about).toHaveCount(0);
    await expect(change(page, "Riguarda")).toBeFocused();

    await change(page, "Avviso").click();
    const reminder = sub(page, "Avviso");
    for (const name of [
      "30 giorni prima",
      "7 giorni prima",
      "1 giorno prima",
    ]) {
      await reminder.getByRole("button", { name, exact: true }).click();
    }
    await done(page, "Avviso").click();
    await expect(
      newSheet(page).getByText("Nessun avviso", { exact: true }),
    ).toBeVisible();

    await add(page).click();
    await expect(newSheet(page)).toHaveCount(0);
    const rows = await deadlinesOf(casa, "Marco");
    expect(rows).toHaveLength(1);
    expect(rows[0]!.for_member_id).toBe(casa.members["Sofia"]);
    expect(rows[0]!.reminder_days).toEqual([]);
  });

  test("una data passata dà l'errore sotto «Quando», col fuoco lì", async ({
    page,
    baseURL,
    casa,
  }) => {
    await openNew(page, baseURL, casa, "Marco");
    await what(page).fill("Passaporto");
    await pickDay(when(page), "2026-03-01");
    await add(page).click();
    await expect(when(page)).toHaveAttribute("aria-invalid", "true");
    await expect(when(page)).toHaveAccessibleDescription(
      /Questa data è già passata: scegli una data da oggi in poi\.$/,
    );
    await expect(when(page)).toBeFocused();
    expect(await deadlinesOf(casa, "Marco")).toHaveLength(0);
  });

  test("una data oltre il 2100 dà l'errore sotto «Quando»", async ({
    page,
    baseURL,
    casa,
  }) => {
    await openNew(page, baseURL, casa, "Marco");
    await what(page).fill("Passaporto");
    await pickDay(when(page), "2101-01-01");
    await add(page).click();
    await expect(when(page)).toHaveAccessibleDescription(
      /Scegli una data entro il 2100\.$/,
    );
    expect(await deadlinesOf(casa, "Marco")).toHaveLength(0);
  });

  test("numero sbagliato: il fuoco va lì anche col riquadro chiuso, poi Esc chiude riquadro e foglio", async ({
    page,
    baseURL,
    casa,
  }) => {
    await openNew(page, baseURL, casa, "Marco");
    await what(page).fill("Bollo auto");
    await pickDay(when(page), "2026-12-07");
    const head = newSheet(page).getByRole("button", { name: /^Si ripete/ });
    const number = newSheet(page).getByRole("textbox", {
      name: "Numero di giorni",
    });
    await head.click();
    await number.fill("0");
    await head.click();
    await expect(head).toHaveAttribute("aria-expanded", "false");

    await add(page).click();
    await expect(head).toHaveAttribute("aria-expanded", "true");
    await expect(number).toBeFocused();
    await expect(number).toHaveAccessibleDescription(
      "Scrivi un numero di giorni da 1 a 365.",
    );

    await page.keyboard.press("Escape");
    await expect(head).toHaveAttribute("aria-expanded", "false");
    await expect(newSheet(page)).toBeVisible();
    await page.keyboard.press("Escape");
    await expect(newSheet(page)).toHaveCount(0);
    expect(await deadlinesOf(casa, "Marco")).toHaveLength(0);
  });

  test("numero sbagliato: il messaggio è in vista nel corpo del foglio", async ({
    page,
    baseURL,
    casa,
  }, testInfo) => {
    const mobile = testInfo.project.name === "mobile";
    await page.setViewportSize(
      mobile ? { width: 390, height: 844 } : { width: 1280, height: 800 },
    );
    await openNew(page, baseURL, casa, "Marco");
    await what(page).fill("Bollo auto");
    await pickDay(when(page), "2026-12-07");
    await newSheet(page)
      .getByRole("button", { name: /^Si ripete/ })
      .click();
    const number = newSheet(page).getByRole("textbox", {
      name: "Numero di giorni",
    });
    await number.fill("400");
    await add(page).click();

    await expect(number).toBeFocused();
    // In view means inside the part that scrolls, not under the foot.
    await expect(
      newSheet(page).getByText("Scrivi un numero di giorni da 1 a 365.", {
        exact: true,
      }),
    ).toBeInViewport({ ratio: 1 });
    expect(await deadlinesOf(casa, "Marco")).toHaveLength(0);
  });

  test("passare dal numero con Tab non cambia «Si ripete»; il clic sì", async ({
    page,
    baseURL,
    casa,
  }) => {
    await openNew(page, baseURL, casa, "Marco");
    const head = newSheet(page).getByRole("button", { name: /^Si ripete/ });
    const number = newSheet(page).getByRole("textbox", {
      name: "Numero di giorni",
    });
    await head.click();
    await page.keyboard.press("Tab");
    await expect(
      newSheet(page).getByRole("radio", { name: "Mai", exact: true }),
    ).toBeFocused();
    await page.keyboard.press("Tab");
    await expect(number).toBeFocused();
    await expect(head).toHaveAccessibleName(/^Si ripete Mai/);

    await number.click();
    await expect(head).toHaveAccessibleName(/^Si ripete Ogni … giorni/);
  });

  test("«Quando» vuoto fa da segnaposto; il numero a tre cifre ci sta anche al 200%", async ({
    page,
    baseURL,
    casa,
  }) => {
    await openNew(page, baseURL, casa, "Marco");
    const labelSize = (name: string) =>
      newSheet(page)
        .locator("label.campo__etichetta", { hasText: name })
        .evaluate((element) => getComputedStyle(element).fontSize);
    expect(await labelSize("Quando")).toBe(await labelSize("Che cosa scade"));
    await pickDay(when(page), "2026-12-07");
    await expect
      .poll(() => labelSize("Quando"))
      .not.toBe(await labelSize("Che cosa scade"));

    await newSheet(page)
      .getByRole("button", { name: /^Si ripete/ })
      .click();
    const number = newSheet(page).getByRole("textbox", {
      name: "Numero di giorni",
    });
    await number.fill("400");
    // The head says the number as written, also a wrong one
    await expect(
      newSheet(page).getByRole("button", { name: /^Si ripete/ }),
    ).toHaveAccessibleName(/^Si ripete Ogni 400 giorni/);
    await page.addStyleTag({ content: "html { font-size: 200%; }" });
    expect(
      await number.evaluate((el) => el.scrollWidth - el.clientWidth),
    ).toBeLessThanOrEqual(0);
  });

  for (const zoom of ["100%", "200%"]) {
    test(`foglio con «Si ripete» aperto al ${zoom}: testata e piede fermi, scorre solo il corpo`, async ({
      page,
      baseURL,
      casa,
    }, testInfo) => {
      const mobile = testInfo.project.name === "mobile";
      await page.setViewportSize(
        mobile ? { width: 390, height: 844 } : { width: 1280, height: 800 },
      );
      await openNew(page, baseURL, casa, "Marco");
      await page.addStyleTag({ content: `html { font-size: ${zoom}; }` });
      await newSheet(page)
        .getByRole("button", { name: /^Si ripete/ })
        .click();

      const head = newSheet(page).getByTestId("sheet-testa");
      const foot = newSheet(page).locator(".foglio__piede, .modale__piede");
      const last = change(page, "Chi lo vede");
      const top = async (target: typeof head) =>
        Math.round((await target.boundingBox())!.y);
      // Wait for the entrance of the sheet to end.
      await expect
        .poll(async () => {
          const before = await top(head);
          await page.waitForTimeout(100);
          return (await top(head)) - before;
        })
        .toBe(0);

      const [headAt, footAt] = [await top(head), await top(foot)];
      const lastAt = await top(last);
      await last.scrollIntoViewIfNeeded();
      // Something did scroll, and it was not the head nor the foot.
      await expect.poll(() => top(last)).toBeLessThan(lastAt);
      expect(await top(head)).toBe(headAt);
      expect(await top(foot)).toBe(footAt);
      await expect(head).toBeInViewport({ ratio: 1 });
      await expect(foot).toBeInViewport({ ratio: 1 });
    });
  }

  test("piede della pagina: a destra sul computer; al 200% «Annulla» sta nel pulsante", async ({
    page,
    baseURL,
    casa,
  }, testInfo) => {
    await openNew(page, baseURL, casa, "Marco");
    await what(page).fill("Bollo auto");
    await pickDay(when(page), "2026-12-07");
    await newSheet(page)
      .getByRole("button", { name: /^Si ripete/ })
      .click();
    await newSheet(page).getByText("Ogni anno", { exact: true }).click();
    await add(page).click();
    await expect(newSheet(page)).toHaveCount(0);
    await page.getByRole("link", { name: /Bollo auto/ }).click();

    const foot = page.getByTestId("piede-pagina");
    const mark = foot.getByRole("button", { name: "Segna come sistemata" });
    await expect(mark).toBeVisible({ timeout: 20_000 });
    const mobile = testInfo.project.name === "mobile";
    if (!mobile) {
      const [outer, inner] = [
        await foot.boundingBox(),
        await mark.boundingBox(),
      ];
      expect(inner!.width).toBeLessThan(outer!.width / 2);
      expect(
        Math.abs(outer!.x + outer!.width - (inner!.x + inner!.width)),
      ).toBeLessThanOrEqual(1);
      return;
    }
    await mark.click();
    const cancel = foot.getByRole("button", { name: "Annulla", exact: true });
    await expect(cancel).toBeVisible();
    // «Conferma la prossima» stays on one line, as tall as the other (#1088)
    await page.setViewportSize({ width: 390, height: 844 });
    const confirm = foot.getByRole("button", {
      name: "Conferma la prossima",
      exact: true,
    });
    await expect
      .poll(async () => Math.round((await confirm.boundingBox())!.height))
      .toBe(52);
    await page.addStyleTag({ content: "html { font-size: 200%; }" });
    expect(
      await cancel.evaluate((el) => el.scrollWidth - el.clientWidth),
    ).toBeLessThanOrEqual(0);
  });

  test("«A chi»: scegliendo Marco e Laura l'avviso è di tutti e due", async ({
    page,
    baseURL,
    casa,
  }) => {
    await openNew(page, baseURL, casa, "Marco");
    await what(page).fill("Bollo auto");
    await pickDay(when(page), "2026-12-07");
    await change(page, "A chi").click();
    const to = sub(page, "A chi");
    for (const name of ["Marco", "Laura"]) {
      await to.getByRole("button", { name, exact: true }).click();
    }
    await done(page, "A chi").click();
    await add(page).click();
    await expect(newSheet(page)).toHaveCount(0);
    const rows = await deadlinesOf(casa, "Marco");
    expect(rows).toHaveLength(1);
    expect(await assigneesOf(casa, "Marco", "deadline", rows[0]!.id)).toEqual(
      idsOf(casa, ["Marco", "Laura"]),
    );
  });

  test("doppio invio: il secondo tocco non crea due scadenze", async ({
    page,
    baseURL,
    casa,
  }) => {
    await openNew(page, baseURL, casa, "Marco");
    await what(page).fill("Bollo auto");
    await pickDay(when(page), "2026-12-07");
    const hold = await holdRpc(page, "create_deadline");
    await add(page).click();
    await expect(add(page)).toHaveAttribute("aria-busy", "true");
    await add(page).click({ force: true });
    hold.release();
    await expect(newSheet(page)).toHaveCount(0);
    expect(hold.calls()).toBe(1);
    expect(await deadlinesOf(casa, "Marco")).toHaveLength(1);
  });

  test("«Solo io»: l'avviso è solo di chi scrive e l'altro adulto non la legge", async ({
    page,
    browser,
    baseURL,
    bianchi,
  }, testInfo) => {
    await openNew(page, baseURL, bianchi, "Paolo");
    await what(page).fill("Assicurazione della casa");
    await pickDay(when(page), "2027-01-20");
    await change(page, "Chi lo vede").click();
    await sub(page, "Chi lo vede")
      .getByText("Solo io", { exact: true })
      .click();
    await done(page, "Chi lo vede").click();
    await expect(
      newSheet(page).getByText("Solo tu", { exact: true }),
    ).toBeVisible();
    await expect(change(page, "A chi")).toHaveCount(0);
    await add(page).click();
    await expect(newSheet(page)).toHaveCount(0);

    const mine = await deadlinesOf(bianchi, "Paolo");
    expect(mine).toHaveLength(1);
    expect(mine[0]!.is_private).toBe(true);
    expect(await deadlinesOf(bianchi, "Giulia")).toHaveLength(0);

    const giulia = await secondBrowser(
      browser,
      baseURL,
      testInfo.project.use.viewport,
    );
    try {
      await giulia.page.clock.install({ time: NOW });
      await bianchi.signIn(giulia.page, baseURL, "Giulia");
      await giulia.page.goto(`/casa/scadenze/${mine[0]!.id}`);
      await expect(
        giulia.page.getByText("Questa cosa non c'è più", { exact: true }),
      ).toBeVisible({ timeout: 20_000 });
      await expect(
        giulia.page.getByText("Assicurazione della casa"),
      ).toHaveCount(0);
    } finally {
      await giulia.context.close();
    }
  });

  test("/aggiungi?tipo=scadenza apre lo stesso foglio", async ({
    page,
    baseURL,
    casa,
  }) => {
    await openNew(page, baseURL, casa, "Marco", "/aggiungi?tipo=scadenza");
    await expect(add(page)).toBeDisabled();
    await expect(page.getByRole("dialog")).toHaveCount(1);
  });
});
