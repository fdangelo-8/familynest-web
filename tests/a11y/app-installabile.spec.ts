import AxeBuilder from "@axe-core/playwright";
import { expect, type Locator, type Page } from "@playwright/test";
import { waitForAnimationsToEnd } from "../fixtures/animations";
import { pointsOutsideTouchArea } from "../fixtures/area-tocco";
import { open, test } from "../fixtures/oggi";
import { statusMessages } from "../fixtures/status";

// F7a, installable app (#148, CA-23): axe, keyboard, touch areas and text at
// 200% of «Senza rete» and of the invite to add the icon. The pages of the
// gallery and `/accesso` need no user; the last group opens the invite in the
// real Today, with a throwaway Nest.

test.use({ locale: "it-IT", timezoneId: "Europe/Rome" });

const TITLE = "Tieni FamilyNest sulla Home";
const FORMS = ["senza-rete", "senza-rete-installata"] as const;
const SHEETS = [
  { name: "Android", buttons: ["Non adesso", "Aggiungi alla Home"] },
  { name: "iPhone", buttons: ["Ho capito"] },
] as const;

async function expectNoSerious(page: Page, label: string) {
  const { violations } = await new AxeBuilder({ page }).analyze();
  expect(
    violations
      .filter((v) => ["serious", "critical"].includes(v.impact ?? ""))
      .map((v) => `${v.id}: ${v.nodes.map((n) => n.target).join(", ")}`),
    `axe: ${label}`,
  ).toEqual([]);
}

async function expectNoSideScroll(page: Page) {
  expect(
    await page.evaluate(
      () =>
        document.documentElement.scrollWidth -
        document.documentElement.clientWidth,
    ),
  ).toBeLessThanOrEqual(0);
}

async function expectFocusRing(target: Locator) {
  await expect(target).toBeFocused();
  await expect(target).toHaveCSS("outline-style", "solid");
}

const doubleText = (page: Page) =>
  page.addStyleTag({ content: "html { font-size: 200% }" });

async function openExample(page: Page, form: string) {
  await page.goto(`/design-system/pagine-sistema/${form}`);
  await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
  await page.evaluate(() => document.fonts.ready);
}

test.describe("«Senza rete» (galleria)", () => {
  for (const scheme of ["light", "dark"] as const) {
    for (const form of FORMS) {
      test(`${form} ${scheme}: axe, tastiera e area di tocco`, async ({
        page,
      }) => {
        await page.emulateMedia({ colorScheme: scheme });
        await openExample(page, form);
        await expect(page.getByRole("heading", { level: 1 })).toHaveCount(1);
        await expectNoSerious(page, `${form} ${scheme}`);
        const retry = page.getByRole("button", { name: "Riprova" });
        await page.keyboard.press("Tab");
        await expectFocusRing(retry);
        expect(await pointsOutsideTouchArea(retry)).toEqual([]);
      });
    }
  }

  for (const form of FORMS) {
    test(`${form}: testo al 200% senza scorrimento di lato`, async ({
      page,
    }) => {
      await openExample(page, form);
      await doubleText(page);
      await expectNoSideScroll(page);
      // The page may scroll down (graphic specification §8): the button must
      // still be reachable.
      const retry = page.getByRole("button", { name: "Riprova" });
      await retry.scrollIntoViewIfNeeded();
      await expect(retry).toBeInViewport();
      await expectNoSerious(page, `${form} 200%`);
    });
  }
});

test.describe("«Senza rete» servita dal service worker", () => {
  test.use({ serviceWorkers: "allow" });

  test("axe e «Riprova» da tastiera, senza rete", async ({ page, context }) => {
    await page.goto("/accesso");
    await page.evaluate(() => navigator.serviceWorker.ready);
    await expect
      .poll(() =>
        page.evaluate(() => navigator.serviceWorker.controller !== null),
      )
      .toBe(true);
    await context.setOffline(true);
    await page.reload();
    await expect(
      page.getByRole("heading", { level: 1, name: "Qui serve la connessione" }),
    ).toBeVisible();
    await expect(
      page.getByRole("img", { name: "FamilyNest", exact: true }),
    ).toBeVisible();
    await expectNoSerious(page, "senza rete vera");
    const retry = page.getByRole("button", { name: "Riprova" });
    await page.keyboard.press("Tab");
    await expectFocusRing(retry);
    await page.keyboard.press("Enter");
    await expect(
      statusMessages(page).filter({ hasText: "Ancora senza rete" }),
    ).toHaveCount(1);
  });
});

test.describe("invito (galleria)", () => {
  // The invite exists only on the phone (with a finger)
  test.use({ hasTouch: true, isMobile: true });
  test.skip(({ viewport }) => viewport!.width > 899, "Solo sul telefono");

  async function openSheet(page: Page, name: string) {
    await page.goto("/design-system?app-installabile=1");
    const opener = page.getByRole("button", { name: `Invito ${name}` });
    await opener.focus();
    await page.keyboard.press("Enter");
    const dialog = page.getByRole("dialog", { name: TITLE });
    await expect(dialog).toBeVisible();
    await page.evaluate(() => document.fonts.ready);
    await waitForAnimationsToEnd(page);
    return { dialog, opener };
  }

  for (const sheet of SHEETS) {
    for (const scheme of ["light", "dark"] as const) {
      test(`${sheet.name} ${scheme}: axe, fuoco dentro, Esc e aree di tocco`, async ({
        page,
      }) => {
        await page.emulateMedia({ colorScheme: scheme });
        const { dialog, opener } = await openSheet(page, sheet.name);
        await expectNoSerious(page, `${sheet.name} ${scheme}`);

        const names = ["Chiudi", ...sheet.buttons];
        const controls = names.map((name) =>
          dialog.getByRole("button", { name, exact: true }),
        );
        await expectFocusRing(controls[0]!);
        for (const control of [...controls.slice(1), controls[0]!]) {
          await page.keyboard.press("Tab");
          await expectFocusRing(control);
        }
        for (const control of controls) {
          expect(await pointsOutsideTouchArea(control)).toEqual([]);
        }
        if (sheet.name === "iPhone") {
          await expect(dialog.getByRole("listitem")).toHaveCount(2);
        }
        await page.keyboard.press("Escape");
        await expect(dialog).toHaveCount(0);
        await expect(opener).toBeFocused();
      });
    }

    test(`${sheet.name}: testo al 200% senza scorrimento di lato`, async ({
      page,
    }) => {
      const { dialog } = await openSheet(page, sheet.name);
      await doubleText(page);
      await expectNoSideScroll(page);
      expect(
        await dialog.evaluate((node) => node.scrollWidth - node.clientWidth),
      ).toBeLessThanOrEqual(0);
      for (const name of sheet.buttons) {
        await expect(
          dialog.getByRole("button", { name, exact: true }),
        ).toBeInViewport();
      }
      await expectNoSerious(page, `${sheet.name} 200%`);
    });
  }
});

test.describe("invito dentro Oggi", () => {
  test.use({ hasTouch: true, isMobile: true });
  test.skip(({ viewport }) => viewport!.width > 899, "Solo sul telefono");

  test("alla terza visita: axe, anche in attesa della risposta", async ({
    page,
    baseURL,
    casa,
  }) => {
    // Two visits already counted: this load is the third one.
    await page.addInitScript(() => {
      if (!window.localStorage.getItem("install-invite")) {
        window.localStorage.setItem(
          "install-invite",
          JSON.stringify({ visits: 2, lastVisitAt: 0 }),
        );
      }
    });
    await open(page, baseURL, casa, "Marco", { pause: false });
    // The browser's offer, whose window never answers.
    await page.evaluate(() => {
      const offer = new Event("beforeinstallprompt", { cancelable: true });
      Object.assign(offer, {
        prompt: () => Promise.resolve(),
        userChoice: new Promise(() => undefined),
      });
      window.dispatchEvent(offer);
    });
    const dialog = page.getByRole("dialog", { name: TITLE });
    await expect(dialog).toBeVisible();
    await waitForAnimationsToEnd(page);
    await expectNoSerious(page, "invito in Oggi");

    const add = dialog.getByRole("button", { name: "Aggiungi alla Home" });
    await add.click();
    await expect(add).toHaveAttribute("aria-busy", "true");
    await expectNoSerious(page, "invito in attesa");
    await page.keyboard.press("Escape");
    await expect(dialog).toBeVisible();
  });
});
