import type { Page } from "@playwright/test";
import { expect, test } from "../fixtures/casa";
import { eventDialogOf, toastOf } from "../fixtures/aggiungi";
import { save } from "../fixtures/aggiungi-impegno";
import {
  blocking,
  contrastFailures,
  focused,
  missedPoints,
} from "../fixtures/aggiungi-a11y";
import { waitForAnimationsToEnd } from "../fixtures/animations";
import { readDeposit } from "../fixtures/device-data";
import {
  addLink,
  EXPIRED,
  FULL,
  LONG_TITLE,
  openDay,
  openSheet,
  openWithEntry,
  rejected,
  SAVED,
  saveOffline,
  saveWithFullQueue,
  setBrowserFontSize,
} from "../fixtures/dati-sul-telefono-visuale";
import { statusMessages } from "../fixtures/status";

// F7b (#691): accessibility of what is seen of the data kept on the phone, at
// 390 and 1280 px (projects): the toast of the event saved without network
// (announced, focus, keyboard, 44 px), the messages of the queue (axe and
// contrast, light and dark) and the text at 200%.

test.use({
  locale: "it-IT",
  timezoneId: "Europe/Rome",
  reducedMotion: "reduce",
});

async function settled(page: Page) {
  await page.evaluate(() => document.fonts.ready);
  await waitForAnimationsToEnd(page);
}

/** A toast has one or two texts: the «too few measured» guard does not apply. */
async function toastContrast(page: Page) {
  return (await contrastFailures(page)).filter(
    (failure) => !/^only [12] texts measured$/.test(failure),
  );
}

/** The toast on screen: inside the window, text whole, no sideways scroll. */
function toastProblems(page: Page) {
  return toastOf(page).evaluate((toast) => {
    const problems: string[] = [];
    const box = toast.getBoundingClientRect();
    if (document.documentElement.scrollWidth > window.innerWidth + 1) {
      problems.push("scroll orizzontale della pagina");
    }
    if (
      box.left < 0 ||
      box.top < 0 ||
      box.right > window.innerWidth + 1 ||
      box.bottom > window.innerHeight + 1
    ) {
      problems.push("il toast esce dalla finestra");
    }
    // Text for screen readers only (the hint «Ci arrivi con Alt+Z.», #1202)
    // is a 1 px box by design: it is not text that is seen cut.
    const shown = toast.querySelectorAll(
      "*:not(.visivamente-nascosto, .visivamente-nascosto *)",
    );
    for (const element of [toast, ...shown]) {
      const el = element as HTMLElement;
      if (el.clientWidth > 0 && el.scrollWidth > el.clientWidth + 1) {
        problems.push(`testo tagliato in ${el.className}`);
      }
    }
    const nav = [...document.querySelectorAll("nav")].find((candidate) => {
      const style = getComputedStyle(candidate.parentElement ?? candidate);
      const rect = candidate.getBoundingClientRect();
      return (
        rect.height > 0 &&
        rect.bottom > window.innerHeight - 40 &&
        rect.height < 200 &&
        style.visibility !== "hidden"
      );
    });
    if (nav && box.bottom > nav.getBoundingClientRect().top + 1) {
      problems.push("il toast copre la barra in basso");
    }
    return problems;
  });
}

for (const scheme of ["light", "dark"] as const) {
  test.describe(`Dati sul telefono · accessibilità, tema ${scheme}`, () => {
    test.beforeEach(async ({ page }) => {
      await page.emulateMedia({ colorScheme: scheme });
    });

    test("salvato senza rete: annunciato, axe e contrasto, «Annulla» di 44 px", async ({
      page,
      baseURL,
      casa,
    }) => {
      await openDay(page, baseURL, casa);
      await saveOffline(page);
      // The keyboard holds the toast while it is measured
      const undo = toastOf(page).getByRole("button", { name: "Annulla" });
      await undo.focus();
      await settled(page);
      await expect(
        statusMessages(page).filter({ hasText: SAVED }),
      ).toBeVisible();
      expect(await blocking(page, ".toast")).toEqual([]);
      expect(await toastContrast(page)).toEqual([]);
      expect(await missedPoints(undo)).toEqual([]);
    });

    test("coda piena: avviso nel foglio, axe e contrasto", async ({
      page,
      baseURL,
      casa,
    }) => {
      await openDay(page, baseURL, casa);
      await saveWithFullQueue(page, casa);
      await settled(page);
      await expect(
        eventDialogOf(page).getByRole("alert").filter({ hasText: FULL }),
      ).toBeVisible();
      expect(await blocking(page, '[role="dialog"]')).toEqual([]);
      expect(await contrastFailures(page)).toEqual([]);
    });

    for (const kind of ["refused", "expired"] as const) {
      test(`voce ${kind === "refused" ? "rifiutata" : "scaduta"}: annunciata, axe e contrasto`, async ({
        page,
        baseURL,
        casa,
      }) => {
        await openDay(page, baseURL, casa);
        await openWithEntry(page, casa, kind);
        await toastOf(page).hover();
        await settled(page);
        await expect(
          statusMessages(page).filter({
            hasText:
              kind === "refused" ? rejected("Dentista Tommaso") : EXPIRED,
          }),
        ).toBeVisible();
        expect(await blocking(page, ".toast")).toEqual([]);
        expect(await toastContrast(page)).toEqual([]);
      });
    }
  });
}

test.describe("Dati sul telefono · tastiera", () => {
  test("Invio su «Salva» senza rete: il fuoco torna a «Nuovo impegno», «Annulla» si usa da tastiera", async ({
    page,
    baseURL,
    casa,
  }) => {
    await openDay(page, baseURL, casa);
    await openSheet(page);
    await page.context().setOffline(true);
    await save(page).focus();
    await expect(save(page)).toBeFocused();
    await page.keyboard.press("Enter");
    await expect(toastOf(page)).toContainText(SAVED);
    await expect(eventDialogOf(page)).toBeHidden();
    await expect(addLink(page)).toBeFocused();

    const undo = toastOf(page).getByRole("button", { name: "Annulla" });
    await undo.focus();
    expect(await focused(page)).toBe("Annulla");
    // The focus ring is drawn
    await page.keyboard.press("Shift+Tab");
    await page.keyboard.press("Tab");
    await expect(undo).toBeFocused();
    expect(
      await undo.evaluate((el) => getComputedStyle(el).outlineStyle),
    ).not.toBe("none");
    await page.keyboard.press("Enter");
    await expect(toastOf(page)).toBeHidden();
    await expect.poll(async () => (await readDeposit(page)).queue).toEqual([]);
  });
});

test.describe("Dati sul telefono · testo al 200%", () => {
  test.beforeEach(async ({ page }) => {
    await setBrowserFontSize(page, 32);
  });

  test("salvato senza rete: il toast sta nella finestra, intero", async ({
    page,
    baseURL,
    casa,
  }) => {
    await openDay(page, baseURL, casa);
    await saveOffline(page);
    const undo = toastOf(page).getByRole("button", { name: "Annulla" });
    await undo.focus();
    await settled(page);
    expect(await toastProblems(page)).toEqual([]);
    expect(await missedPoints(undo)).toEqual([]);
  });

  test("voce rifiutata con un titolo lungo: intera, senza coprire la barra", async ({
    page,
    baseURL,
    casa,
  }) => {
    await openDay(page, baseURL, casa);
    await openWithEntry(page, casa, "refused", LONG_TITLE);
    await toastOf(page).hover();
    await settled(page);
    expect(await toastProblems(page)).toEqual([]);
  });
});
