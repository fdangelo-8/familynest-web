import AxeBuilder from "@axe-core/playwright";
import { expect, test, type Page } from "@playwright/test";
import { oggiNow, installOggiFake } from "../fixtures/oggi-visuale";
import { hasTestUser, signInAs } from "../fixtures/visual-login";

// A16 · Spazi (#549), CA-15: un solo h1 e nessuna violazione serious o
// critical a 390 e a 1280 px (i due progetti di Playwright). Più (tester
// visivo): tastiera, nomi dei link, aree di tocco, anello del fuoco, e i due
// link cambiati da questa PR in Il tuo Nest e in Oggi.

test.beforeEach(async ({ context, baseURL }) => {
  test.skip(!hasTestUser("A"), "TEST_USER_A_* non impostati");
  const signedIn = await signInAs(context, baseURL!, "A");
  test.skip(!signedIn, "utente di test A non ancora creato (#55)");
});

async function seriousViolations(page: Page) {
  const results = await new AxeBuilder({ page })
    .options({ runOnly: ["wcag2a", "wcag2aa", "wcag21aa"] })
    .analyze();
  return results.violations.filter((v) =>
    ["serious", "critical"].includes(v.impact ?? ""),
  );
}

test("CA-15: /spazi, un solo h1 e axe senza violazioni gravi", async ({
  page,
}) => {
  await page.goto("/spazi");
  await expect(page.getByRole("main")).toBeVisible();
  await expect(page.getByRole("heading", { level: 1 })).toHaveCount(1);
  expect(await seriousViolations(page)).toEqual([]);
});

test("/spazi: tema scuro, axe senza violazioni gravi", async ({ page }) => {
  await page.emulateMedia({ colorScheme: "dark" });
  await page.goto("/spazi");
  await expect(
    page.getByRole("main").getByRole("link", { name: /^Il tuo Nest/ }),
  ).toBeVisible();
  expect(await seriousViolations(page)).toEqual([]);
});

test("/spazi: nome del link «Il tuo Nest», area di tocco e freccia nascosta", async ({
  page,
}) => {
  await page.goto("/spazi");
  const link = page
    .getByRole("main")
    .getByRole("link", { name: /^Il tuo Nest/ });
  await expect(link).toBeVisible();
  await expect(link).toHaveAttribute("href", "/nest");
  // Title plus subtitle in one accessible name; icon and arrow are decorative.
  await expect(link).toHaveAccessibleName(
    "Il tuo Nest Persone, piano, impostazioni",
  );
  expect(
    await link
      .locator("svg")
      .evaluateAll((svgs) =>
        svgs.every((s) => s.getAttribute("aria-hidden") === "true"),
      ),
  ).toBe(true);
  const box = (await link.boundingBox())!;
  expect(box.height).toBeGreaterThanOrEqual(44);
  expect(box.width).toBeGreaterThanOrEqual(44);
  // The region is named, and the link is its only entry.
  await expect(
    page.getByRole("main").getByRole("navigation", { name: "Il tuo Nest" }),
  ).toHaveCount(1);
});

test("/spazi: da tastiera il fuoco arriva a «Il tuo Nest», con anello visibile, senza trappole", async ({
  page,
}) => {
  await page.goto("/spazi");
  const link = page
    .getByRole("main")
    .getByRole("link", { name: /^Il tuo Nest/ });
  await expect(link).toBeVisible();
  await page.evaluate(() => document.fonts.ready);
  let reached = false;
  const order: string[] = [];
  for (let i = 0; i < 40 && !reached; i++) {
    await page.keyboard.press("Tab");
    const label = await page.evaluate(() => {
      const el = document.activeElement as HTMLElement | null;
      if (!el || el === document.body) return "";
      return (
        el.getAttribute("aria-label") ||
        (el.textContent ?? "").trim().replace(/\s+/g, " ").slice(0, 40) ||
        el.tagName
      );
    });
    order.push(label);
    reached = await link.evaluate((el) => el === document.activeElement);
  }
  expect(reached, `ordine del fuoco: ${order.join(" > ")}`).toBe(true);
  const outline = await link.evaluate((el) => {
    const css = getComputedStyle(el);
    return { style: css.outlineStyle, width: parseFloat(css.outlineWidth) };
  });
  // The row is a ListRow: the ring is the global :focus-visible one.
  expect(outline.style).not.toBe("none");
  expect(outline.width).toBeGreaterThan(0);
  // Enter opens the Nest: no trap.
  await page.keyboard.press("Enter");
  await expect(page).toHaveURL(/\/nest$/);
});

test("Il tuo Nest: la porta «Spazi» ha il nome giusto, porta a /spazi e tocca almeno 44 px", async ({
  page,
}) => {
  await page.goto("/nest");
  await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
  const door = page.getByRole("main").getByRole("link", { name: /^Spazi/ });
  await expect(door).toHaveCount(1);
  await expect(door).toHaveAttribute("href", "/spazi");
  const box = (await door.boundingBox())!;
  expect(box.height).toBeGreaterThanOrEqual(44);
  await door.focus();
  await page.keyboard.press("Tab");
  await door.focus();
  const outline = await door.evaluate(
    (el) => getComputedStyle(el).outlineStyle,
  );
  expect(outline).not.toBe("none");
  expect(await seriousViolations(page)).toEqual([]);
});

test("Oggi con uno spazio fissato: i link «Spazi» hanno nome, destinazione e area di tocco", async ({
  page,
}) => {
  await page.clock.setFixedTime(oggiNow("normale"));
  await installOggiFake(page, { scenario: "normale" });
  await page.goto("/oggi");
  await expect(page.locator('[aria-busy="true"]')).toHaveCount(0, {
    timeout: 20_000,
  });
  const main = page.getByRole("main");
  await expect(
    main
      .getByRole("heading", { name: "I tuoi spazi" })
      .locator("visible=true")
      .first(),
  ).toBeVisible({ timeout: 20_000 });
  const links = main
    .getByRole("link", { name: "Spazi", exact: true })
    .locator("visible=true");
  // The «Spazi» link of the section header and the dashed card.
  await expect(links).toHaveCount(2);
  for (const link of await links.all()) {
    await expect(link).toHaveAttribute("href", "/spazi");
    // Touch area of 44 px (the section link widens it upwards with a
    // ::before, so the card below is not covered): from the bottom edge,
    // 22 px up and 21 px left and right still hit the link.
    await link.scrollIntoViewIfNeeded();
    const box = (await link.boundingBox())!;
    const cx = box.x + box.width / 2;
    const bottom = box.y + box.height;
    const hits = await link.evaluate(
      (el, [x, b]) =>
        [
          [0, -1],
          [0, -22],
          [-21, -1],
          [21, -1],
        ].map(([dx, dy]) => {
          const hit = document.elementFromPoint(x! + dx!, b! + dy!);
          return hit === el || el.contains(hit);
        }),
      [cx, bottom],
    );
    expect(hits).toEqual([true, true, true, true]);
  }
  expect(await seriousViolations(page)).toEqual([]);
});
