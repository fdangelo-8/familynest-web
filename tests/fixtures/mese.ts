import { expect, type Locator, type Page } from "@playwright/test";
import { dayNumber, monthName, weekdayName, type Day } from "./casa";

// Helpers for the tests of Calendario · Mese (A6, #539). The grid is a group
// of buttons (`.griglia-mese`), one for each day: the name of a button starts
// with the visible number and the long day (`10, giovedì 10 giugno, ...`),
// the chosen day is the one with `aria-pressed="true"`, today has
// `aria-current="date"`. Dots are `.griglia-mese__punto` with the colour class
// of the person (`membro-<code>`); the signs are `.griglia-mese__stellina`
// and `.griglia-mese__stessa-ora` inside `.griglia-mese__numero`; the chosen
// day is the section `data-testid="giorno-scelto"` with its `h2`.

export const PATH = "/calendario/mese";
export const monthPath = (month: string) => `${PATH}?mese=${month}`;

export const grid = (page: Page) => page.locator(".griglia-mese");
export const cells = (page: Page) => grid(page).getByRole("button");
export const selected = (page: Page) =>
  grid(page).locator('button[aria-pressed="true"]');
export const current = (page: Page) =>
  grid(page).locator('button[aria-current="date"]');

const escapeRe = (text: string) => text.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

/** «20, martedì 20 ottobre»: how the name of a cell starts. */
export function cellStart(day: Day): string {
  const n = dayNumber(day);
  return `${n}, ${weekdayName(day)} ${n} ${monthName(day)}`;
}

/** The cell of a day, found by the start of its accessible name. */
export function cell(page: Page, day: Day): Locator {
  return grid(page).getByRole("button", {
    name: new RegExp(`^${escapeRe(cellStart(day))}(,|$)`),
  });
}

/** The section of the chosen day. */
export const daySection = (page: Page) => page.getByTestId("giorno-scelto");
export const dayHeading = (page: Page) =>
  daySection(page).getByRole("heading", { level: 2 });
/** The rows of the chosen day (events, «Occupato», «Liberi insieme»). */
export const rows = (page: Page) => daySection(page).locator(".riga-impegno");

/**
 * Waits until the grid and its data are on screen (no loading container) so
 * that an absence can be checked (LEZIONI #155).
 */
export async function monthReady(page: Page) {
  await expect(grid(page)).toBeVisible();
  await expect(page.locator('[aria-busy="true"]')).toHaveCount(0);
}
