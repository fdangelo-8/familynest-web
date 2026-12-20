import { expect, type Page, type Route } from "@playwright/test";
import { CORS, setClock, type CasaNest } from "./casa";
import { dateField } from "./campi-data-ora";
import { NOW, eventDialogOf, openEvent } from "./aggiungi";

// Helpers of the tests of A2 · Aggiungi (#535): the locators of the sheet
// «Nuovo impegno», the recording of what the page sends when it saves
// (`create_event`, `find_event_conflicts`) and the seeding of events that
// need more than the plain helper of `aggiungi.ts` (a place, who takes the
// child). Nothing here writes credentials: every user is a throwaway one.

type Dialog = Parameters<typeof eventDialogOf>[0];

export const title = (page: Dialog) =>
  eventDialogOf(page).getByRole("textbox", { name: "Titolo" });
export const save = (page: Dialog) =>
  eventDialogOf(page).getByRole("button", { name: "Salva", exact: true });
export const from = (page: Dialog) =>
  eventDialogOf(page).getByLabel("Dalle", { exact: true });
export const to = (page: Dialog) =>
  eventDialogOf(page).getByLabel("Alle", { exact: true });
export const day = (page: Dialog) => dateField(eventDialogOf(page), "Giorno");
export const checkOf = (page: Dialog) =>
  page.getByRole("dialog", { name: "Controlla e aggiungi" });

/** A person of «Per chi» (the dots are buttons named with the whole name). */
export const person = (page: Dialog, name: string) =>
  eventDialogOf(page).getByRole("button", { name, exact: true });

/** The row of the sheet (a button) whose name starts with `label`. */
export const row = (page: Dialog, label: string) =>
  eventDialogOf(page).getByRole("button", {
    name: new RegExp(`^${label}`),
  });

/** A sheet that opens over «Nuovo impegno», by its title. */
export const inner = (page: Page, name: string) =>
  page.getByRole("dialog", { name, exact: true });

/** A time field is read on leaving it. */
export async function typeTime(field: ReturnType<typeof from>, value: string) {
  await field.fill(value);
  await field.press("Tab");
}

/** Opens `/aggiungi` by its address (the `?giorno=` of the calendar). */
export async function openByAddress(
  page: Page,
  baseURL: string | undefined,
  nest: CasaNest,
  who: string,
  query: string,
) {
  await setClock(page, NOW);
  await page.addInitScript(() => {
    window.sessionStorage.setItem("familynest.lens", "io");
  });
  await nest.signIn(page, baseURL, who);
  await page.goto(`/aggiungi${query}`);
  await expect(eventDialogOf(page)).toBeVisible({ timeout: 20_000 });
}

/** Opens the phrase step and writes the phrase. */
export async function openPhrase(page: Dialog, text: string) {
  const dialog = eventDialogOf(page);
  await dialog.getByRole("button", { name: "Scrivilo con una frase" }).click();
  await dialog
    .getByRole("textbox", { name: "Scrivi o detta una frase" })
    .fill(text);
}

/** Phrase → «Avanti» → «Controlla e aggiungi» (the step is drawn). */
export async function checkPhrase(page: Page, text: string) {
  await openPhrase(page, text);
  await eventDialogOf(page).getByRole("button", { name: "Avanti" }).click();
  await expect(checkOf(page).getByTestId("aggiungi-controlla")).toBeVisible();
}

/** Opens a row sheet over the sheet and returns it. */
export async function openInner(page: Page, rowLabel: string, name: string) {
  await row(page, rowLabel).click();
  const sheet = inner(page, name);
  await expect(sheet).toBeVisible();
  return sheet;
}

// ------------------------------------------------------------------ the calls

/** The arguments of one call of `create_event` as the browser sent them. */
export type CreateCall = Record<string, unknown>;

export type SaveRecorder = {
  /** Every `create_event` the page sent, in order */
  creates: CreateCall[];
  /** How many times `find_event_conflicts` was asked */
  conflictChecks: () => number;
};

const CREATE = /\/rest\/v1\/rpc\/create_event(\?.*)?$/;
const CONFLICTS = /\/rest\/v1\/rpc\/find_event_conflicts(\?.*)?$/;

/**
 * Records, from now on, what the page asks to save. The calls go on to the
 * database unless `gate` holds `create_event` (until it is released) or
 * `failCreate` / `failConflicts` answer a 500 in its place. Call it before the
 * page loads and `page.unrouteAll()` in a `finally` if the test holds a gate.
 */
export async function recordSave(
  page: Page,
  options: {
    gate?: Promise<void>;
    failCreate?: boolean;
    failConflicts?: boolean;
  } = {},
): Promise<SaveRecorder> {
  const creates: CreateCall[] = [];
  let conflicts = 0;
  const fail = (route: Route) =>
    route.fulfill({
      status: 500,
      contentType: "application/json",
      headers: CORS,
      body: JSON.stringify({ code: "XX000", message: "boom" }),
    });
  await page.route(CREATE, async (route) => {
    const request = route.request();
    if (request.method() !== "POST") {
      await route.continue();
      return;
    }
    creates.push(JSON.parse(request.postData() ?? "{}") as CreateCall);
    if (options.gate) await options.gate;
    if (options.failCreate) {
      await fail(route);
      return;
    }
    await route.continue();
  });
  await page.route(CONFLICTS, async (route) => {
    if (route.request().method() !== "POST") {
      await route.continue();
      return;
    }
    conflicts += 1;
    if (options.failConflicts) {
      await fail(route);
      return;
    }
    await route.continue();
  });
  return { creates, conflictChecks: () => conflicts };
}

// -------------------------------------------------------------------- seeding

export type RichEvent = {
  title: string;
  starts: string;
  ends: string;
  visibility: "household" | "busy";
  /** Names of the participants */
  who: string[];
  location?: string;
  /** Name of who takes the child there */
  escort?: string;
};

/** Creates an event with the session of `author` (RLS applies). */
export async function seedRich(
  nest: CasaNest,
  author: string,
  spec: RichEvent,
): Promise<void> {
  const user = nest.users[author];
  if (!user) throw new Error(`${author} non ha un account di prova`);
  const idOf = (name: string) => {
    const id = nest.members[name];
    if (!id) throw new Error(`Membro di prova sconosciuto: ${name}`);
    return id;
  };
  const { error } = await user.client.rpc("create_event", {
    p_title: spec.title,
    p_starts_at: spec.starts,
    p_ends_at: spec.ends,
    p_visibility: spec.visibility,
    p_member_ids: spec.who.map(idOf),
    ...(spec.location ? { p_location: spec.location } : {}),
    ...(spec.escort ? { p_escort_member_id: idOf(spec.escort) } : {}),
  });
  if (error) throw new Error("Impegno di prova non creato");
}

export { openEvent };
