import type { Page } from "@playwright/test";
import { waitForAnimationsToEnd } from "../fixtures/animations";
import { expect, test } from "../fixtures/casa";
import { makeCall, THURSDAY, withNest } from "../fixtures/impegno-occupato";
import { blockingViolations } from "../fixtures/impegni";

// CA-25 of #1072: the view «occupato» of A3 at 390 and 1280 and the one of the
// panel at 1280, light and dark; the focus of the page goes to the `h1`.

test.use({
  locale: "it-IT",
  timezoneId: "Europe/Rome",
  reducedMotion: "reduce",
});
test.describe.configure({ timeout: 90_000 });

test.beforeEach(({}, info) => {
  test.skip(info.project.name !== "desktop", "le finestre sono nei test");
});

async function expectNoViolations(page: Page, label: string) {
  await waitForAnimationsToEnd(page);
  expect(await blockingViolations(page), label).toEqual([]);
}

test("CA-25: pagina e pannello, chiaro e buio; fuoco sull'h1", async ({
  page,
  baseURL,
}) => {
  await withNest(async (nest) => {
    const call = await makeCall(nest);
    await nest.signIn(page, baseURL, "Laura");
    for (const colorScheme of ["light", "dark"] as const) {
      await page.emulateMedia({ colorScheme, reducedMotion: "reduce" });
      for (const width of [390, 1280]) {
        await page.setViewportSize({ width, height: 800 });
        await page.goto(`/impegni/${call}?giorno=${THURSDAY}`);
        const heading = page.getByRole("heading", {
          level: 1,
          name: "Occupato · Marco",
        });
        await expect(heading).toBeFocused({ timeout: 20_000 });
        await expectNoViolations(page, `pagina ${width} ${colorScheme}`);
      }

      await page.goto(`/oggi?impegno=${call}&giorno-impegno=${THURSDAY}`);
      const panel = page.getByTestId("impegno-pannello");
      await expect(panel.getByRole("heading", { level: 2 })).toHaveText(
        "Occupato · Marco",
        { timeout: 20_000 },
      );
      await expect(panel.getByRole("heading", { level: 1 })).toHaveCount(0);
      await expectNoViolations(page, `pannello ${colorScheme}`);
    }
  });
});

test("CA-25: tastiera, lettore di schermo e aree di tocco a 390", async ({
  page,
  baseURL,
}) => {
  await withNest(async (nest) => {
    const call = await makeCall(nest);
    await nest.signIn(page, baseURL, "Laura");
    await page.setViewportSize({ width: 390, height: 844 });
    await page.goto(`/impegni/${call}?giorno=${THURSDAY}`);
    const view = page.getByTestId("impegno-occupato-pagina");
    await expect(view.getByRole("heading", { level: 1 })).toBeFocused({
      timeout: 20_000,
    });

    // One `h1`, the two sentences as plain text, then one button.
    await expect(page.getByRole("heading", { level: 1 })).toHaveCount(1);
    await expect(view).toMatchAriaSnapshot(`
      - heading "Occupato · Marco" [level=1]
      - paragraph: /tu vedi solo che in quell'ora non c'è/
      - paragraph: /da qui non si può spostare né aprire/
    `);

    // It goes to another page: a link.
    const done = view.getByRole("link", { name: "Ho capito" });
    const back = page
      .getByRole("button", { name: "Indietro" })
      .or(page.getByRole("link", { name: "Indietro" }));
    for (const control of [done, back]) {
      const box = (await control.boundingBox())!;
      expect(box.height).toBeGreaterThanOrEqual(44);
      expect(box.width).toBeGreaterThanOrEqual(44);
    }

    await page.keyboard.press("Tab");
    await expect(done).toBeFocused();
    await page.keyboard.press("Shift+Tab");
    await expect(back).toBeFocused();
  });
});

test("CA-25: tastiera nel pannello, Chiudi, Fatto ed Esc", async ({
  page,
  baseURL,
}) => {
  await withNest(async (nest) => {
    const call = await makeCall(nest);
    await nest.signIn(page, baseURL, "Laura");
    await page.goto(`/oggi?impegno=${call}&giorno-impegno=${THURSDAY}`);
    const panel = page.getByRole("region", { name: "Occupato · Marco" });
    await expect(panel).toBeVisible({ timeout: 20_000 });
    const close = panel.getByRole("button", { name: "Chiudi" });
    await close.focus();
    await page.keyboard.press("Tab");
    await expect(panel.getByRole("button", { name: "Fatto" })).toBeFocused();
    await page.keyboard.press("Escape");
    await expect(page).toHaveURL(/\/oggi$/);
    await expect(page.locator("#contenuto")).toBeFocused();
  });
});

// WCAG 1.4.4: browser font size at 32 px (CDP, before the navigation).
for (const width of [390, 1280]) {
  test(`testo al 200% a ${width}: niente si sovrappone né scorre di lato`, async ({
    page,
    baseURL,
  }) => {
    await withNest(async (nest) => {
      const call = await makeCall(nest);
      await nest.signIn(page, baseURL, "Laura");
      await page.setViewportSize({ width, height: 800 });
      const cdp = await page.context().newCDPSession(page);
      await cdp.send("Page.setFontSizes", { fontSizes: { standard: 32 } });

      const addresses = [`/impegni/${call}?giorno=${THURSDAY}`];
      if (width === 1280) {
        addresses.push(`/oggi?impegno=${call}&giorno-impegno=${THURSDAY}`);
      }
      for (const address of addresses) {
        await page.goto(address);
        const block = page.locator(".impegno-occupato");
        await expect(block).toBeVisible({ timeout: 20_000 });
        await page.evaluate(() => document.fonts.ready);
        await waitForAnimationsToEnd(page);
        await expectNoViolations(page, `200% ${address}`);
        const layout = await page.evaluate(() => {
          const root = document.documentElement;
          const block = document.querySelector(".impegno-occupato")!;
          const parts = [
            block.previousElementSibling,
            ...block.children,
            block.nextElementSibling,
          ].filter((node): node is Element => !!node);
          const boxes = parts.map((node) => node.getBoundingClientRect());
          return {
            fontSize: getComputedStyle(root).fontSize,
            sideScroll: root.scrollWidth - root.clientWidth,
            overlaps: boxes.filter(
              (box, i) => i > 0 && box.top < boxes[i - 1]!.bottom - 0.5,
            ).length,
            clipped: parts.filter(
              (node) => node.scrollWidth > node.clientWidth + 1,
            ).length,
          };
        });
        expect(layout, address).toEqual({
          fontSize: "32px",
          sideScroll: 0,
          overlaps: 0,
          clipped: 0,
        });
      }
    });
  });
}
