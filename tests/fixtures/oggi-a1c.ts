import type { Locator, Page } from "@playwright/test";
import { APP_VERSION } from "../../src/lib/app-version";
import { splashDayKey } from "../../src/lib/datetime";
import type { CasaNest } from "./casa";
import { at, expect, open, T } from "./oggi";
import { installApp, splash } from "./splash";

// Helpers of the tests of Oggi A1c (#1007): the installed app, the scene and
// the state of the network. The day is the Tuesday of the other tests of Oggi.

export const PHONE = { width: 390, height: 844 };

/** The page is the installed app and the long splash was already seen today. */
export async function asInstalledApp(page: Page, now: Date) {
  await installApp(page, {
    lastLongDay: splashDayKey(now),
    lastVersion: APP_VERSION,
  });
}

/**
 * Opens Oggi in the installed app and stops the clock at `now`, after the
 * splash has gone.
 */
export async function openApp(
  page: Page,
  baseURL: string | undefined,
  nest: CasaNest,
  who = "Marco",
  now: Date = at(T, "15:52"),
) {
  await asInstalledApp(page, now);
  await open(page, baseURL, nest, who, { lens: "io", now, pause: false });
  await expect(splash(page)).toHaveCount(0);
  await page.clock.pauseAt(now);
}

export const scene = (page: Page) =>
  page.getByTestId("scena").locator("visible=true");

/** The container of the scene on screen: it carries the moment. */
export const momentLayer = (page: Page) =>
  scene(page).locator(".scena__strato").locator("visible=true");

export async function box(locator: Locator) {
  const found = await locator.boundingBox();
  if (!found) throw new Error("elemento senza riquadro");
  return found;
}

export async function scrollTo(page: Page, y: number) {
  await page.evaluate((top) => window.scrollTo(0, top), y);
  await expect.poll(() => page.evaluate(() => window.scrollY)).toBe(y);
}

/** A read of the events that waits for `release()`, then passes or fails. */
export async function gateReads(page: Page, pattern: string) {
  let release: (status?: 500) => void = () => {};
  const gate = new Promise<500 | undefined>((resolve) => {
    release = resolve;
  });
  let seen: () => void = () => {};
  const requested = new Promise<void>((resolve) => {
    seen = resolve;
  });
  await page.route(pattern, async (route) => {
    if (route.request().method() === "OPTIONS") return route.continue();
    seen();
    const status = await gate;
    if (!status) return route.continue().catch(() => {});
    await route.fulfill({
      status,
      contentType: "application/json",
      headers: { "access-control-allow-origin": "*" },
      body: JSON.stringify({ code: "XX000", message: "fake failure" }),
    });
  });
  return { requested, release: (status?: 500) => release(status) };
}

export const comeBack = (page: Page) =>
  page.evaluate(() => document.dispatchEvent(new Event("visibilitychange")));
