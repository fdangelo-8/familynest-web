import AxeBuilder from "@axe-core/playwright";
import { expect, test, type Locator, type Page } from "@playwright/test";
import { pageTitle } from "../../src/lib/brand";
import { toastOf } from "../fixtures/aggiungi";
import { hasTestUser } from "../fixtures/visual-login";
import { signInAsCached } from "../fixtures/visual-login-cached";
import {
  isPhone,
  openFailed,
  openFromCopy,
  openSlow,
} from "../visual/oggi-copia-helpers";

// Accessibility of Oggi drawn from the copy of the phone (A1d #1008,
// specification 534 grafica §10.5): axe on every state, one h1, the title of
// the document, names of the controls, keyboard order, focus visible, touch
// areas of 44 px and reduced motion, at 390 and 1280 px (projects).

test.use({
  locale: "it-IT",
  timezoneId: "Europe/Rome",
  reducedMotion: "reduce",
  // The page «Senza rete» is given by the service worker.
  serviceWorkers: "allow",
});

test.beforeEach(async ({ context, baseURL }) => {
  test.skip(!hasTestUser("A"), "TEST_USER_A_* non impostati");
  const signedIn = await signInAsCached(context, baseURL!, "A");
  test.skip(!signedIn, "utente di test A non ancora creato (#55)");
});

async function expectNoBlocking(page: Page) {
  const results = await new AxeBuilder({ page }).analyze();
  expect(
    results.violations.filter((v) =>
      ["serious", "critical"].includes(v.impact ?? ""),
    ),
  ).toEqual([]);
}

for (const dark of [false, true]) {
  test.describe(dark ? "tema scuro" : "tema chiaro", () => {
    test("senza rete su /oggi: axe, un h1, titolo e nomi", async ({
      page,
      context,
    }) => {
      await openFromCopy(page, context, { dark });
      await expectNoBlocking(page);
      await expect(page).toHaveTitle(pageTitle("Oggi"));
      await expect(page.getByRole("heading", { level: 1 })).toHaveCount(1);
      await expect(
        page.locator('a[aria-current="page"]').locator("visible=true"),
      ).toContainText("Oggi");
      await expect(
        page
          .getByRole("link", { name: "Notifiche", exact: true })
          .locator("visible=true"),
      ).toHaveCount(1);
      await expect(
        page.getByRole("status").filter({ hasText: "Senza rete." }),
      ).toBeVisible();
      // Reduced motion: nothing keeps moving.
      expect(
        await page.evaluate(
          () =>
            document
              .getAnimations()
              .filter((animation) => animation.playState === "running").length,
        ),
      ).toBe(0);
    });

    test("senza rete su un altro indirizzo: axe e titolo", async ({
      page,
      context,
    }) => {
      await openFromCopy(page, context, { dark, path: "/calendario" });
      await expectNoBlocking(page);
      await expect(page).toHaveTitle(pageTitle("Senza rete"));
      await expect(page.getByRole("heading", { level: 1 })).toHaveCount(1);
    });

    test("senza rete, toast della spunta: axe", async ({ page, context }) => {
      await openFromCopy(page, context, { dark });
      const box = page.getByRole("checkbox").first();
      await box.click();
      await expect(toastOf(page)).toContainText("Serve la rete");
      await expect(box).not.toBeChecked();
      await expectNoBlocking(page);
    });

    test("copia con la rete lenta: axe", async ({ page }) => {
      await openSlow(page, { dark });
      await expectNoBlocking(page);
      await page.unrouteAll({ behavior: "ignoreErrors" });
    });

    test("copia con la lettura fallita: axe", async ({ page }) => {
      await openFailed(page, { dark });
      await expectNoBlocking(page);
    });
  });
}

type Stop = { name: string; zone: string; ring: boolean };

/** Where Tab goes, from the start of the page until it leaves it or loops. */
async function tabStops(page: Page): Promise<Stop[]> {
  const stops: Stop[] = [];
  await page.evaluate(() => (document.activeElement as HTMLElement)?.blur?.());
  for (let i = 0; i < 80; i += 1) {
    await page.keyboard.press("Tab");
    const stop = await page.evaluate(() => {
      const element = document.activeElement as HTMLElement | null;
      if (!element || element === document.body) return null;
      if (element.dataset.seen) return null;
      element.dataset.seen = "1";
      const zones: [string, string][] = [
        [".barra-basso", "basso"],
        ["aside", "laterale"],
        ['[data-testid="testata"]', "testata"],
        [".riquadri-casa", "riquadri"],
      ];
      const style = getComputedStyle(element);
      return {
        name:
          element.getAttribute("aria-label") ??
          element.textContent?.trim() ??
          "",
        zone: zones.find(([s]) => element.closest(s))?.[1] ?? "",
        ring: style.outlineStyle !== "none" || style.boxShadow !== "none",
      };
    });
    if (!stop) break;
    stops.push(stop);
  }
  return stops;
}

const indexOfName = (stops: Stop[], name: RegExp) =>
  stops.findIndex((stop) => name.test(stop.name));

function expectInOrder(stops: Stop[], names: RegExp[]) {
  const found = names.map((name) => indexOfName(stops, name));
  expect(found, JSON.stringify(stops.map((s) => s.name))).not.toContain(-1);
  expect(found).toEqual([...found].sort((a, b) => a - b));
}

test("senza rete: ordine del fuoco, fuoco visibile, nessuna trappola", async ({
  page,
  context,
}) => {
  await openFromCopy(page, context);
  const stops = await tabStops(page);
  // Every stop shows where the focus is.
  expect(stops.filter((stop) => !stop.ring).map((stop) => stop.name)).toEqual(
    [],
  );
  if (isPhone(page)) {
    expectInOrder(stops, [
      /^Vai al contenuto/,
      /^Io$/,
      /^Cerca/,
      /^Notifiche/,
      /^Nuovo impegno/,
      /Palestra/,
      /Chiamare il commercialista/,
      /^Personalizza/,
      /^Calendario$/,
    ]);
    expect(stops.at(-1)!.zone).toBe("basso");
  } else {
    expectInOrder(stops, [
      /^Vai al contenuto/,
      /^Io$/,
      /^Oggi$/,
      /Il tuo Nest/,
      /^Cerca/,
      /^Notifiche/,
      /^Nuovo impegno/,
      /^Riprova/,
      /Palestra/,
      /Chiamare il commercialista/,
      /Scuola/,
      /^Apri il calendario/,
    ]);
  }
});

test("senza rete al computer: «Riprova» senza rete resta in linea", async ({
  page,
  context,
}) => {
  test.skip(isPhone(page), "solo computer");
  await openFromCopy(page, context);
  const retry = page.getByRole("button", { name: "Riprova", exact: true });
  await retry.focus();
  await page.keyboard.press("Enter");
  await expect(
    page.getByRole("status").filter({ hasText: "Ancora senza rete" }),
  ).toBeAttached();
  await expect(retry).toBeFocused();
  await expect(retry).not.toHaveAttribute("aria-disabled", "true");
});

/** A square of 44 px around the centre of the control answers to it. */
async function expectTouchArea(control: Locator) {
  await control.evaluate((element) =>
    element.scrollIntoView({ block: "center" }),
  );
  const misses = await control.evaluate((element) => {
    const r = element.getBoundingClientRect();
    const x = r.left + r.width / 2;
    const y = r.top + r.height / 2;
    return [
      [x - 21, y],
      [x + 21, y],
      [x, y - 21],
      [x, y + 21],
    ].filter(([px, py]) => {
      const hit = document.elementFromPoint(px!, py!);
      const label = element.closest("label");
      return !(
        hit &&
        (element === hit || element.contains(hit) || label?.contains(hit))
      );
    }).length;
  });
  expect(misses, await control.evaluate((e) => e.outerHTML.slice(0, 120))).toBe(
    0,
  );
}

test("senza rete sul telefono: aree di tocco di 44 px", async ({
  page,
  context,
}) => {
  test.skip(!isPhone(page), "solo telefono");
  await openFromCopy(page, context);
  const main = page.locator("main");
  for (const control of [
    page.getByRole("button", { name: "Io", exact: true }),
    page.getByRole("button", { name: "Nest", exact: true }),
    page.getByRole("link", { name: "Cerca" }),
    page.getByRole("link", { name: "Notifiche", exact: true }),
  ]) {
    await expectTouchArea(control.locator("visible=true").first());
  }
  await expectTouchArea(
    main.getByRole("link", { name: "Nuovo impegno" }).first(),
  );
  await expectTouchArea(main.getByRole("checkbox").first());
  await expectTouchArea(main.getByRole("link", { name: "Personalizza Oggi" }));
  const tabs = page.getByTestId("barra-basso").getByRole("link");
  await expect(tabs).toHaveCount(4);
  for (const link of await tabs.all()) await expectTouchArea(link);
});

test("senza rete: la lente cambia i dati della copia senza toast", async ({
  page,
  context,
}) => {
  await openFromCopy(page, context);
  const nest = page
    .getByRole("button", { name: "Nest", exact: true })
    .locator("visible=true");
  await nest.focus();
  await page.keyboard.press("Enter");
  await expect(nest).toHaveAttribute("aria-pressed", "true");
  await expect(nest).toBeFocused();
  await expect(toastOf(page)).toHaveCount(0);
  await expectNoBlocking(page);
});
