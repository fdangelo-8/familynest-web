import { expect, test as base, type Locator } from "@playwright/test";
import { waitForAnimationsToEnd } from "../fixtures/animations";
import type { CasaNest } from "../fixtures/casa";
import { axeProblems, noDuplicateIds } from "../fixtures/giorno";
import {
  throwawayConfigured,
  throwawaySkipReason,
} from "../fixtures/throwaway-user";
import {
  buildDrawnNest,
  chooseDay,
  MONTH_PATH,
  openDrawn,
  WEEK_PATH,
} from "../visual/calendario-stessa-ora-helpers";

// Contour «Alla stessa ora» (ap1-24, #1188): Month and Week, light and dark,
// reading and keyboard order, text at 200%.

const test = base.extend<object, { drawn: CasaNest }>({
  drawn: [
    async ({}, provide) => {
      if (!throwawayConfigured()) {
        await provide(null as unknown as CasaNest);
        return;
      }
      const { nest, cleanup } = await buildDrawnNest();
      try {
        await provide(nest);
      } finally {
        await cleanup();
      }
    },
    { scope: "worker", timeout: 240_000 },
  ],
});

test.use({ locale: "it-IT", timezoneId: "Europe/Rome" });

test.beforeEach(() => {
  test.skip(!throwawayConfigured(), throwawaySkipReason);
  test.setTimeout(120_000);
});

/**
 * Texts of the contour that cross another one, and rows that leave the screen.
 * The boxes are the ones of the texts, not of their containers.
 */
async function textProblems(contour: Locator): Promise<string[]> {
  return contour.evaluate((node) => {
    const boxes = [
      ...node.querySelectorAll(
        ".sovrapposti__etichetta, .riga-impegno__titolo",
      ),
    ].map((element) => {
      const range = document.createRange();
      range.selectNodeContents(element);
      return {
        text: (element.textContent ?? "").trim(),
        box: range.getBoundingClientRect(),
      };
    });
    const problems: string[] = [];
    boxes.forEach((a, i) => {
      if (a.box.left < 0 || a.box.right > window.innerWidth + 1) {
        problems.push(`fuori schermo: ${a.text}`);
      }
      for (const b of boxes.slice(i + 1)) {
        const x =
          Math.min(a.box.right, b.box.right) - Math.max(a.box.left, b.box.left);
        const y =
          Math.min(a.box.bottom, b.box.bottom) - Math.max(a.box.top, b.box.top);
        if (x > 1 && y > 1) problems.push(`${a.text} / ${b.text}`);
      }
    });
    return problems;
  });
}

for (const scheme of ["light", "dark"] as const) {
  for (const view of ["mese", "settimana"] as const) {
    test(`${view}, tema ${scheme}: senza violazioni, etichetta letta prima delle righe`, async ({
      page,
      baseURL,
      drawn,
    }) => {
      await page.emulateMedia({ colorScheme: scheme, reducedMotion: "reduce" });
      const month = view === "mese";
      // The clock is not stopped: axe waits on timers.
      await openDrawn(page, baseURL, drawn, month ? MONTH_PATH : WEEK_PATH, {
        pause: false,
      });
      if (month) await chooseDay(page, 19);
      else {
        await expect(
          page.getByText("Porti Tommaso a calcio").first(),
        ).toBeVisible();
      }
      await waitForAnimationsToEnd(page);
      expect(await axeProblems(page)).toEqual([]);
      expect(await noDuplicateIds(page)).toEqual([]);

      // From 900 px the Week is the one of the computer: no list, no contour.
      const contour = page.getByTestId("sovrapposti");
      if (!month && (page.viewportSize()?.width ?? 0) >= 900) return;
      await expect(contour).toHaveCount(1);
      await expect(contour).toHaveRole("group");
      await expect(contour).toHaveAccessibleName(
        "Alla stessa ora: Commercialista e Porti Tommaso a calcio",
      );
      await expect(contour).toHaveText(
        /^Alla stessa ora.*Commercialista.*Porti Tommaso a calcio/,
      );
      // Keyboard: the two rows of the contour follow each other.
      const rows = contour.getByRole("link");
      await expect(rows).toHaveCount(2);
      await rows.first().focus();
      await page.keyboard.press("Tab");
      await expect(rows.nth(1)).toBeFocused();
      const outline = await rows
        .nth(1)
        .evaluate((node) => getComputedStyle(node).outlineStyle);
      expect(outline).not.toBe("none");
      for (const row of await rows.all()) {
        const box = await row.boundingBox();
        expect(box?.height ?? 0).toBeGreaterThanOrEqual(44);
      }
    });
  }
}

for (const view of ["mese", "settimana"] as const) {
  test(`${view}, testo al 200%: etichetta e titoli non si toccano`, async ({
    page,
    baseURL,
    drawn,
  }) => {
    const month = view === "mese";
    if (!month) {
      test.skip(
        (page.viewportSize()?.width ?? 0) >= 900,
        "l'elenco con il contorno esiste solo sotto i 900 px",
      );
    }
    await openDrawn(page, baseURL, drawn, month ? MONTH_PATH : WEEK_PATH);
    if (month) await chooseDay(page, 26);
    else {
      await expect(page.getByTestId("sovrapposti").first()).toBeVisible();
    }
    await page.addStyleTag({ content: "html { font-size: 200% }" });
    const contours = page.getByTestId("sovrapposti");
    await expect(contours).toHaveCount(month ? 2 : 1);
    for (const contour of await contours.all()) {
      expect(await textProblems(contour)).toEqual([]);
    }
    const overflow = await page.evaluate(
      () =>
        document.documentElement.scrollWidth -
        document.documentElement.clientWidth,
    );
    expect(overflow).toBeLessThanOrEqual(0);
  });
}
