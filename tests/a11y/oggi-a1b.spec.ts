import {
  expect,
  expectAccessible,
  failReads,
  open,
  test,
} from "../fixtures/oggi";
import { pointsOutsideTouchArea } from "../fixtures/area-tocco";
import {
  seedHome,
  setLayout,
  tickTodo,
  tile,
  toastOf,
} from "../fixtures/oggi-a1b";

// Oggi A1b (#1001, CA-39): axe on the boxes of the house, the check with its
// message, a box «Solo il conto», «Personalizza Oggi» (normal, with the sheet
// open, with a row taken, error), at 390 and 1280 px (the two projects). The
// data is real (a throwaway Nest); the clock is stopped on Tuesday 15:52.
//
// Two groups stay red until the shared request #1023 is merged, and they say
// so by naming the control: the barred row (`.riquadro-casa__riga--fatta`,
// contrast of the dimmed text) and the links of the text of the rows (touch
// area under 44 px). No exclusion hides them.

test.use({ locale: "it-IT", timezoneId: "Europe/Rome" });

const PERSONALIZE = {
  lens: "io",
  path: "/oggi/personalizza",
  pause: false,
  settle: false,
} as const;

test.describe("axe", () => {
  test("Oggi con i riquadri della casa (lente «Io»)", async ({
    page,
    baseURL,
    casa,
  }) => {
    await seedHome(casa);
    await open(page, baseURL, casa, "Marco", { lens: "io" });
    await expect(tile(page, "Scadenze")).toBeVisible();
    await expectAccessible(page, "Oggi con i riquadri");
  });

  test("Oggi con i riquadri della casa (lente «Nest»)", async ({
    page,
    baseURL,
    casa,
  }) => {
    await seedHome(casa);
    await open(page, baseURL, casa, "Marco", { lens: "nest" });
    await expect(tile(page, "Da fare in casa")).toBeVisible();
    await expectAccessible(page, "Oggi con i riquadri, Nest");
  });

  test("Oggi con un riquadro «Solo il conto»", async ({
    page,
    baseURL,
    casa,
  }) => {
    await seedHome(casa);
    await setLayout(casa, "Marco", [
      { tile: "day", size: "expanded" },
      { tile: "my_things", size: "expanded" },
      { tile: "shopping", size: "expanded" },
      { tile: "deadlines", size: "count_only" },
    ]);
    await open(page, baseURL, casa, "Marco", { lens: "io" });
    await expect(tile(page, "Scadenze")).toContainText("Scadenze · 3");
    await expectAccessible(page, "Oggi con Scadenze solo il conto");
  });

  test("Oggi con una riga spuntata e il messaggio «Annulla»", async ({
    page,
    baseURL,
    casa,
  }) => {
    await seedHome(casa);
    await open(page, baseURL, casa, "Marco", { lens: "io" });
    await tickTodo(page).click();
    await expect(toastOf(page, "Fatto:")).toBeVisible();
    await expectAccessible(page, "riga spuntata");
  });

  test("«Personalizza Oggi»", async ({ page, baseURL, casa }) => {
    await seedHome(casa);
    await open(page, baseURL, casa, "Marco", PERSONALIZE);
    await expect(page.getByRole("region", { name: /^In Oggi/ })).toBeVisible();
    await expectAccessible(page, "Personalizza Oggi");
  });

  test("«Personalizza Oggi» con una riga presa", async ({
    page,
    baseURL,
    casa,
  }) => {
    await seedHome(casa);
    await open(page, baseURL, casa, "Marco", PERSONALIZE);
    await page
      .getByRole("button", { name: "Sposta Spesa", exact: true })
      .focus();
    await page.keyboard.press("Space");
    await expect(page.locator(".riga-personalizza--presa")).toHaveCount(1);
    await expectAccessible(page, "Personalizza con una riga presa");
    await page.keyboard.press("Escape");
  });

  test("«Personalizza Oggi» con il foglio di «Spesa» aperto", async ({
    page,
    baseURL,
    casa,
  }) => {
    await seedHome(casa);
    await open(page, baseURL, casa, "Marco", PERSONALIZE);
    await page
      .getByRole("button", { name: "Misura di Spesa: Esteso", exact: true })
      .click();
    await expect(page.getByRole("dialog")).toBeVisible();
    await expectAccessible(page, "foglio di Spesa");
  });

  test("«Personalizza Oggi» in errore", async ({ page, baseURL, casa }) => {
    await seedHome(casa);
    await failReads(page, ["**/rest/v1/rpc/get_today_layout*"]);
    await open(page, baseURL, casa, "Marco", PERSONALIZE);
    await expect(
      page.getByRole("link", { name: "Torna a Oggi", exact: true }),
    ).toBeVisible();
    await expectAccessible(page, "Personalizza in errore");
  });
});

test.describe("tastiera e tocco", () => {
  test("le maniglie e le misure sono raggiungibili con Tab e hanno un'area da 44 px", async ({
    page,
    baseURL,
    casa,
  }) => {
    await seedHome(casa);
    await open(page, baseURL, casa, "Marco", PERSONALIZE);
    for (const name of [
      "Sposta Le mie cose",
      "Misura di Le mie cose: Esteso",
    ]) {
      const control = page.getByRole("button", { name, exact: true });
      await control.focus();
      await expect(control).toBeFocused();
      expect(await pointsOutsideTouchArea(control), name).toEqual([]);
    }
  });

  test("ogni controllo dei riquadri ha l'area di tocco da 44 px (tondi, «+», «Altre», testi, scadenze, «Solo il conto»)", async ({
    page,
    baseURL,
    casa,
  }) => {
    await seedHome(casa);
    await setLayout(casa, "Marco", [
      { tile: "day", size: "expanded" },
      { tile: "my_things", size: "expanded" },
      { tile: "shopping", size: "expanded" },
      { tile: "deadlines", size: "expanded" },
    ]);
    await open(page, baseURL, casa, "Marco", { lens: "io" });
    await expect(tile(page, "Scadenze")).toBeVisible();
    const controls = page.locator("[data-tile] :is(a, button)");
    const count = await controls.count();
    expect(count).toBeGreaterThan(0);
    for (let i = 0; i < count; i++) {
      const control = controls.nth(i);
      const name = (
        (await control.getAttribute("aria-label")) ??
        (await control.innerText())
      )
        .replace(/\s+/g, " ")
        .trim();
      expect
        .soft(await pointsOutsideTouchArea(control), `area di «${name}»`)
        .toEqual([]);
    }
  });

  test("il riquadro «Solo il conto» ha l'area di tocco da 44 px", async ({
    page,
    baseURL,
    casa,
  }) => {
    await seedHome(casa);
    await setLayout(casa, "Marco", [
      { tile: "day", size: "expanded" },
      { tile: "my_things", size: "count_only" },
      { tile: "shopping", size: "count_only" },
      { tile: "deadlines", size: "count_only" },
    ]);
    await open(page, baseURL, casa, "Marco", { lens: "io" });
    await expect(tile(page, "Scadenze")).toBeVisible();
    const controls = page.locator("[data-tile] :is(a, button)");
    const count = await controls.count();
    expect(count).toBeGreaterThan(0);
    for (let i = 0; i < count; i++) {
      const control = controls.nth(i);
      const name = (await control.innerText()).replace(/\s+/g, " ").trim();
      expect
        .soft(await pointsOutsideTouchArea(control), `area di «${name}»`)
        .toEqual([]);
    }
  });
});
