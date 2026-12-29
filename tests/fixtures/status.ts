import type { Page } from "@playwright/test";

/**
 * The status messages of the page, each toast taken from its own box.
 *
 * Since #1202 the toast sits inside a live region (`.zona-toast`) that is
 * always in the page and has no size: `getByRole("status")` alone would give
 * that region, which Playwright does not see as visible, also when empty.
 * A toast is matched only inside that region, so that it is still checked to
 * be announced. Every other `role="status"` is matched as before.
 */
export const statusMessages = (page: Page) =>
  page
    .locator('.zona-toast[role="status"][aria-live="polite"]')
    .getByTestId("toast")
    .or(page.getByRole("status").and(page.locator(":not(.zona-toast)")));
