import AxeBuilder from "@axe-core/playwright";
import { expect, test, type Page } from "@playwright/test";
import { openAs, withCouple, withNestA } from "../fixtures/nest-a13";
import {
  throwawayConfigured,
  throwawaySkipReason,
} from "../fixtures/throwaway-user";

// La scheda di un adulto (`/membri/<id>`, A13, #546), CA-38: axe a 390, 768 e
// 1280 px, con il foglio del ruolo e la conferma «Togliere Laura dal Nest?»
// aperti, vista da chi organizza, da chi partecipa e in coppia; aree di tocco
// a 390 px e fuoco nei dialoghi. Ogni test costruisce il suo Nest.

test.skip(!throwawayConfigured(), throwawaySkipReason);

const WIDTHS = [
  { width: 390, height: 844 },
  { width: 768, height: 1024 },
  { width: 1280, height: 800 },
] as const;

async function seriousViolations(page: Page) {
  const results = await new AxeBuilder({ page }).analyze();
  return results.violations.filter((v) =>
    ["serious", "critical"].includes(v.impact ?? ""),
  );
}

async function duplicateIds(page: Page) {
  return page.evaluate(() => {
    const seen = new Map<string, number>();
    for (const el of document.querySelectorAll("[id]")) {
      seen.set(el.id, (seen.get(el.id) ?? 0) + 1);
    }
    return [...seen].filter(([, n]) => n > 1).map(([id]) => id);
  });
}

type Target = { name: string; width: number; height: number };

/** Interactive elements smaller than 44x44 once the invisible ::before area is counted. */
async function smallTargets(page: Page, root?: string): Promise<Target[]> {
  return page.evaluate((rootSelector) => {
    const scope = rootSelector
      ? document.querySelector(rootSelector)
      : document;
    if (!scope) return [];
    const sel =
      'a[href], button, input:not([type="hidden"]), select, textarea, [role="button"], [role="switch"], [role="checkbox"], [role="radio"]';
    const out: { name: string; width: number; height: number }[] = [];
    for (const el of scope.querySelectorAll<HTMLElement>(sel)) {
      const rect = el.getBoundingClientRect();
      if (rect.width === 0 || rect.height === 0) continue;
      if (el.closest(".visivamente-nascosto, .vai-al-contenuto")) continue;
      const before = getComputedStyle(el, "::before");
      const width = Math.max(rect.width, parseFloat(before.width) || 0);
      const height = Math.max(rect.height, parseFloat(before.height) || 0);
      if (width < 43.5 || height < 43.5) {
        out.push({
          name: (el.getAttribute("aria-label") || el.textContent || el.tagName)
            .trim()
            .slice(0, 40),
          width: Math.round(width),
          height: Math.round(height),
        });
      }
    }
    return out;
  }, root);
}

const path = (id: string | undefined) => `/membri/${id}`;

test.describe("scheda adulto: accessibilità", () => {
  for (const size of WIDTHS) {
    test(`CA-38: la scheda di Laura, vista da Marco, a ${size.width} px non ha violazioni né id doppi`, async ({
      page,
      baseURL,
    }, info) => {
      test.skip(info.project.name !== "mobile", "Si prova una volta");
      await page.setViewportSize(size);
      await withNestA(async (nest) => {
        await openAs(
          page,
          nest.marco,
          baseURL,
          path(nest.ids["Laura"]),
          "Laura",
        );
        await expect(
          page.getByRole("button", { name: "Togli Laura", exact: true }),
        ).toBeVisible();
        expect(await seriousViolations(page)).toEqual([]);
        expect(await duplicateIds(page)).toEqual([]);
      });
    });
  }

  test("CA-38: la scheda di Marco vista da Laura non ha violazioni", async ({
    page,
    baseURL,
  }) => {
    await withNestA(async (nest) => {
      await openAs(
        page,
        nest.laura!,
        baseURL,
        path(nest.ids["Marco"]),
        "Marco",
      );
      expect(await seriousViolations(page)).toEqual([]);
      expect(await duplicateIds(page)).toEqual([]);
    });
  });

  test("CA-38: la scheda di Luca vista da Anna, in coppia, non ha violazioni", async ({
    page,
    baseURL,
  }) => {
    await withCouple(async (nest) => {
      await openAs(page, nest.anna, baseURL, path(nest.ids["Luca"]), "Luca");
      expect(await seriousViolations(page)).toEqual([]);
      expect(await duplicateIds(page)).toEqual([]);
    });
  });

  test("CA-38: il foglio «Ruolo di Laura» non ha violazioni e tiene il fuoco dentro", async ({
    page,
    baseURL,
  }) => {
    await withNestA(async (nest) => {
      await openAs(page, nest.marco, baseURL, path(nest.ids["Laura"]), "Laura");
      await page.getByRole("button", { name: /^Cambia/ }).click();
      const sheet = page.getByRole("dialog", { name: "Ruolo di Laura" });
      await expect(sheet).toBeVisible();
      await expect(sheet).toHaveAttribute("aria-modal", "true");
      for (let i = 0; i < 8; i++) {
        await page.keyboard.press("Tab");
        expect(
          await page.evaluate(
            () => !!document.activeElement?.closest('[role="dialog"]'),
          ),
          `Tab ${i + 1} fuori dal foglio`,
        ).toBe(true);
      }
      expect(await seriousViolations(page)).toEqual([]);
      expect(await duplicateIds(page)).toEqual([]);
      await page.keyboard.press("Escape");
      await expect(sheet).toBeHidden();
      await expect(page.getByRole("button", { name: /^Cambia/ })).toBeFocused();
    });
  });

  test("CA-38: la conferma «Togliere Laura dal Nest?» non ha violazioni e Esc restituisce il fuoco", async ({
    page,
    baseURL,
  }) => {
    await withNestA(async (nest) => {
      await openAs(page, nest.marco, baseURL, path(nest.ids["Laura"]), "Laura");
      const trigger = page.getByRole("button", {
        name: "Togli Laura",
        exact: true,
      });
      await trigger.click();
      const confirm = page.getByRole("alertdialog", {
        name: "Togliere Laura dal Nest?",
      });
      await expect(confirm).toBeVisible();
      expect(await seriousViolations(page)).toEqual([]);
      expect(await duplicateIds(page)).toEqual([]);
      await page.keyboard.press("Escape");
      await expect(confirm).toBeHidden();
      await expect(trigger).toBeFocused();
    });
  });

  test("scheda: aree di tocco di almeno 44 px (390 px)", async ({
    page,
    baseURL,
  }, info) => {
    test.skip(info.project.name !== "mobile", "Area di tocco: solo a 390 px");
    await withNestA(async (nest) => {
      await openAs(page, nest.marco, baseURL, path(nest.ids["Laura"]), "Laura");
      expect(await smallTargets(page)).toEqual([]);
    });
  });
});
