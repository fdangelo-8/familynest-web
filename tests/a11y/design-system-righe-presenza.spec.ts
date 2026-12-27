import AxeBuilder from "@axe-core/playwright";
import { expect, test, type Page } from "@playwright/test";

// #1033: axe, initial focus, reduced motion and 200% text for the fading rows
// and `ChoiceGroup initialFocus`, plus the notices at 14/20.

async function seriousViolations(page: Page, include: string) {
  const results = await new AxeBuilder({ page }).include(include).analyze();
  return results.violations.filter(
    (v) => v.impact === "serious" || v.impact === "critical",
  );
}

async function open(page: Page) {
  await page.goto("/design-system?righe-presenza=1");
  await page.evaluate(() => document.fonts.ready);
  await expect(page.locator("#righe-presenza")).toBeVisible();
}

async function openSheet(page: Page) {
  await page.getByRole("button", { name: "Apri la scelta" }).focus();
  await page.keyboard.press("Enter");
  const dialog = page.getByRole("dialog", { name: "Svuota la lista" });
  await expect(dialog).toBeVisible();
  return dialog;
}

test.describe("movimento ridotto", () => {
  test.use({ reducedMotion: "reduce" });

  for (const colorScheme of ["light", "dark"] as const) {
    test(`a11y: sezione, foglio e avvisi senza violazioni (${colorScheme})`, async ({
      page,
    }) => {
      await page.emulateMedia({ colorScheme, reducedMotion: "reduce" });
      await open(page);
      expect(await seriousViolations(page, "#righe-presenza")).toEqual([]);
      expect(await seriousViolations(page, ".avviso")).toEqual([]);
      await openSheet(page);
      expect(await seriousViolations(page, '[role="dialog"]')).toEqual([]);
    });
  }

  test("a11y: fuoco iniziale sulla scheda scelta, giro e ritorno", async ({
    page,
  }) => {
    await open(page);
    const dialog = await openSheet(page);
    const chosen = dialog.getByRole("radio", { name: "Svuota tutta la lista" });
    await expect(chosen).toBeFocused();
    await expect(chosen).toHaveAttribute("aria-checked", "true");
    expect(
      await chosen.evaluate((el) => getComputedStyle(el).outlineStyle),
    ).not.toBe("none");
    // The X stays reachable and the focus does not leave the sheet
    const close = dialog.getByRole("button", { name: "Chiudi" });
    await page.keyboard.press("Shift+Tab");
    await expect(close).toBeFocused();
    await page.keyboard.press("Tab");
    await expect(chosen).toBeFocused();
    await page.keyboard.press("Tab");
    await expect(close).toBeFocused();
    await page.keyboard.press("Escape");
    await expect(dialog).toBeHidden();
    await expect(
      page.getByRole("button", { name: "Apri la scelta" }),
    ).toBeFocused();
  });

  test("a11y: la riga tolta esce con una dissolvenza breve", async ({
    page,
  }) => {
    await open(page);
    const rows = page.getByTestId("ds-riga-presenza");
    await expect(rows).toHaveCount(4);
    // Read the running animation in the same task in which it starts
    const fade = await page.evaluate(
      () =>
        new Promise<{ name: string; duration: string }>((resolve) => {
          document.addEventListener(
            "animationstart",
            (event) => {
              const style = getComputedStyle(event.target as Element);
              resolve({
                name: event.animationName,
                duration: style.animationDuration,
              });
            },
            { once: true },
          );
          Array.from(document.querySelectorAll("button"))
            .find((button) => button.textContent === "Togli Uova")
            ?.click();
        }),
    );
    expect(fade).toEqual({ name: "sparisce", duration: "0.15s" });
    await expect(rows).toHaveCount(3);
  });
});

test("a11y: testo al 200 %, niente tagli né scorrimento orizzontale", async ({
  page,
}) => {
  await page.emulateMedia({ reducedMotion: "reduce" });
  await open(page);
  await page.addStyleTag({ content: "html { font-size: 200%; }" });

  // Elements of the root that stick out of it or clip their own text
  const clipped = (selector: string) =>
    page.locator(selector).evaluateAll((roots) =>
      roots.flatMap((root) => {
        const box = root.getBoundingClientRect();
        return Array.from(root.querySelectorAll<HTMLElement>("*"))
          .filter((el) => {
            const r = el.getBoundingClientRect();
            if (r.width <= 1 || !el.textContent?.trim()) return false;
            const style = getComputedStyle(el);
            const cut =
              style.overflowX === "hidden" &&
              el.scrollWidth > el.clientWidth + 1;
            return cut || r.left < box.left - 1 || r.right > box.right + 1;
          })
          .map((el) => `${el.className}: ${el.textContent?.trim()}`);
      }),
    );

  expect(await clipped("#righe-presenza")).toEqual([]);
  expect(await clipped(".avviso")).toEqual([]);
  await openSheet(page);
  expect(await clipped('[role="dialog"]')).toEqual([]);
});
