import { expect, type Browser, type Page } from "@playwright/test";
import { dateField, pickDay, typeTime } from "./campi-data-ora";
import { addDays, romeDay } from "./casa";
import { cell, monthReady, rows as monthRows } from "./mese";
import { mondayOf } from "./oggi";
import { eventBlocks, openDay, type Linker } from "./calendari-collegati";
import { waitHydrated } from "./profilo";
import { statusMessages } from "./status";

// Helpers of the end-to-end journeys of #306 (events: add -> calendar -> detail
// -> search -> notifications -> Today; linked calendars with the fake provider).
// One journey crosses many pages, so the steps live here and the specs read as
// a story. The clock is the real one: every date is computed from today in
// Europe/Rome, nothing is written by hand.

export { addDays, eventBlocks, openDay, romeDay };

export const LENS_KEY = "familynest.lens";
const GREETING = /^(Buongiorno|Buon pomeriggio|Buona sera|Buona notte|Eccoti)/;

export const isMobile = (page: Page) =>
  (page.viewportSize()?.width ?? 0) < 1024;

const escapeRe = (text: string) => text.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

/** The lens «Nest» for the whole session of the page, so every page lists all. */
export async function setNestLens(page: Page) {
  await page.addInitScript((key) => {
    window.sessionStorage.setItem(key, "nest");
  }, LENS_KEY);
}

/**
 * Today's page is out of the «lista di partenza» (a new Nest starts with it).
 * A completed list stays for 24 hours (A21 #554): closed a month ago.
 */
export async function closeStarterList(u: Linker) {
  const { error } = await u.user.admin
    .from("households")
    .update({
      starter_list_completed_at: new Date(
        Date.now() - 30 * 24 * 60 * 60 * 1000,
      ).toISOString(),
    })
    .eq("id", u.householdId);
  if (error) throw new Error("Lista di partenza di prova non chiusa");
}

// ------------------------------------------------------------------- Today

export const busy = (page: Page) => page.locator('[aria-busy="true"]');

/**
 * Fixes the hour of the browser on the afternoon of today in Rome (the day is
 * the real one, so the dates computed from today still hold). After 22:00
 * «La giornata» gives way to «Domani», which has no «+»: with the real hour
 * these journeys would depend on the time the CI runs.
 */
export async function fixAfternoon(page: Page) {
  await page.clock.setFixedTime(new Date(`${romeDay()}T12:00:00Z`));
}

/** Opens Today and waits for the greeting and the end of the loading. */
export async function openToday(page: Page) {
  await fixAfternoon(page);
  await page.goto("/oggi");
  await expect(
    page.getByRole("heading", { level: 1, name: GREETING }),
  ).toBeVisible({ timeout: 20_000 });
  await expect(busy(page)).toHaveCount(0);
}

export const section = (page: Page, name: string) =>
  page.getByRole("region", { name, exact: true });

/** A title anywhere in the main part of Today (rows or the «Già fatti» label). */
export const inToday = (page: Page, title: string) =>
  page.getByRole("main").getByText(title);

/** The same title, on screen only (rows of the layout in use). */
export const visibleIn = (page: Page, title: string) =>
  inToday(page, title).filter({ visible: true });

// --------------------------------------------------------------------- Add

const addDialog = (page: Page) =>
  page.getByRole("dialog", { name: "Nuovo impegno" });
const savedToast = (page: Page) =>
  statusMessages(page).filter({ hasText: "Aggiunto" });

/** Opens «Nuovo impegno» from the navigation of Today (clicks until hydrated). */
async function openAddSheet(page: Page) {
  await openToday(page);
  await expect(async () => {
    await page
      .getByRole("link", { name: "Nuovo impegno", exact: true })
      .first()
      .click();
    await expect(addDialog(page)).toBeVisible({ timeout: 2000 });
  }).toPass();
}

/** «Aggiungi» with a phrase: «Scrivilo con una frase», «Avanti», «Aggiungi così». */
export async function addByPhrase(page: Page, phrase: string) {
  await openAddSheet(page);
  const dialog = addDialog(page);
  await dialog.getByRole("button", { name: "Scrivilo con una frase" }).click();
  await dialog
    .getByRole("textbox", { name: "Scrivi o detta una frase" })
    .fill(phrase);
  await dialog.getByRole("button", { name: "Avanti" }).click();
  // The title of the sheet is «Controlla e aggiungi» at this step
  await page
    .getByRole("dialog", { name: "Controlla e aggiungi" })
    .getByRole("button", { name: "Aggiungi così" })
    .click();
  await expect(savedToast(page)).toBeVisible();
  await expect(addDialog(page)).toHaveCount(0);
}

/** «Aggiungi» through the fields, with a place and a weekly repetition. */
export async function addByForm(
  page: Page,
  title: string,
  options: { day: string; from: string; where: string; weekly: boolean },
) {
  await openAddSheet(page);
  const dialog = addDialog(page);
  await dialog.getByRole("textbox", { name: "Titolo" }).fill(title);
  await pickDay(dateField(dialog, "Giorno"), options.day);
  await typeTime(dialog.getByLabel("Dalle", { exact: true }), options.from);

  await dialog.getByRole("button", { name: /^Dove/ }).click();
  const place = page.getByRole("dialog", { name: "Dove", exact: true });
  await place.getByRole("textbox", { name: "Luogo" }).fill(options.where);
  await place.getByRole("button", { name: "Fatto" }).click();
  await expect(place).toHaveCount(0);

  if (options.weekly) {
    await dialog.getByRole("button", { name: /^Si ripete/ }).click();
    const repeat = page.getByRole("dialog", { name: "Si ripete", exact: true });
    await repeat.getByRole("radio", { name: "Ogni settimana" }).click();
    await repeat.getByRole("button", { name: "Fatto" }).click();
    await expect(repeat).toHaveCount(0);
  }

  await dialog.getByRole("button", { name: "Salva", exact: true }).click();
  await expect(savedToast(page)).toBeVisible();
  await expect(addDialog(page)).toHaveCount(0);
}

// ---------------------------------------------------------------- Calendar

/** Opens the week of a day (the page reads `?settimana=` = the Monday). */
export async function openWeek(page: Page, day: string) {
  await page.goto(`/calendario?settimana=${mondayOf(day)}`);
  await expect(page.getByRole("heading", { level: 1 })).toBeVisible({
    timeout: 20_000,
  });
  await expect(busy(page)).toHaveCount(0);
}

/** The links of the week with that title (rows on mobile, blocks on desktop). */
export const weekLinks = (page: Page, title: string) =>
  page
    .getByRole("main")
    .getByRole("link", { name: new RegExp(escapeRe(title)) })
    .filter({ visible: true });

/** Opens the month of a day and selects the day, once the page is hydrated. */
export async function openMonthDay(page: Page, day: string) {
  await page.goto(`/calendario/mese?mese=${day.slice(0, 7)}`);
  await monthReady(page);
  await waitHydrated(page.locator(".griglia-mese"));
  await expect(async () => {
    await cell(page, day).click();
    await expect(cell(page, day)).toHaveAttribute("aria-pressed", "true", {
      timeout: 2000,
    });
  }).toPass();
}

/** The rows of the selected day of the month with that title. */
export const monthRowsOf = (page: Page, title: string) =>
  monthRows(page).filter({ hasText: title });

/**
 * Opens the detail of an event from the day view: on phone and desktop alike
 * the block is a link to the detail (#538, no side panel any more).
 */
export async function openDetailFromDay(page: Page, title: string) {
  await eventBlocks(page, title).click();
}

// ------------------------------------------------------------------ Search

/** Opens the search (palette on desktop, page on mobile) and writes the text. */
export async function searchFor(page: Page, text: string) {
  await page.goto("/ricerca");
  const isMobile = (page.viewportSize()?.width ?? 0) < 1024;
  const field = isMobile
    ? page.getByRole("searchbox", { name: "Cerca nel Nest" })
    : page
        .getByRole("dialog", { name: "Cerca nel Nest" })
        .getByRole("combobox", { name: "Cerca nel Nest" });
  await expect(field).toBeFocused({ timeout: 20_000 });
  await field.fill(text);
  await expect(field).toHaveValue(text);
}

/** The rows of the search with that title. */
export const searchRows = (page: Page, title: string) =>
  page.getByTestId("ricerca-riga").filter({ hasText: title });

export const searchEmpty = (page: Page) => page.getByTestId("ricerca-vuoto");

// ------------------------------------------------------------- other people

/** Runs `body` in a browser of its own, signed in as another adult of the Nest. */
export async function asOther(
  browser: Browser,
  page: Page,
  who: Linker,
  body: (other: Page) => Promise<void>,
) {
  const context = await browser.newContext({
    baseURL: who.baseURL,
    viewport: page.viewportSize() ?? undefined,
    locale: "it-IT",
    timezoneId: "Europe/Rome",
  });
  try {
    const other = await context.newPage();
    await setNestLens(other);
    await who.signIn(other);
    await body(other);
  } finally {
    await context.close();
  }
}

/** The Nest events with that title, as the database holds them. */
export async function titlesInNest(u: Linker, title: string) {
  return (await u.events(title)).length;
}
