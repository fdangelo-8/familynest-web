import AxeBuilder from "@axe-core/playwright";
import { expect, test, type Page } from "@playwright/test";
import { signInAsCached } from "../fixtures/visual-login-cached";
import { hasTestUser } from "../fixtures/visual-login";

// #1202 (PR #1208): the accessible toast. Live region always in the page, the
// focus ring of the action, text at 200% and the «Alt+Z» row of the «?» window.

test.use({
  locale: "it-IT",
  timezoneId: "Europe/Rome",
  reducedMotion: "reduce",
});

async function openGallery(page: Page) {
  await page.goto("/design-system");
  await page.evaluate(() => document.fonts.ready);
  await expect(page.locator("h1")).toHaveText("Design system");
}

/** Shows the toast from the keyboard, then goes to its action with Alt+Z. */
async function reachToastAction(page: Page) {
  const trigger = page.getByTestId("toast-mostra-tastiera");
  await trigger.focus();
  await page.keyboard.press("Enter");
  await expect(page.getByTestId("toast")).toBeVisible();
  await page.keyboard.press("Alt+KeyZ");
  const action = page
    .getByTestId("toast")
    .getByRole("button", { name: "Annulla", exact: true });
  await expect(action).toBeFocused();
  return action;
}

async function blockingViolations(page: Page) {
  const results = await new AxeBuilder({ page }).analyze();
  return results.violations.filter((v) =>
    ["serious", "critical"].includes(v.impact ?? ""),
  );
}

for (const colorScheme of ["light", "dark"] as const) {
  test(`CA-15: toast con il fuoco su «Annulla», ${colorScheme}`, async ({
    page,
  }) => {
    await page.emulateMedia({ colorScheme });
    await openGallery(page);
    const action = await reachToastAction(page);

    // The ring is `--color-latte`, drawn inside the box of the toast.
    const ring = await action.evaluate((button) => {
      const probe = document.createElement("span");
      probe.style.color = "var(--color-latte)";
      document.body.append(probe);
      const latte = getComputedStyle(probe).color;
      probe.remove();
      const style = getComputedStyle(button);
      const toast = button.closest(".toast")!.getBoundingClientRect();
      const box = button.getBoundingClientRect();
      const reach =
        parseFloat(style.outlineWidth) + parseFloat(style.outlineOffset);
      return {
        visible: button.matches(":focus-visible"),
        style: style.outlineStyle,
        width: parseFloat(style.outlineWidth),
        isLatte: style.outlineColor === latte,
        inside:
          box.top - reach >= toast.top &&
          box.bottom + reach <= toast.bottom &&
          box.left - reach >= toast.left &&
          box.right + reach <= toast.right,
        height: box.height,
        buttonWidth: box.width,
      };
    });
    expect(ring.visible).toBe(true);
    expect(ring.style).toBe("solid");
    expect(ring.width).toBeGreaterThanOrEqual(2);
    expect(ring.isLatte).toBe(true);
    expect(ring.inside).toBe(true);
    expect(ring.height).toBeGreaterThanOrEqual(44);
    expect(ring.buttonWidth).toBeGreaterThanOrEqual(44);

    expect(await blockingViolations(page)).toEqual([]);

    // The toast is the last stop of the page: Shift+Tab leaves it, no trap.
    await page.keyboard.press("Shift+Tab");
    await expect(action).not.toBeFocused();
  });
}

test("CA-1: la zona vuota non occupa spazio", async ({ page, request }) => {
  const html = await (await request.get("/design-system")).text();
  expect(html.match(/class="zona-toast"/g)).toHaveLength(1);

  await openGallery(page);
  const zone = page.locator(".zona-toast");
  await expect(zone).toBeEmpty();
  const box = await zone.evaluate((node) => ({
    height: node.getBoundingClientRect().height,
    padding: getComputedStyle(node).padding,
    margin: getComputedStyle(node).margin,
  }));
  expect(box).toEqual({ height: 0, padding: "0px", margin: "0px" });
});

test("toast con testo al 200%: va a capo, senza tagli", async ({ page }) => {
  await openGallery(page);
  await page.addStyleTag({ content: "html { font-size: 200%; }" });
  await reachToastAction(page);
  const layout = await page.getByTestId("toast").evaluate((toast) => {
    const box = toast.getBoundingClientRect();
    const hint = toast.querySelector(".visivamente-nascosto")!;
    return {
      inViewport:
        box.left >= 0 &&
        box.top >= 0 &&
        box.right <= window.innerWidth &&
        box.bottom <= window.innerHeight,
      clipped: [toast, ...toast.querySelectorAll("*")].filter(
        (el) =>
          !hint.contains(el) &&
          el.clientWidth > 0 &&
          el.scrollWidth > el.clientWidth + 1,
      ).length,
      pageOverflow:
        document.documentElement.scrollWidth -
        document.documentElement.clientWidth,
      hintWidth: hint.getBoundingClientRect().width,
    };
  });
  expect(layout.inViewport).toBe(true);
  expect(layout.clipped).toBe(0);
  expect(layout.pageOverflow).toBeLessThanOrEqual(0);
  // The hint is for screen readers only: it never takes room.
  expect(layout.hintWidth).toBeLessThanOrEqual(1);
});

test("CA-13: la riga Alt+Z nella finestra «?»", async ({
  page,
  baseURL,
}, testInfo) => {
  test.skip(
    testInfo.project.name !== "desktop",
    "La finestra «?» esiste solo nella forma da computer",
  );
  test.skip(!hasTestUser("A"), "Manca l'utente di test A");
  test.skip(
    !(await signInAsCached(page.context(), baseURL as string, "A")),
    "Accesso non riuscito",
  );
  await page.goto("/oggi");
  await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
  const dialog = page.getByRole("dialog", { name: "Scorciatoie da tastiera" });
  await expect(async () => {
    await page.keyboard.press("?");
    await expect(dialog).toBeVisible({ timeout: 1000 });
  }).toPass();
  const row = dialog
    .getByRole("listitem")
    .filter({ hasText: "Vai al messaggio in basso" });
  await expect(row.locator("kbd")).toHaveText("Alt+Z");
  // Just before «Mostra questo elenco».
  const labels = await dialog.getByRole("listitem").allTextContents();
  const index = labels.findIndex((l) => l.includes("Vai al messaggio"));
  expect(labels[index + 1]).toContain("Mostra questo elenco");
  expect(await blockingViolations(page)).toEqual([]);
});
