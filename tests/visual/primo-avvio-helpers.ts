import { expect, type Page } from "@playwright/test";

// Shared by tests/visual/onboarding-*.spec.ts (first start, A21 #554).

/** One screenshot: fonts loaded, pointer away (no hover state). */
export async function snap(page: Page, name: string, fullPage = false) {
  await page.evaluate(() => document.fonts.ready);
  await page.mouse.move(0, 0);
  await expect(page).toHaveScreenshot(`${name}.png`, { fullPage });
}

/** The same state in the dark theme, then back to the light one. */
export async function snapBoth(page: Page, name: string, fullPage = false) {
  await snap(page, name, fullPage);
  await page.emulateMedia({ colorScheme: "dark", reducedMotion: "reduce" });
  await snap(page, `${name}-scuro`, fullPage);
  await page.emulateMedia({ colorScheme: "light", reducedMotion: "reduce" });
}

export async function heading(page: Page, title: string) {
  await expect(page.getByRole("heading", { level: 1 })).toHaveText(title);
}
