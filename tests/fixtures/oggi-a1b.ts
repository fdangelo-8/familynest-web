import type { Locator, Page } from "@playwright/test";
import { dayNumber, weekdayName, type CasaNest } from "./casa";
import { d, expect, reopen } from "./oggi";

// Helpers of the tests of Oggi A1b (#1001): the boxes of the house, the checks
// (#925) and «Personalizza Oggi». Data of #534 §11, with the dates of the test
// (T is the last Tuesday; the page runs with the clock stopped on T at 15:52).

export const CI = "Chiamare l'idraulico";
export const MENSA = "Pagare la mensa";
export const REGALO = "Comprare il regalo per la maestra";
export const LATTE = "Latte intero";
export const SHOPPING = [
  { name: LATTE, quantity: "2 bottiglie" },
  { name: "Pane integrale", quantity: null },
  { name: "Uova", quantity: "Una confezione da 6" },
  { name: "Mele", quantity: null },
  { name: "Detersivo", quantity: null },
  { name: "Caffè", quantity: null },
] as const;
export const BURRO = "Burro";
export const ANTIPARASSITARIO = "Antiparassitario di Biscotto";
export const BOLLO = "Bollo auto";
export const ASSICURAZIONE = "Assicurazione casa";

export const SAVE_FAILED_CHECK = "Non riusciamo a segnarlo. Riprova.";
export const SAVE_FAILED_LAYOUT =
  "Non riusciamo a salvare. Controlla la connessione e riprova.";
/** The message closes after 5 s of the stopped clock */
export const TOAST_RUN_MS = 5200;

/** An instant a little ahead: `checked_at` cannot be before `created_at`. */
export const takenAt = () => new Date(Date.now() + 2000).toISOString();

export type Ids = {
  ci: string;
  latte: string;
  pane: string;
  bollo: string;
};

/**
 * The data of #534 §11 for Marco: three things to do (CI due on Friday, the
 * dinner fee of Laura, a private one of Marco), six things to buy and one
 * already taken, three deadlines.
 */
export async function seedHome(casa: CasaNest): Promise<Ids> {
  const marco = casa.users["Marco"]!;
  const ci = await casa.todo("Marco", {
    title: CI,
    assignee: "Marco",
    due: d(3),
  });
  await casa.todo("Marco", { title: MENSA, assignee: "Laura", due: d(3) });
  await casa.todo("Marco", { title: REGALO, assignee: "Marco", priv: true });

  const ids: string[] = [];
  for (const item of SHOPPING) {
    const { data, error } = await marco.admin
      .from("shopping_items")
      .insert({
        household_id: casa.householdId,
        name: item.name,
        quantity: item.quantity,
      })
      .select("id")
      .single();
    if (error || !data) throw new Error("Cosa da prendere di prova non creata");
    ids.push(data.id as string);
  }
  // A new row always starts «to buy» (trigger): it is taken with an update.
  const { error: takenError } = await marco.admin
    .from("shopping_items")
    .insert({ household_id: casa.householdId, name: BURRO });
  if (takenError) throw new Error("Burro di prova non creato");
  const { error: takeError } = await marco.admin
    .from("shopping_items")
    .update({ checked_at: takenAt() })
    .eq("household_id", casa.householdId)
    .eq("name", BURRO);
  if (takeError) throw new Error("Burro di prova non preso");

  const antiparassitario = await casa.deadline("Marco", {
    title: ANTIPARASSITARIO,
    due: d(7),
    forMember: "Biscotto",
  });
  const bollo = await casa.deadline("Marco", { title: BOLLO, due: d(13) });
  await casa.deadline("Marco", { title: ASSICURAZIONE, due: d(60) });
  for (const [id, recurrence] of [
    [antiparassitario, "monthly"],
    [bollo, "yearly"],
  ] as const) {
    const { error } = await marco.admin
      .from("deadlines")
      .update({ recurrence })
      .eq("id", id);
    if (error) throw new Error("Ripetizione di prova non scritta");
  }
  return { ci, latte: ids[0]!, pane: ids[1]!, bollo };
}

/** Rows of `shopping_items` of the Nest, read with the administrative key. */
export async function shoppingRows(
  casa: CasaNest,
): Promise<{ id: string; name: string; checked_at: string | null }[]> {
  const { data, error } = await casa.users["Marco"]!.admin.from(
    "shopping_items",
  )
    .select("id, name, checked_at")
    .eq("household_id", casa.householdId);
  if (error) throw new Error("Lettura della spesa fallita");
  return data ?? [];
}

export async function doneAtOf(
  casa: CasaNest,
  title = CI,
): Promise<string | null> {
  const row = (await casa.todoRows()).find((r) => r.title === title);
  return row?.done_at ?? null;
}

export async function checkedAtOf(
  casa: CasaNest,
  name = LATTE,
): Promise<string | null> {
  const row = (await shoppingRows(casa)).find((r) => r.name === name);
  return row?.checked_at ?? null;
}

// ------------------------------------------------------------------ locators

/** A box of the house by its title (the name of the region starts with it). */
export const tile = (page: Page, title: string): Locator =>
  page.getByRole("region", { name: new RegExp(`^${title}( |$)`) });

export const tickTodo = (page: Page, title = CI): Locator =>
  page.getByRole("checkbox", { name: `Segna fatto: ${title}`, exact: true });

export const tickShopping = (page: Page, name = LATTE): Locator =>
  page.getByRole("checkbox", { name: `Prendi: ${name}`, exact: true });

export const toastOf = (page: Page, lead: "Fatto:" | "Preso:"): Locator =>
  page.getByRole("status").filter({ hasText: lead });

export const undoOf = (page: Page, lead: "Fatto:" | "Preso:"): Locator =>
  toastOf(page, lead).getByRole("button", { name: "Annulla", exact: true });

export const topCount = (page: Page, name: string): Locator =>
  page
    .getByRole("list", { name: "Conti di oggi" })
    .getByRole("link", { name, exact: true });

/** The day of a deadline as the block of the date shows it: «mar» and «7». */
export const dateBlock = (day: string) => ({
  weekday: weekdayName(day).slice(0, 3),
  number: String(dayNumber(day)),
});

// ------------------------------------------------------------------- writes

/**
 * The normal writes on `todos` and `shopping_items` leave 1 s late, in the
 * page and in the ones after a reload. The delay is inside the page (a
 * request held by the test runner would die with the page); a `keepalive`
 * request, the one sent when the page goes away, is not held.
 */
export async function slowWrites(page: Page): Promise<void> {
  const install = (delay: number) => {
    const original = window.fetch.bind(window);
    window.fetch = async (input, init) => {
      const url =
        typeof input === "string"
          ? input
          : input instanceof URL
            ? input.href
            : input.url;
      const method = (init?.method ?? "GET").toUpperCase();
      if (
        method === "PATCH" &&
        /\/rest\/v1\/(todos|shopping_items)/.test(url) &&
        init?.keepalive !== true
      ) {
        await new Promise((resolve) => setTimeout(resolve, delay));
      }
      return original(input, init);
    };
  };
  await page.context().addInitScript(install, 1000);
  // Loaded again so that the page starts with the slow `fetch`.
  await reopen(page);
}

/**
 * Polls `read` until it gives `wanted`, then checks that it stays so for a
 * while (no late write brings it back). No fixed wait: the stay is made of
 * further readings.
 */
export async function expectStays<T>(
  read: () => Promise<T>,
  wanted: (value: T) => boolean,
  readings = 4,
): Promise<void> {
  await expect
    .poll(async () => wanted(await read()), { timeout: 20_000 })
    .toBe(true);
  let seen = 0;
  await expect
    .poll(
      async () => {
        const value = await read();
        if (!wanted(value)) {
          seen = 0;
          return "changed";
        }
        seen += 1;
        return seen >= readings ? "stays" : "waiting";
      },
      { intervals: [500], timeout: 15_000 },
    )
    .toBe("stays");
}

export const expectUndone = (casa: CasaNest, title = CI) =>
  expectStays(
    () => doneAtOf(casa, title),
    (value) => value === null,
  );

export const expectDone = (casa: CasaNest, title = CI) =>
  expectStays(
    () => doneAtOf(casa, title),
    (value) => value !== null,
  );

export const expectLatteUntaken = (casa: CasaNest) =>
  expectStays(
    () => checkedAtOf(casa),
    (value) => value === null,
  );

export const expectLatteTaken = (casa: CasaNest) =>
  expectStays(
    () => checkedAtOf(casa),
    (value) => value !== null,
  );

/**
 * The touch area of a control: its own box or the one of its `::before`, the
 * way the design system widens the small controls to 44 px.
 */
export async function touchArea(
  target: Locator,
): Promise<{ width: number; height: number }> {
  return target.evaluate((node) => {
    const own = node.getBoundingClientRect();
    const before = getComputedStyle(node, "::before");
    const width = Number.parseFloat(before.width);
    const height = Number.parseFloat(before.height);
    return {
      width: Math.max(own.width, Number.isNaN(width) ? 0 : width),
      height: Math.max(own.height, Number.isNaN(height) ? 0 : height),
    };
  });
}
