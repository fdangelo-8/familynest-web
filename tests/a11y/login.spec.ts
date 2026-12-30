import AxeBuilder from "@axe-core/playwright";
import { expect, test, type Page } from "@playwright/test";
import { pointsOutsideTouchArea } from "../fixtures/area-tocco";
import { skipEntrance } from "../fixtures/entrata-accesso";

// Accessibility of the public sign-in screens (#11), at 390 and 1280 px (the
// two projects): axe on every state, one visible h1, focus order and visible
// focus ring, no keyboard trap, touch targets of at least 44 px on mobile.

test.use({
  locale: "it-IT",
  timezoneId: "Europe/Rome",
  // The stickers fade in: axe must not read half-transparent colors.
  reducedMotion: "reduce",
});

// On the phone the first visit of /accesso fades in even so (#1254): no test
// here is about the entrance, it counts as already seen (#1304).
test.beforeEach(({ page }) => skipEntrance(page));

async function expectNoBlocking(page: Page) {
  const results = await new AxeBuilder({ page }).analyze();
  expect(
    results.violations
      .filter((v) => ["serious", "critical"].includes(v.impact ?? ""))
      .map((v) => ({ id: v.id, nodes: v.nodes.map((n) => n.target) })),
  ).toEqual([]);
}

async function expectOneH1(page: Page) {
  await expect(page.locator("h1:visible")).toHaveCount(1);
}

/** Name of the focused element, or "" when focus is on the page itself. */
function focusedName(page: Page) {
  return page.evaluate(() => {
    const el = document.activeElement as HTMLElement | null;
    if (!el || el === document.body) return "";
    const label =
      el.getAttribute("aria-label") ??
      (el instanceof HTMLInputElement
        ? (document.querySelector(`label[for="${el.id}"]`)?.textContent ?? "")
        : el.textContent);
    return (label ?? "").trim();
  });
}

function focusRingVisible(page: Page) {
  return page.evaluate(() => {
    const el = document.activeElement as HTMLElement | null;
    if (!el || el === document.body) return false;
    const s = getComputedStyle(el);
    return (
      (s.outlineStyle !== "none" && parseFloat(s.outlineWidth) > 0) ||
      s.boxShadow !== "none"
    );
  });
}

/**
 * Presses Tab until focus leaves the page content or comes back to a stop
 * already seen (no trap). Every stop must show a focus ring.
 */
async function tabOrder(page: Page, max = 12, allowRepeats = false) {
  const stops: string[] = [];
  for (let i = 0; i < max; i += 1) {
    await page.keyboard.press("Tab");
    const name = await focusedName(page);
    if (!name || (!allowRepeats && stops.includes(name))) break;
    stops.push(name);
    expect(await focusRingVisible(page), `anello di focus su «${name}»`).toBe(
      true,
    );
  }
  return stops;
}

// Hydration may not be over when the page is first interactive: retry until
// the step has taken effect.
async function until(step: () => Promise<void>) {
  await expect(step).toPass({ timeout: 15_000 });
}

test.describe("/accesso", () => {
  test("stato normale: axe, un solo h1, ordine del focus", async ({
    page,
  }, info) => {
    await page.goto("/accesso");
    await expect(page.locator("html[data-entrata]")).toHaveCount(0);
    await expectOneH1(page);
    await expectNoBlocking(page);
    if (info.project.name === "mobile") {
      // Nothing has the focus on arrival on the phone (#461). The fourth stop
      // is the tick «Questo telefono non è solo mio».
      const order = await tabOrder(page, 13);
      expect(order.slice(0, 3)).toEqual([
        "La tua mail",
        "Password",
        "Mostra la password",
      ]);
      expect(order[3]).toContain("Questo telefono non è solo mio");
      expect(order.slice(4)).toEqual([
        "Password dimenticata?",
        "Entra",
        "Continua con Apple",
        "Continua con Google",
        "Crea un account",
        "Apri il link che ti hanno mandato",
        "Termini d'uso",
        "Informativa sulla privacy",
      ]);
    } else {
      const order = await tabOrder(page);
      // On the computer the mail field has the focus on arrival.
      expect(order).toEqual([
        "Password",
        "Mostra la password",
        "Password dimenticata?",
        "Entra",
        "Continua con Apple",
        "Continua con Google",
        "Termini d'uso",
        "Informativa sulla privacy",
        "Creane uno",
      ]);
    }
  });

  test("stato di errore: axe, avviso annunciato, Riprova per primo", async ({
    page,
  }) => {
    await page.goto("/accesso?errore=apple");
    await expectOneH1(page);
    const alert = page.locator(".avviso--errore:visible");
    await expect(alert).toHaveAttribute("role", "alert");
    await expect(alert).toContainText(
      "Accesso con Apple non riuscito. Controlla la connessione e riprova.",
    );
    await expectNoBlocking(page);
    // The alert receives the focus on arrival; from there the order goes on.
    await expect(alert).toBeFocused();
    const order = await tabOrder(page, 20);
    // The notice is at the top of the sheet: the form follows it.
    expect(order.slice(0, 4)).toEqual([
      "Riprova",
      "La tua mail",
      "Password",
      "Mostra la password",
    ]);
    const providers = order.indexOf("Continua con Apple");
    expect(order[providers - 1]).toBe("Entra");
    expect(order[providers + 1]).toBe("Continua con Google");
    expect(order).toContain("Informativa sulla privacy");
  });

  test("stato di caricamento: axe con il bottone occupato", async ({
    page,
  }) => {
    // 204: the browser stays on the page, so the loading state stays too.
    await page.route("**/auth/v1/authorize**", (route) =>
      route.fulfill({ status: 204 }),
    );
    await page.goto("/accesso");
    await expect(page.locator("html[data-entrata]")).toHaveCount(0);
    // While the browser is being sent to the provider locators wait for that
    // navigation: the clicks and the state go straight through the DOM.
    const state = () =>
      page.evaluate(() => {
        const button = [
          ...document.querySelectorAll<HTMLButtonElement>("main button"),
        ].find(
          (b) => b.offsetParent !== null && /Google/.test(b.textContent ?? ""),
        );
        button?.click();
        return {
          text: (button?.textContent ?? "").trim(),
          busy: button?.getAttribute("aria-busy"),
        };
      });
    // Not hydrated yet: the first clicks do nothing, so retry.
    await until(async () => {
      expect(await state()).toEqual({
        text: "Accesso con Google in corso",
        busy: "true",
      });
    });
    await expectNoBlocking(page);
  });
});

// The links of the approved texts (#147), in reading order.
const PRIVACY_LINK = "Informativa sulla privacy";
const GARANTE_LINK = "Garante per la protezione dei dati personali";
for (const [route, h1, links] of [
  [
    "/termini",
    "Termini d'uso",
    [PRIVACY_LINK, PRIVACY_LINK, "account.apple.com", PRIVACY_LINK],
  ],
  [
    "/privacy",
    "Informativa sulla privacy",
    [
      "Termini d'uso",
      "Chi è il titolare",
      GARANTE_LINK,
      "account.apple.com",
      "Norme sui dati utente dei servizi API di Google",
      GARANTE_LINK,
      "account.apple.com",
    ],
  ],
] as const) {
  test.describe(route, () => {
    test("axe, un solo h1, ordine del focus", async ({ page }) => {
      await page.goto(route);
      await expectOneH1(page);
      await expect(page.locator("h1:visible")).toHaveText(h1);
      await expectNoBlocking(page);
      const expected = ["Torna all'accesso", ...links];
      expect(await tabOrder(page, expected.length, true)).toEqual(expected);
    });

    test("tema scuro: axe e fuoco visibile (CA-19)", async ({ page }) => {
      await page.emulateMedia({ colorScheme: "dark" });
      await page.goto(route);
      await expectOneH1(page);
      await expectNoBlocking(page);
      const expected = ["Torna all'accesso", ...links];
      expect(await tabOrder(page, expected.length, true)).toEqual(expected);
    });

    test("testo al 200%: va a capo, niente scorrimento laterale", async ({
      page,
    }) => {
      await page.goto(route);
      await expectOneH1(page);
      await page.addStyleTag({ content: "html { font-size: 200%; }" });
      const overflow = await page.evaluate(() => ({
        page:
          document.documentElement.scrollWidth -
          document.documentElement.clientWidth,
        elements: [...document.querySelectorAll("main *")].filter(
          (el) =>
            el.getBoundingClientRect().right >
            document.documentElement.clientWidth + 0.5,
        ).length,
      }));
      expect(overflow).toEqual({ page: 0, elements: 0 });
    });
  });
}

// The pages with the mail and password forms (#327) have controls whose touch
// area is wider than their box (selector, links): they are measured with
// elementFromPoint in tests/a11y/accesso-password.spec.ts.
test.describe("aree di tocco su mobile", () => {
  for (const route of [
    "/accesso",
    "/accesso?errore=google",
    "/accesso/link-scaduto",
    "/termini",
    "/privacy",
  ]) {
    test(`${route}: controlli di almeno 44 px`, async ({ page }, info) => {
      test.skip(info.project.name !== "mobile", "solo mobile");
      await page.goto(route);
      await expectOneH1(page);
      const small = await page.evaluate(() =>
        [
          ...document.querySelectorAll<HTMLElement>(
            "main a, main button, main input",
          ),
        ]
          .filter((el) => el.offsetParent !== null)
          // Links inside a sentence are exempt (WCAG 2.5.5 «in linea»).
          .filter(
            (el) =>
              !el.closest(
                "p.legale, p.riga-legale, p.t-nota, p.intestazione__sotto",
              ),
          )
          // Same for the links of the legal texts, also in their lists (#147).
          .filter((el) => !el.matches("p .legale__link, li .legale__link"))
          // The round tick is 26 px with a 44 px touch area (measured with
          // elementFromPoint in pezzi-accesso-888.spec.ts).
          .filter((el) => !el.classList.contains("tondo-spunta"))
          // The action of a notice is a 20 px link in the sentence with a
          // 44 px ::before (#1082): measured below with elementFromPoint.
          .filter((el) => !el.matches(".avviso__testo .btn-link"))
          .map((el) => {
            const r = el.getBoundingClientRect();
            return {
              name: (
                el.getAttribute("aria-label") ??
                el.textContent ??
                ""
              ).trim(),
              w: Math.round(r.width),
              h: Math.round(r.height),
            };
          })
          // «Indietro» is 40 px as in the mockup (widening is proposal 7 of #43).
          .filter((e) => e.name !== "Indietro")
          .filter((e) => e.w < 44 || e.h < 44),
      );
      expect(small).toEqual([]);

      const actions = page.locator("main .avviso__testo .btn-link:visible");
      // This route has a notice with «Riprova»: the check must not be empty.
      if (route === "/accesso?errore=google") {
        await expect(actions).toHaveCount(1);
      }
      for (const action of await actions.all()) {
        expect(await pointsOutsideTouchArea(action)).toEqual([]);
      }
    });
  }
});
