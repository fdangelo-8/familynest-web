import { expect, type Page } from "@playwright/test";

/**
 * Waits for React to reveal every streamed part of a page opened with
 * `page.goto` (#981, #1085). Until then the content of a part can be twice in
 * the DOM: drawn by React and still waiting in the server's hidden container
 * (`div#S:n[hidden]`, removed by the reveal, a moment after `load`). Role
 * locators skip the hidden copy; text and CSS ones do not, and fail in strict
 * mode. Call it after the navigation has loaded: from then on no new container
 * can arrive.
 */
export async function waitForStreamReveal(page: Page): Promise<void> {
  await expect(page.locator('div[hidden][id^="S:"]')).toHaveCount(0);
}
