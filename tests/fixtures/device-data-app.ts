import type { BrowserContext, Page } from "@playwright/test";
import { expect, setClock, type CasaNest } from "./casa";
import { eventDialogOf, NOW } from "./aggiungi";
import { save, title } from "./aggiungi-impegno";
import { installApp, TITLE } from "./device-data";

// Helpers of the tests of #691 and #1192 that drive the app: «Nuovo impegno»
// on a day of the calendar, saved without network, and the service worker.

export const DAY = "2026-10-22";

/** Marco, installed app, on the Giorno of Thursday 22 October. */
export async function openDay(
  page: Page,
  baseURL: string | undefined,
  casa: CasaNest,
  options: { installed?: boolean } = {},
) {
  await setClock(page, NOW);
  if (options.installed !== false) await installApp(page);
  await casa.signIn(page, baseURL, "Marco");
  await page.goto(`/calendario/giorno?giorno=${DAY}`);
  await expect(page.locator('main [aria-busy="true"]')).toHaveCount(0, {
    timeout: 20_000,
  });
}

/** «Nuovo impegno» of the day, ready to be written. */
export async function openSheet(page: Page) {
  // The «+» of the day differs by width: the app router, as its link does.
  await expect(async () => {
    await page.evaluate(
      (href) =>
        (
          window as unknown as {
            next: { router: { push: (to: string) => void } };
          }
        ).next.router.push(href),
      `/aggiungi?giorno=${DAY}`,
    );
    await expect(eventDialogOf(page)).toBeVisible({ timeout: 3_000 });
  }).toPass();
  await expect(
    eventDialogOf(page).getByRole("button", { name: "Marco", exact: true }),
  ).toHaveAttribute("aria-pressed", "true");
}

/** Opens «Nuovo impegno», writes the title, then loses the network and saves. */
export async function saveOffline(
  page: Page,
  beforeSave: () => void = () => {},
) {
  await openSheet(page);
  await title(page).fill(TITLE);
  await page.context().setOffline(true);
  beforeSave();
  await save(page).click();
}

export const eventTitles = async (casa: CasaNest) => {
  const { data, error } = await casa.users
    .Marco!.admin.from("events")
    .select("title")
    .eq("household_id", casa.householdId);
  if (error) throw new Error("Lettura degli impegni di prova fallita");
  return (data ?? []).map((row) => row.title as string);
};

/** Waits for the worker to be active, then loads again so that it controls. */
export async function underWorker(page: Page) {
  await page.evaluate(() => navigator.serviceWorker.ready.then(() => null));
  await page.reload();
  await expect
    .poll(() =>
      page.evaluate(() => navigator.serviceWorker.controller !== null),
    )
    .toBe(true);
}

/**
 * The worker has its own network emulation, applied a moment after the one of
 * the page: this waits for what the worker sees.
 */
export async function workerNetwork(context: BrowserContext, online: boolean) {
  await expect
    .poll(() =>
      context.serviceWorkers()[0]!.evaluate(() =>
        fetch("/manifest.webmanifest", { cache: "no-store" }).then(
          () => true,
          () => false,
        ),
      ),
    )
    .toBe(online);
}

export async function cutNetwork(context: BrowserContext) {
  await context.setOffline(true);
  await workerNetwork(context, false);
}
