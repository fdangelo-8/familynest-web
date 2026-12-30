import { expect, type BrowserContext, type Page } from "@playwright/test";
import { APP_VERSION } from "../../src/lib/app-version";
import { splashDayKey } from "../../src/lib/datetime";
import { readDeposit } from "../fixtures/device-data";
import { cutNetwork, underWorker } from "../fixtures/device-data-app";
import { installOggiFake } from "../fixtures/oggi-visuale";
import { installApp, splash } from "../fixtures/splash";

// Helpers of the tests of Oggi drawn from the copy of the phone (#1008),
// visual and accessibility. Oggi is read once at 8:10 (the fake of
// fixtures/oggi-visuale.ts, Tuesday 20 October 2026) and writes the copy; at
// 15:52 the app is opened again without the reading: without network (the page
// «Senza rete»), with a slow network or with a reading that fails.

const EVENTS = "**/rest/v1/rpc/list_calendar_events*";
const CORS = {
  "access-control-allow-origin": "*",
  "access-control-allow-headers": "*",
};

export const at = (time: string) => new Date(`2026-10-20T${time}:00+02:00`);

export type Options = { dark?: boolean; size?: [number, number] };

export const isPhone = (page: Page) => (page.viewportSize()?.width ?? 0) < 900;

/** The page has drawn what it had to: fonts loaded, pointer out of the way. */
export async function settle(page: Page) {
  await expect(page.locator('[aria-busy="true"]')).toHaveCount(0, {
    timeout: 20_000,
  });
  await page.evaluate(() => document.fonts.ready);
  await page.mouse.move(0, 0);
}

/** Oggi read at 8:10 in the installed app, with the copy written. */
export async function readAndKeep(page: Page, options: Options = {}) {
  if (options.size) {
    const [width, height] = options.size;
    await page.setViewportSize({ width, height });
  }
  await page.emulateMedia({
    colorScheme: options.dark ? "dark" : "light",
    reducedMotion: "reduce",
  });
  await installApp(page, {
    lastLongDay: splashDayKey(at("08:10")),
    lastVersion: APP_VERSION,
  });
  await page.clock.setFixedTime(at("08:10"));
  await installOggiFake(page);
  // The linked calendars of the real user would change the page.
  await page.route("**/rest/v1/calendar_accounts*", (route) =>
    route.fulfill({
      status: 200,
      contentType: "application/json",
      headers: CORS,
      body: "[]",
    }),
  );
  // The shared fake leaves out `quantity`: the database sends null, and the
  // copy takes only the shape the database gives.
  await page.route("**/rest/v1/shopping_items*", (route) =>
    route.fulfill({
      status: 200,
      contentType: "application/json",
      headers: CORS,
      body: JSON.stringify(
        ["Latte", "Pane", "Mele", "Uova"].map((name, index) => ({
          id: `00000000-0000-4000-8000-${String(300 + index).padStart(12, "0")}`,
          name,
          quantity: null,
          shopping_item_assignees: [],
        })),
      ),
    }),
  );
  await page.goto("/oggi");
  await expect(splash(page)).toHaveCount(0, { timeout: 20_000 });
  await settle(page);
  await expect
    .poll(async () => (await readDeposit(page)).snapshot.length)
    .toBe(1);
}

/** The app opened without network at 15:52: the page «Senza rete». */
export async function openFromCopy(
  page: Page,
  context: BrowserContext,
  options: Options & { path?: string } = {},
) {
  await readAndKeep(page, options);
  await underWorker(page);
  await settle(page);
  await expect
    .poll(async () => (await readDeposit(page)).snapshot.length)
    .toBe(1);
  await page.clock.setFixedTime(at("15:52"));
  await cutNetwork(context);
  await page.goto(options.path ?? "/oggi");
  await expect(splash(page)).toHaveCount(0, { timeout: 20_000 });
  if ((options.path ?? "/oggi") === "/oggi") {
    await expect(page.getByRole("heading", { level: 1 })).toContainText("Buon");
    await expect(page.getByText("Senza rete.").first()).toBeVisible();
  } else {
    await expect(page.getByRole("button", { name: "Riprova" })).toBeVisible();
  }
  await settle(page);
}

/** Oggi at 15:52 with the events that never arrive: the copy and «Aggiorno…». */
export async function openSlow(page: Page, options: Options = {}) {
  await readAndKeep(page, options);
  await page.route(EVENTS, () => {});
  await page.clock.setFixedTime(at("15:52"));
  await page.reload();
  await expect(splash(page)).toHaveCount(0, { timeout: 20_000 });
  await expect(page.getByRole("heading", { level: 1 })).toContainText("Buon");
  await page.clock.runFor(3000);
  await expect(page.getByTestId("rete-lenta")).toBeVisible();
  await settle(page);
}

/** Oggi at 15:52 with the events that fail: the copy and the error notice. */
export async function openFailed(page: Page, options: Options = {}) {
  await readAndKeep(page, options);
  await page.route(EVENTS, (route) =>
    route.fulfill({
      status: route.request().method() === "OPTIONS" ? 204 : 500,
      headers: CORS,
      body: "{}",
    }),
  );
  await page.clock.setFixedTime(at("15:52"));
  await page.reload();
  await expect(splash(page)).toHaveCount(0, { timeout: 20_000 });
  await expect(page.getByText(/Non riusciamo ad aggiornare/)).toBeVisible({
    timeout: 30_000,
  });
  await settle(page);
}
