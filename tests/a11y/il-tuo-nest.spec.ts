import AxeBuilder from "@axe-core/playwright";
import { expect, test, type Page } from "@playwright/test";
import { openAs, withAlone, withCouple, withNestA } from "../fixtures/nest-a13";
import {
  throwawayConfigured,
  throwawaySkipReason,
} from "../fixtures/throwaway-user";

// «Il tuo Nest» (A13, #546), CA-38: axe su `/nest` a 390, 768 e 1280 px, in ogni
// stato (casa piena, solo tu, in coppia, chi partecipa, Nest al completo) e con
// aperti i fogli e i dialoghi; più aree di tocco, ordine e anello del fuoco,
// fuoco nei dialoghi. Ogni test costruisce il suo Nest con utenti usa e getta.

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

async function focusIsVisible(page: Page): Promise<boolean> {
  return page.evaluate(() => {
    const el = document.activeElement as HTMLElement | null;
    if (!el || el === document.body) return false;
    const cs = getComputedStyle(el);
    const outline =
      cs.outlineStyle !== "none" && parseFloat(cs.outlineWidth) > 0;
    const shadow = cs.boxShadow !== "none";
    const parent = el.parentElement ? getComputedStyle(el.parentElement) : null;
    return outline || shadow || (!!parent && parent.boxShadow !== "none");
  });
}

const insideDialog = (page: Page) =>
  page.evaluate(() => !!document.activeElement?.closest('[role="dialog"]'));

const phoneOnly = (name: string) =>
  test.skip(name !== "mobile", "Si prova una volta, il progetto stretto");

test.describe("Il tuo Nest: accessibilità", () => {
  for (const size of WIDTHS) {
    test(`CA-38: la pagina del Nest A a ${size.width} px non ha violazioni serious o critical né id doppi`, async ({
      page,
      baseURL,
    }, info) => {
      phoneOnly(info.project.name);
      await page.setViewportSize(size);
      await withNestA(async (nest) => {
        await openAs(page, nest.marco, baseURL);
        await expect(
          page.getByRole("heading", { level: 2, name: "Persone 4" }),
        ).toBeVisible();
        expect(await seriousViolations(page)).toEqual([]);
        expect(await duplicateIds(page)).toEqual([]);
      });
    });
  }

  test("CA-38: chi partecipa (Laura) vede la pagina senza violazioni, a 390 e a 1280 px", async ({
    page,
    baseURL,
  }) => {
    await withNestA(async (nest) => {
      await openAs(page, nest.laura!, baseURL);
      await expect(
        page.getByRole("heading", { level: 2, name: "Persone 4" }),
      ).toBeVisible();
      expect(await seriousViolations(page)).toEqual([]);
      expect(await duplicateIds(page)).toEqual([]);
    });
  });

  test("CA-38: «solo tu» senza violazioni, a 390 e a 1280 px", async ({
    page,
    baseURL,
  }) => {
    await withAlone(async (elena) => {
      await openAs(page, elena, baseURL);
      await expect(
        page.getByRole("heading", { name: "Per ora ci sei solo tu" }),
      ).toBeVisible();
      expect(await seriousViolations(page)).toEqual([]);
      expect(await duplicateIds(page)).toEqual([]);
    });
  });

  test("CA-38: «in coppia» senza violazioni, a 390 e a 1280 px", async ({
    page,
    baseURL,
  }) => {
    await withCouple(async (nest) => {
      await openAs(page, nest.anna, baseURL);
      await expect(
        page.getByRole("heading", { level: 2, name: "Persone 2" }),
      ).toBeVisible();
      expect(await seriousViolations(page)).toEqual([]);
      expect(await duplicateIds(page)).toEqual([]);
    });
  });

  test("CA-38: Nest al completo e senza animali, senza violazioni", async ({
    page,
    baseURL,
  }) => {
    await withNestA(
      async (nest) => {
        await nest.addDirect({ name: "Ada", kind: "child", color: "ceruleo" });
        await nest.addDirect({ name: "Bea", kind: "child", color: "lampone" });
        await nest.addDirect({
          name: "Cleo",
          kind: "child",
          color: "basilico",
        });
        await nest.addDirect({
          name: "Dina",
          kind: "child",
          color: "zafferano",
        });
        await nest.addDirect({ name: "Eva", kind: "child", color: "cannella" });
        await openAs(page, nest.marco, baseURL);
        await expect(
          page.getByRole("heading", { level: 2, name: "Animali", exact: true }),
        ).toBeVisible();
        expect(await seriousViolations(page)).toEqual([]);
        expect(await duplicateIds(page)).toEqual([]);
      },
      { pets: false },
    );
  });

  test("pagina: aree di tocco di almeno 44 px (390 px)", async ({
    page,
    baseURL,
  }, info) => {
    phoneOnly(info.project.name);
    await withNestA(async (nest) => {
      await openAs(page, nest.marco, baseURL);
      await expect(
        page.getByRole("heading", { level: 2, name: "Persone 4" }),
      ).toBeVisible();
      expect(await smallTargets(page)).toEqual([]);
    });
  });

  test("CA-38: il foglio «Chi vuoi invitare?» e il foglio di invio non hanno violazioni, hanno il fuoco dentro e aree di tocco da 44 px", async ({
    page,
    baseURL,
  }, info) => {
    phoneOnly(info.project.name);
    await withNestA(async (nest) => {
      await openAs(page, nest.marco, baseURL);
      await page.getByRole("button", { name: "Invita una persona" }).click();
      const dialog = page
        .getByRole("dialog")
        .filter({ hasText: "Chi vuoi invitare?" });
      await expect(dialog).toBeVisible();
      await expect(dialog).toHaveAttribute("aria-modal", "true");
      await expect.poll(() => insideDialog(page)).toBe(true);
      for (const input of await dialog.locator("input, textarea").all()) {
        const type = await input.getAttribute("type");
        if (type === "radio" || type === "hidden") continue;
        await expect(input).toHaveAccessibleName(/.+/);
      }
      expect(await smallTargets(page, '[role="dialog"]')).toEqual([]);
      expect(await seriousViolations(page)).toEqual([]);
      expect(await duplicateIds(page)).toEqual([]);

      // The error of the empty field is announced and takes the focus.
      await dialog.getByRole("button", { name: "Manda l'invito" }).click();
      const name = dialog.getByRole("textbox", { name: "Come si chiama" });
      await expect(name).toHaveAttribute("aria-invalid", "true");
      await expect(name).toHaveAttribute("aria-describedby", /.+/);
      await expect(name).toBeFocused();
      expect(await seriousViolations(page)).toEqual([]);

      await name.fill("Nonna Rita");
      await dialog.getByRole("button", { name: "Manda l'invito" }).click();
      const send = page.getByRole("dialog", {
        name: "Manda l'invito a Nonna Rita",
      });
      await expect(send).toBeVisible();
      await expect.poll(() => insideDialog(page)).toBe(true);
      expect(await smallTargets(page, '[role="dialog"]')).toEqual([]);
      expect(await seriousViolations(page)).toEqual([]);
      expect(await duplicateIds(page)).toEqual([]);
    });
  });

  test("CA-38: il foglio «Aggiungi un figlio o un animale» non ha violazioni, a 390 e a 1280 px", async ({
    page,
    baseURL,
  }) => {
    await withNestA(async (nest) => {
      await openAs(page, nest.marco, baseURL);
      await page
        .locator("section")
        .filter({
          has: page.getByRole("heading", { level: 2, name: /^Animali/ }),
        })
        .getByRole("button", { name: "Aggiungi un figlio o un animale" })
        .click();
      const dialog = page.getByRole("dialog", {
        name: "Aggiungi un figlio o un animale",
      });
      await expect(dialog).toBeVisible();
      await expect.poll(() => insideDialog(page)).toBe(true);
      expect(await seriousViolations(page)).toEqual([]);
      expect(await duplicateIds(page)).toEqual([]);
    });
  });

  test("CA-38: la conferma «Annullare l'invito a Giorgia?» non ha violazioni e il fuoco resta dentro", async ({
    page,
    baseURL,
  }) => {
    await withNestA(async (nest) => {
      await openAs(page, nest.marco, baseURL);
      await page
        .getByRole("button", { name: "Annulla l'invito a Giorgia" })
        .click();
      const confirm = page.getByRole("alertdialog");
      await expect(confirm).toBeVisible();
      await expect(confirm).toHaveAccessibleName(
        "Annullare l'invito a Giorgia?",
      );
      for (let i = 0; i < 6; i++) {
        await page.keyboard.press("Tab");
        expect(
          await page.evaluate(
            () => !!document.activeElement?.closest('[role="alertdialog"]'),
          ),
          `Tab ${i + 1} fuori dalla conferma`,
        ).toBe(true);
      }
      expect(await seriousViolations(page)).toEqual([]);
      expect(await duplicateIds(page)).toEqual([]);
    });
  });

  test("tastiera: ordine del fuoco, anello visibile e nessuna trappola", async ({
    page,
    baseURL,
  }, info) => {
    phoneOnly(info.project.name);
    await withNestA(async (nest) => {
      await openAs(page, nest.marco, baseURL);
      const stops: string[] = [];
      const seen = new Set<string>();
      for (let i = 0; i < 60; i++) {
        await page.keyboard.press("Tab");
        const stop = await page.evaluate(() => {
          const el = document.activeElement as HTMLElement | null;
          if (!el || el === document.body) return null;
          const r = el.getBoundingClientRect();
          const text = (el.getAttribute("aria-label") ?? el.textContent ?? "")
            .trim()
            .slice(0, 60);
          return {
            key: `${el.tagName}|${text}|${Math.round(r.x)}|${Math.round(r.y)}`,
            label: `${el.tagName.toLowerCase()}: ${text}`,
          };
        });
        if (!stop || seen.has(stop.key)) break;
        seen.add(stop.key);
        stops.push(stop.label);
        expect(
          await focusIsVisible(page),
          `anello assente su ${stop.label}`,
        ).toBe(true);
      }
      expect(stops[0]).toMatch(/Vai al contenuto/);
      const order = stops.join("|");
      // The + of «Persone» comes before the rows, the + of «Animali» after.
      expect(order).toContain("Invita una persona");
      expect(order.indexOf("Invita una persona")).toBeLessThan(
        order.indexOf("Aggiungi un figlio o un animale"),
      );
      expect(order.indexOf("Aggiungi un figlio o un animale")).toBeLessThan(
        order.indexOf("Impostazioni del Nest"),
      );
      expect(stops.length).toBeLessThan(60);
    });
  });

  test("tastiera: il foglio di invito trattiene il fuoco, Esc lo chiude e lo restituisce al +", async ({
    page,
    baseURL,
  }, info) => {
    phoneOnly(info.project.name);
    await withNestA(async (nest) => {
      await openAs(page, nest.marco, baseURL);
      const trigger = page.getByRole("button", { name: "Invita una persona" });
      await trigger.focus();
      await page.keyboard.press("Enter");
      const dialog = page
        .getByRole("dialog")
        .filter({ hasText: "Chi vuoi invitare?" });
      await expect(dialog).toBeVisible();
      for (let i = 0; i < 25; i++) {
        await page.keyboard.press("Tab");
        expect(await insideDialog(page), `Tab ${i + 1} fuori dal foglio`).toBe(
          true,
        );
        expect(await focusIsVisible(page)).toBe(true);
      }
      for (let i = 0; i < 25; i++) {
        await page.keyboard.press("Shift+Tab");
        expect(
          await insideDialog(page),
          `Maiusc+Tab ${i + 1} fuori dal foglio`,
        ).toBe(true);
      }
      await page.keyboard.press("Escape");
      await expect(dialog).toBeHidden();
      await expect(trigger).toBeFocused();
    });
  });
});
