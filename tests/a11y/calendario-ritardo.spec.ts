import AxeBuilder from "@axe-core/playwright";
import { expect, type Locator, type Page } from "@playwright/test";
import { waitForAnimationsToEnd } from "../fixtures/animations";
import {
  throwawayConfigured,
  throwawaySkipReason,
} from "../fixtures/throwaway-user";
import {
  DAY_PATH,
  LATE_GOOGLE,
  LIST,
  openAt,
  STUCK_OUTLOOK,
  test,
  WEEK_PATH,
} from "../visual/calendario-ritardo-helpers";

// Rows «in ritardo» of the linked calendars (#1113, CA-4, CA-21, CA-22): axe on
// Settimana and Giorno, light and dark, at 390 and 1280 px (projects), the
// keyboard, the touch area and the text at 200%.

test.use({ locale: "it-IT", timezoneId: "Europe/Rome" });

test.beforeEach(() => {
  test.skip(!throwawayConfigured(), throwawaySkipReason);
  test.setTimeout(150_000);
});

const list = (page: Page) => page.getByRole("list", { name: LIST });

async function violations(page: Page) {
  await waitForAnimationsToEnd(page);
  const results = await new AxeBuilder({ page }).analyze();
  return results.violations
    .filter((v) => v.impact === "serious" || v.impact === "critical")
    .map((v) => ({ id: v.id, nodes: v.nodes.map((n) => n.target.join(" ")) }));
}

/** Presses Tab from the top of the page until `target` has the focus. */
async function tabTo(page: Page, target: Locator, limit = 80) {
  const seen: string[] = [];
  for (let i = 0; i < limit; i++) {
    await page.keyboard.press("Tab");
    seen.push(
      await page.evaluate(() => {
        const el = document.activeElement as HTMLElement | null;
        return (
          el?.getAttribute("aria-label") ??
          el?.textContent?.trim() ??
          ""
        ).replace(/\s+/g, " ");
      }),
    );
    if (await target.evaluate((el) => el === document.activeElement)) {
      return seen;
    }
  }
  throw new Error(`Riga non raggiunta con Tab: ${seen.join(" | ")}`);
}

for (const scheme of ["light", "dark"] as const) {
  for (const [name, path] of [
    ["settimana", WEEK_PATH],
    ["giorno", DAY_PATH],
  ] as const) {
    test(`CA-21: axe, ${name}, due righe (${scheme})`, async ({
      page,
      baseURL,
      delays,
    }) => {
      await delays.state("two");
      await openAt(page, baseURL, delays.nest, {
        who: "Marco",
        path,
        scheme,
        // From 900 px «Io» (the default) shows only one's own rows
        lens: "nest",
        // axe waits on timers of the page: the clock keeps running
        pause: false,
      });
      await expect(list(page).getByRole("listitem")).toHaveText([
        STUCK_OUTLOOK,
        LATE_GOOGLE,
      ]);
      expect(await violations(page)).toEqual([]);
      await expect(
        page.locator(
          ".ritardi-calendari[role], .ritardi-calendari[aria-live], .ritardi-calendari [role='alert'], .ritardi-calendari [aria-live]",
        ),
      ).toHaveCount(0);
      // Only one's own row is a link (CA-4)
      await expect(list(page).getByRole("link")).toHaveCount(1);
      await expect(
        list(page).getByRole("link", { name: STUCK_OUTLOOK, exact: true }),
      ).toBeVisible();
    });
  }
}

for (const [name, path] of [
  ["settimana", WEEK_PATH],
  ["giorno", DAY_PATH],
] as const) {
  test(`CA-22: da tastiera la riga propria ha il fuoco visibile (${name})`, async ({
    page,
    baseURL,
    delays,
  }, info) => {
    await delays.state("two");
    await openAt(page, baseURL, delays.nest, {
      who: "Marco",
      path,
      lens: "nest",
    });
    await expect(list(page).getByRole("listitem")).toHaveCount(2);
    const link = list(page).getByRole("link");
    const order = await tabTo(page, link);
    // On the phone the row of the week follows «Manda la settimana»
    if (info.project.name === "mobile" && name === "settimana") {
      expect(order.at(-2)).toContain("Manda la settimana");
    }
    await expect(link).toHaveCSS("outline-style", "solid");
    expect(
      parseFloat(
        await link.evaluate((el) => getComputedStyle(el).outlineWidth),
      ),
    ).toBeGreaterThanOrEqual(2);
    await expect(link).toBeInViewport({ ratio: 1 });
    const box = (await link.boundingBox())!;
    expect(box.height).toBeGreaterThanOrEqual(44);
    // No trap, and the row of the other adult never takes the focus
    await page.keyboard.press("Tab");
    await expect(link).not.toBeFocused();
    expect(
      await page.evaluate(
        () => !!document.activeElement?.closest(".ritardi-calendari"),
      ),
    ).toBe(false);
    // Enter opens the page of the account
    await page.keyboard.press("Shift+Tab");
    await expect(link).toBeFocused();
    await page.keyboard.press("Enter");
    await expect(page).toHaveURL(/\/calendari-collegati\/account\//);
  });

  test(`testo al 200%: le righe vanno a capo (${name})`, async ({
    page,
    baseURL,
    delays,
  }) => {
    await delays.state("two");
    await openAt(page, baseURL, delays.nest, {
      who: "Marco",
      path,
      lens: "nest",
      pause: false,
    });
    await expect(list(page).getByRole("listitem")).toHaveCount(2);
    await page.addStyleTag({ content: "html { font-size: 200%; }" });
    await expect
      .poll(() =>
        page.evaluate(
          () =>
            document.documentElement.scrollWidth -
            document.documentElement.clientWidth,
        ),
      )
      .toBeLessThanOrEqual(0);
    const clipped = await page
      .locator(".ritardi-calendari__riga")
      .evaluateAll((rows) =>
        rows.flatMap((row) => {
          const frame = row.getBoundingClientRect();
          const parts = [row, ...row.querySelectorAll("*")];
          const cut = parts.some(
            (el) =>
              el instanceof HTMLElement &&
              (el.scrollWidth > el.clientWidth + 1 ||
                el.scrollHeight > el.clientHeight + 1) &&
              getComputedStyle(el).overflow !== "visible",
          );
          const outside = [...row.querySelectorAll("*")].some((el) => {
            const box = el.getBoundingClientRect();
            return (
              box.right > frame.right + 0.5 || box.bottom > frame.bottom + 0.5
            );
          });
          return cut || outside ? [row.textContent] : [];
        }),
      );
    expect(clipped).toEqual([]);
    expect(await violations(page)).toEqual([]);
  });
}
