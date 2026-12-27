import { type Page } from "@playwright/test";
import { column, setClock } from "../fixtures/casa";
import { NOW, dialogOf } from "../fixtures/aggiungi";
import {
  deadlinesOf,
  editUrl,
  expectGone,
  expectPreview,
  goneMessage,
  sheet,
  shoppingOf,
  tapRowTitle,
  todoGroup,
  todoRow,
  todosOf,
  toastWith,
  waitForSheet,
} from "../fixtures/aggiungi-casa";
import { pickDay } from "../fixtures/campi-data-ora";
import { chooseLens, expect, greeting, test } from "../fixtures/oggi";
import { showSpesaField, spesaTitle } from "../fixtures/spesa";
import {
  bodyText,
  contextLike,
  goTo,
  showColumn,
} from "../fixtures/percorso-casa";
import {
  allRows,
  emptyTitle,
  expectReady,
  rowsOf,
  typeSearch,
} from "../fixtures/ricerca";

// Percorso della casa (#307): Spesa, Da fare e Scadenze creati da Casa e da
// Aggiungi, spuntati, modificati e ritrovati in Oggi e in Ricerca, e poi
// l'isolamento: un adulto di un altro Nest non vede e non raggiunge niente.
// Un solo test attraversa tutte le pagine, come farebbe una persona. Le pagine
// hanno già i loro test: qui conta il filo che le unisce. L'orologio del browser
// è fermo a martedì 20 ottobre 2026, 15:52 (come nei test di Aggiungi). Ogni
// test costruisce i propri Nest usa e getta.

test.use({ locale: "it-IT", timezoneId: "Europe/Rome" });

const SPESA_FIELD = "Aggiungi alla spesa";
const NONNA = "Chiamare la nonna";
const CUFFIA = "Comprare la cuffia";
const BOLLO = "Bollo auto";
const ASSICURAZIONE = "Assicurazione casa";

// Only what the person sees: on the phone, after the sheet of Aggiungi has been
// opened and closed several times, the DOM holds a second, hidden copy of the
// list of Spesa (8 rows found for 4 on screen). The copy is not visible, so
// the journey counts the visible rows; the copy is reported in the outcome.
const toTake = (page: Page) =>
  page.getByTestId("spesa-da-prendere").filter({ visible: true });
const taken = (page: Page) =>
  page.getByTestId("spesa-presi").filter({ visible: true });
const titles = (scope: ReturnType<typeof toTake>) =>
  scope.locator(".riga-lista__titolo");
const deadlineRow = (page: Page, title: string) =>
  column(page, "Scadenze")
    .getByTestId("scadenza-riga")
    .filter({ hasText: title });

/**
 * Loads the page of Casa again before opening the sheet of Aggiungi a second
 * time. KNOWN DEFECT (see percorso-casa-aggiungi-ripetuto.spec.ts): without a
 * reload the second opening in the same session changes the address but shows
 * no sheet. This journey is about everything that comes after, so it does not
 * depend on it; the defect has its own tests.
 */
async function reloadCasa(page: Page): Promise<void> {
  await page.reload();
  await expect(
    page.getByRole("heading", { level: 1, name: "Casa" }),
  ).toBeVisible({ timeout: 20_000 });
  await expect(page.locator('[aria-busy="true"]')).toHaveCount(0);
}

/**
 * Opens the sheet of Aggiungi over the page of Casa. The pages of Casa have no
 * entry to the sheet of their own since F5 (the bottom bar lost its «+», the
 * quick field adds in place): the app router is asked, as a link would do.
 */
async function openAddFromHere(
  page: Page,
  kind: "spesa" | "da-fare" | "scadenza",
): Promise<void> {
  await reloadCasa(page);
  // Since A2 (#535) a plain «/aggiungi» opens «Nuovo impegno»; Spesa, Da fare
  // and Scadenza are asked with «?tipo=», as the empty states of Casa do.
  await expect(async () => {
    await page.evaluate(
      (href) =>
        (
          window as unknown as {
            next: { router: { push: (href: string) => void } };
          }
        ).next.router.push(href),
      `/aggiungi?tipo=${kind}`,
    );
    await expect(dialogOf(page)).toBeVisible({ timeout: 2000 });
  }).toPass();
  await waitForSheet(page, "add");
}

const deadlineDialog = (page: Page, name: string) =>
  page.getByRole("dialog", { name, exact: true });

/** Fills the sheet «Nuova scadenza» and saves it. */
async function saveDeadline(page: Page, title: string, date: string) {
  const dialog = deadlineDialog(page, "Nuova scadenza");
  await dialog.getByLabel("Che cosa scade", { exact: true }).fill(title);
  await pickDay(dialog.getByLabel(/^Quando(,|$)/), date);
  await dialog.getByRole("button", { name: "Aggiungi", exact: true }).click();
  await expect(dialog).toHaveCount(0);
}

test.describe("percorso della casa", () => {
  test("percorso: creo da Casa e da Aggiungi, spunto, modifico, ritrovo in Oggi e in Ricerca; un altro Nest non vede niente", async ({
    page,
    browser,
    baseURL,
    casa,
    bianchi,
  }) => {
    test.setTimeout(300_000);
    await setClock(page, NOW);
    // The browser clock is fixed on 20 October 2026, but the database checks
    // «done_at» against its own real clock and accepts only the last 30 days
    // (and refuses the tap, rolling the row back, once that day is older). So
    // the tap «Segna come fatto» is sent with the real time of the test run.
    await page.route("**/rest/v1/todos*", async (route) => {
      const request = route.request();
      const body = request.postData();
      if (request.method() === "PATCH" && body?.includes('"done_at":"')) {
        const patch = JSON.parse(body) as { done_at?: string | null };
        if (typeof patch.done_at === "string") {
          patch.done_at = new Date().toISOString();
          await route.continue({ postData: JSON.stringify(patch) });
          return;
        }
      }
      await route.continue();
    });
    await casa.signIn(page, baseURL, "Marco");
    await page.goto("/oggi");
    await expect(
      page.getByRole("heading", { level: 1, name: greeting }),
    ).toBeVisible({ timeout: 20_000 });

    // ---- Da Oggi a Casa: la Spesa si aggiunge dal campo veloce
    await goTo(page, "Casa", /\/casa\/spesa$/);
    await showColumn(page, "Spesa");
    const quick = page.getByRole("textbox", { name: SPESA_FIELD });
    // On the phone the field is closed until the + opens it.
    await expect(page.getByTestId("spesa-caricamento")).toHaveCount(0, {
      timeout: 20_000,
    });
    await showSpesaField(page);
    await quick.fill("Latte");
    await quick.press("Enter");
    await expect(titles(toTake(page))).toHaveText(["Latte"]);
    await quick.fill("Pane");
    await quick.press("Enter");
    await expect(titles(toTake(page))).toHaveText(["Latte", "Pane"]);
    await expect
      .poll(async () => (await shoppingOf(casa, "Marco")).map((r) => r.name))
      .toEqual(["Latte", "Pane"]);

    // ---- Da Casa: «Da fare» vuoto porta ad Aggiungi con il tipo già scelto
    await showColumn(page, "Da fare");
    await expect(
      column(page, "Da fare").getByText("Niente da fare", { exact: true }),
    ).toBeVisible();
    // The empty box of Da fare has no button of its own (#541): the sheet is
    // asked as the app router does.
    await openAddFromHere(page, "da-fare");
    const add = sheet(page);
    await expect(add.type("Da fare")).toHaveAttribute("aria-pressed", "true");
    await add.field.fill("Laura deve chiamare la nonna entro venerdì");
    await expect(add.button("Dai a Laura")).toBeVisible();
    await add.button("Dai a Laura").click();
    await expect(add.dialog).toHaveCount(0);
    await expect(
      toastWith(page, "Dato a Laura: Chiamare la nonna."),
    ).toBeVisible();
    await expect(todoRow(page, NONNA)).toBeVisible({ timeout: 20_000 });
    await expect(todoGroup(page, "Laura")).toContainText(NONNA);

    // ---- Da Casa: in «Scadenze» vuoto, «Nuova scadenza» apre il suo foglio
    await reloadCasa(page);
    await showColumn(page, "Scadenze");
    await expect(
      column(page, "Scadenze").getByText("Nessuna scadenza"),
    ).toBeVisible();
    await column(page, "Scadenze")
      .getByRole("button", { name: "Nuova scadenza", exact: true })
      .click();
    await saveDeadline(page, BOLLO, "2026-12-07");
    await expect(
      toastWith(page, "Aggiunta. Bollo auto, 7 dicembre."),
    ).toBeVisible();
    await expect(deadlineRow(page, BOLLO)).toBeVisible({ timeout: 20_000 });
    await expect(
      deadlineRow(page, BOLLO).locator(".riga-lista__info"),
    ).toHaveText("7 dicembre");

    // ---- Da Aggiungi (dalla barra): una spesa, un da fare, una scadenza
    await openAddFromHere(page, "spesa");
    await expect(sheet(page).type("Spesa")).toHaveAttribute(
      "aria-pressed",
      "true",
    );
    await sheet(page).field.fill("caffè e 6 uova");
    await expectPreview(page, [
      { name: "Caffè" },
      { name: "Uova", quantity: "6" },
    ]);
    await sheet(page).button("Aggiungi 2 cose").click();
    await expect(sheet(page).dialog).toHaveCount(0);
    await expect(toastWith(page, "2 cose aggiunte alla spesa.")).toBeVisible();

    await openAddFromHere(page, "da-fare");
    await expect(sheet(page).type("Da fare")).toHaveAttribute(
      "aria-pressed",
      "true",
    );
    await sheet(page).field.fill("comprare la cuffia per Sofia entro giovedì");
    await sheet(page).button("Aggiungi ai da fare").click();
    await expect(sheet(page).dialog).toHaveCount(0);
    await expect(
      toastWith(page, "Aggiunto ai da fare: Comprare la cuffia."),
    ).toBeVisible();

    // «/aggiungi?tipo=scadenza» opens the same sheet (A9).
    await reloadCasa(page);
    await page.evaluate(() =>
      (
        window as unknown as {
          next: { router: { push: (href: string) => void } };
        }
      ).next.router.push("/aggiungi?tipo=scadenza"),
    );
    await saveDeadline(page, ASSICURAZIONE, "2026-10-24");
    await expect(
      toastWith(page, "Aggiunta. Assicurazione casa, 24 ottobre."),
    ).toBeVisible();

    // Quello che Aggiungi ha creato è anche in Casa e nel database.
    await showColumn(page, "Spesa");
    await expect(titles(toTake(page))).toHaveText([
      "Latte",
      "Pane",
      "Caffè",
      "Uova",
    ]);
    await showColumn(page, "Da fare");
    await expect(todoRow(page, CUFFIA)).toBeVisible({ timeout: 20_000 });
    await showColumn(page, "Scadenze");
    await expect(deadlineRow(page, ASSICURAZIONE)).toBeVisible({
      timeout: 20_000,
    });
    await expect(deadlineRow(page, BOLLO)).toBeVisible();
    const todos = await todosOf(casa, "Marco");
    expect(todos.map((t) => t.title).sort()).toEqual([NONNA, CUFFIA]);
    expect(todos.find((t) => t.title === NONNA)).toMatchObject({
      assignee_member_id: casa.members["Laura"],
      due_date: "2026-10-23",
    });
    expect(todos.find((t) => t.title === CUFFIA)).toMatchObject({
      for_member_id: casa.members["Sofia"],
      due_date: "2026-10-22",
    });
    const deadlines = await deadlinesOf(casa, "Marco");
    expect(deadlines.map((d) => [d.title, d.due_date]).sort()).toEqual([
      [ASSICURAZIONE, "2026-10-24"],
      [BOLLO, "2026-12-07"],
    ]);

    // ---- Spunto: una cosa presa e una cosa fatta
    await showColumn(page, "Spesa");
    await page.getByRole("checkbox", { name: "Preso: Latte" }).click();
    await expect(
      taken(page).getByRole("checkbox", { name: "Rimetti in lista: Latte" }),
    ).toBeVisible();
    await expect(titles(toTake(page))).toHaveText(["Pane", "Caffè", "Uova"]);
    await expect
      .poll(async () => {
        const rows = await shoppingOf(casa, "Marco");
        return rows.find((r) => r.name === "Latte")?.checked_at ?? null;
      })
      .not.toBeNull();

    await showColumn(page, "Da fare");
    await page
      .getByRole("checkbox", { name: `Segna come fatto: ${NONNA}` })
      .click();
    await expect(
      page.getByRole("checkbox", { name: `Rimetti da fare: ${NONNA}` }),
    ).toBeVisible();
    await expect
      .poll(async () => {
        const rows = await casa.todoRows();
        return rows.find((r) => r.title === NONNA)?.done_at ?? null;
      })
      .not.toBeNull();

    // ---- Modifico: il da fare passa a Laura «entro lunedì», la scadenza cambia data
    await reloadCasa(page);
    await showColumn(page, "Da fare");
    await tapRowTitle(page, CUFFIA);
    const edit = sheet(page, "edit");
    await edit.person("Laura").click();
    await edit.field.focus();
    await edit.field.press("Control+End");
    await edit.field.pressSequentially(" entro lunedì");
    await edit.button("Salva").click();
    await expect(edit.dialog).toHaveCount(0);
    await expect(toastWith(page, "Modifiche salvate.")).toBeVisible();
    await expect(todoRow(page, CUFFIA).locator(".avatar")).toHaveText("L");
    await expect(
      todoRow(page, CUFFIA).locator(".riga-lista__info"),
    ).toContainText("Per Sofia · entro 26 ottobre");

    await reloadCasa(page);
    await showColumn(page, "Scadenze");
    // The row is the link to the page of the deadline
    await deadlineRow(page, BOLLO).click();
    await expect(
      page.getByRole("heading", { level: 1, name: BOLLO }),
    ).toBeVisible({ timeout: 20_000 });
    const modify = { name: "Modifica", exact: true } as const;
    await page
      .getByRole("button", modify)
      .or(page.getByRole("link", modify))
      .filter({ visible: true })
      .first()
      .click();
    const change = deadlineDialog(page, "Modifica scadenza");
    await pickDay(change.getByLabel(/^Quando(,|$)/), "2026-12-09");
    await change.getByRole("button", { name: "Salva", exact: true }).click();
    await expect(change).toHaveCount(0);
    await expect(toastWith(page, "Modifiche salvate.")).toBeVisible();
    await page.goto("/casa/scadenze");
    await expect(
      deadlineRow(page, BOLLO).locator(".riga-lista__info"),
    ).toHaveText("9 dicembre");
    await expect
      .poll(async () => {
        const rows = await deadlinesOf(casa, "Marco");
        const row = rows.find((r) => r.title === BOLLO);
        return row?.due_date ?? null;
      })
      .toBe("2026-12-09");

    // ---- Oggi: i conti della spesa (le tessere con scadenze e cose da fare
    // tornano con A1b)
    await goTo(page, "Oggi", /\/oggi$/);
    await expect(
      page.getByRole("heading", { level: 1, name: greeting }),
    ).toBeVisible({ timeout: 20_000 });
    await chooseLens(page, "Io");
    const shopping = page
      .getByRole("list", { name: "Conti di oggi" })
      .getByRole("link", { name: "3 in spesa" });
    await expect(shopping).toBeVisible({ timeout: 20_000 });
    await expect(shopping).toHaveAttribute("href", "/casa/spesa");

    // ---- Ricerca: ritrovo quello che c'è, non quello che è già fatto
    await page.goto("/ricerca");
    await expectReady(page);
    await typeSearch(page, "pane");
    await expect(rowsOf(page, "shopping_item")).toHaveCount(1);
    await expect(rowsOf(page, "shopping_item")).toHaveAttribute(
      "href",
      "/casa/spesa",
    );
    await typeSearch(page, "cuffia");
    await expect(rowsOf(page, "todo")).toHaveCount(1);
    // On the phone the row of a thing to do holds a box and the title is the
    // link; on desktop the whole row is the link.
    await expect(
      rowsOf(page, "todo").locator("xpath=self::a | descendant::a"),
    ).toHaveAttribute("href", "/casa/da-fare");
    await typeSearch(page, "latte");
    await expect(emptyTitle(page)).toContainText(
      "Nessun risultato per «latte»",
    );
    await typeSearch(page, "nonna");
    await expect(emptyTitle(page)).toContainText(
      "Nessun risultato per «nonna»",
    );
    await typeSearch(page, "bollo");
    await expect(rowsOf(page, "deadline")).toHaveCount(1);
    await expect(rowsOf(page, "deadline")).toContainText(BOLLO);
    await rowsOf(page, "deadline").click();
    await expect(page).toHaveURL(/\/casa\/scadenze$/);
    await expect(deadlineRow(page, BOLLO)).toBeVisible({ timeout: 20_000 });

    // ---- Isolamento: un adulto di un altro Nest non vede e non raggiunge niente
    const ids = {
      todo: todos.find((t) => t.title === CUFFIA)!.id,
      deadline: deadlines.find((d) => d.title === BOLLO)!.id,
    };
    const context = await contextLike(browser, baseURL, page);
    try {
      await bianchi.signInContext(context, baseURL, "Giulia");
      const other = await context.newPage();
      const mine = [NONNA, CUFFIA, BOLLO, ASSICURAZIONE];
      const never = async (label: string) => {
        const text = await bodyText(other);
        for (const title of mine) {
          expect(text, `${label}: ${title}`).not.toContain(title);
        }
      };

      await other.goto("/casa/spesa");
      await expect(column(other, "Spesa")).toBeVisible({ timeout: 20_000 });
      await expect(spesaTitle(other)).toBeVisible();
      await expect(toTake(other)).toHaveCount(0);
      await expect(taken(other)).toHaveCount(0);

      await other.goto("/casa/da-fare");
      await expect(
        column(other, "Da fare").getByText("Niente da fare", { exact: true }),
      ).toBeVisible({ timeout: 20_000 });
      await never("Da fare");

      await other.goto("/casa/scadenze");
      await expect(
        column(other, "Scadenze").getByText("Nessuna scadenza"),
      ).toBeVisible({ timeout: 20_000 });
      await never("Scadenze");

      await other.goto("/oggi");
      await expect(
        other.getByRole("heading", { level: 1, name: greeting }),
      ).toBeVisible({ timeout: 20_000 });
      await expect(other.locator('[aria-busy="true"]')).toHaveCount(0);
      await expect(
        other.getByRole("link", { name: /^\d+ in spesa$/ }),
      ).toHaveCount(0);
      await expect(
        other.getByRole("link", { name: "Spesa vuota" }),
      ).toBeVisible();
      await never("Oggi");

      await other.goto("/ricerca");
      await expectReady(other);
      for (const word of [
        "pane",
        "caffè",
        "cuffia",
        "nonna",
        "bollo",
        "assicurazione",
      ]) {
        await typeSearch(other, word);
        await expect(emptyTitle(other)).toContainText(
          `Nessun risultato per «${word}»`,
        );
        await expect(allRows(other)).toHaveCount(0);
      }

      // Per indirizzo diretto: «Questa cosa non c'è più», senza il titolo.
      await other.goto(editUrl(ids.todo));
      await expect(goneMessage(other)).toBeVisible({ timeout: 20_000 });
      await expectGone(other);
      await expect(other.getByText(CUFFIA)).toHaveCount(0);
      await other.goto(`/casa/scadenze/${ids.deadline}`);
      await expect(
        other.getByText("Questa cosa non c'è più", { exact: true }),
      ).toBeVisible({ timeout: 20_000 });
      await expect(other.getByText(BOLLO)).toHaveCount(0);
    } finally {
      await context.close();
    }

    // Con la sua sessione Giulia non legge, non crea, non modifica, non toglie.
    const giulia = bianchi.users["Giulia"]!.client;
    for (const table of ["todos", "deadlines", "shopping_items"] as const) {
      const read = await giulia.from(table).select("id");
      expect(read.error, table).toBeNull();
      expect(read.data ?? [], table).toEqual([]);
    }
    const intruder = await giulia.from("todos").insert({
      household_id: casa.householdId,
      title: "Intruso",
    });
    expect(intruder.error).not.toBeNull();
    await giulia.from("todos").update({ title: "Cambiata" }).eq("id", ids.todo);
    await giulia.from("todos").delete().eq("id", ids.todo);
    await giulia.from("deadlines").delete().eq("id", ids.deadline);
    await giulia
      .from("shopping_items")
      .delete()
      .eq("household_id", casa.householdId);
    expect((await casa.todoRows()).map((t) => t.title).sort()).toEqual([
      NONNA,
      CUFFIA,
    ]);
    expect(
      (await deadlinesOf(casa, "Marco")).map((d) => d.title).sort(),
    ).toEqual([ASSICURAZIONE, BOLLO]);
    expect(await shoppingOf(casa, "Marco")).toHaveLength(4);
  });
});
