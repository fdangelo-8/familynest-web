import { expect, type Page } from "@playwright/test";

// Helpers for the visual and accessibility specs of «Novità» (B5 #564, page
// /impostazioni/novita). The releases are global in the database, so these
// specs never create them: the read `get_news` is answered from the browser
// with fixed rows (like the mocks of the other pages), and the throwaway user
// of `userWithNest` is the only real data.

export type NewsRow = {
  id: string;
  published_at: string;
  kind: "major" | "small";
  title: string;
  body: string;
  headline: string;
  try_path: string;
  credit: "none" | "anonymous" | "name";
  credit_name: string | null;
  highlights: unknown[];
  is_new: boolean;
};

/** The two releases of the board (cc1-39, computer 01). */
export const FULL_NEWS: NewsRow[] = [
  {
    id: "00000000-0000-4000-8000-000000000001",
    published_at: "2026-11-12T09:00:00.000Z",
    kind: "major",
    title: "Gli animali di casa",
    body: "Scadenze, cibo e passeggiate a turno, per cani e gatti. Con il loro colore, come le persone.",
    headline: "Gli animali di casa",
    // «Animali» is not a page yet: «Prova adesso» needs a route that exists.
    try_path: "/casa/da-fare",
    credit: "anonymous",
    credit_name: null,
    highlights: [],
    is_new: true,
  },
  {
    id: "00000000-0000-4000-8000-000000000002",
    published_at: "2026-10-08T09:00:00.000Z",
    kind: "small",
    title: "Scadenze: l'avviso arriva due volte",
    body: "Una settimana prima e il giorno prima, con «Sistemata» e «Domani» già nella notifica.",
    headline: "Scadenze, due avvisi",
    try_path: "/casa/scadenze",
    credit: "name",
    credit_name: "Giulia",
    highlights: [],
    is_new: false,
  },
];

export type NewsMode = "full" | "empty" | "network" | "server";

/** Answers `get_news` the way `mode` says; call before the first `goto`. */
export async function mockNews(
  page: Page,
  mode: NewsMode,
  gate?: Promise<void>,
) {
  await page.route("**/rest/v1/rpc/get_news", async (route) => {
    if (gate) await gate;
    if (mode === "network") return route.abort("connectionfailed");
    if (mode === "server") {
      return route.fulfill({
        status: 500,
        contentType: "application/json",
        body: JSON.stringify({ message: "boom" }),
      });
    }
    return route.fulfill({
      status: 200,
      contentType: "application/json",
      body: JSON.stringify(mode === "empty" ? [] : FULL_NEWS),
    });
  });
}

/** Opens the page and waits for the title and for React. */
export async function openNews(page: Page) {
  await page.goto("/impostazioni/novita");
  await expect(
    page.getByRole("heading", { level: 1, name: "Novità", exact: true }),
  ).toBeAttached();
  await page.evaluate(() => document.fonts.ready);
}
