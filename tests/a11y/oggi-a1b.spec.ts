import AxeBuilder from "@axe-core/playwright";
import {
  expect,
  expectAccessible,
  failReads,
  open,
  test,
} from "../fixtures/oggi";
import {
  seedHome,
  tickTodo,
  tile,
  toastOf,
  touchArea,
} from "../fixtures/oggi-a1b";

// Oggi A1b (#1001, CA-39): axe on the boxes of the house, the check with its
// message, «Personalizza Oggi» (normal, with the sheet open, error). The data
// is real (a throwaway Nest); the clock is stopped on Tuesday 15:52.

test.use({ locale: "it-IT", timezoneId: "Europe/Rome" });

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

  test("Oggi con una riga spuntata e il messaggio «Annulla»", async ({
    page,
    baseURL,
    casa,
  }) => {
    await seedHome(casa);
    await open(page, baseURL, casa, "Marco", { lens: "io" });
    await tickTodo(page).click();
    await expect(toastOf(page, "Fatto:")).toBeVisible();
    // The barred row is dimmed with `--opacity-passato` by the shared piece
    // (`.riquadro-casa__riga--fatta`, #1002): the contrast of that dimming is
    // not judged here, everything else on the page is (the toast included).
    await page.clock.resume();
    await expect
      .poll(
        async () =>
          (
            await new AxeBuilder({ page })
              .exclude(".riquadro-casa__riga--fatta")
              .analyze()
          ).violations
            .filter((v) => ["serious", "critical"].includes(v.impact ?? ""))
            .map((v) => v.id),
        { timeout: 10_000 },
      )
      .toEqual([]);
  });

  test("«Personalizza Oggi»", async ({ page, baseURL, casa }) => {
    await seedHome(casa);
    await open(page, baseURL, casa, "Marco", {
      lens: "io",
      path: "/oggi/personalizza",
      pause: false,
      settle: false,
    });
    await expect(page.getByRole("region", { name: /^In Oggi/ })).toBeVisible();
    await expectAccessible(page, "Personalizza Oggi");
  });

  test("«Personalizza Oggi» con il foglio di «Spesa» aperto", async ({
    page,
    baseURL,
    casa,
  }) => {
    await seedHome(casa);
    await open(page, baseURL, casa, "Marco", {
      lens: "io",
      path: "/oggi/personalizza",
      pause: false,
      settle: false,
    });
    await page
      .getByRole("button", { name: "Misura di Spesa: Esteso", exact: true })
      .click();
    await expect(page.getByRole("dialog")).toBeVisible();
    await expectAccessible(page, "foglio di Spesa");
  });

  test("«Personalizza Oggi» in errore", async ({ page, baseURL, casa }) => {
    await seedHome(casa);
    await failReads(page, ["**/rest/v1/rpc/get_today_layout*"]);
    await open(page, baseURL, casa, "Marco", {
      lens: "io",
      path: "/oggi/personalizza",
      pause: false,
      settle: false,
    });
    await expect(
      page.getByRole("link", { name: "Torna a Oggi", exact: true }),
    ).toBeVisible();
    await expectAccessible(page, "Personalizza in errore");
  });
});

test.describe("tastiera e tocco", () => {
  test("le maniglie e le misure sono raggiungibili con Tab e alte almeno 44 px", async ({
    page,
    baseURL,
    casa,
  }) => {
    await seedHome(casa);
    await open(page, baseURL, casa, "Marco", {
      lens: "io",
      path: "/oggi/personalizza",
      pause: false,
      settle: false,
    });
    for (const name of [
      "Sposta Le mie cose",
      "Misura di Le mie cose: Esteso",
    ]) {
      const control = page.getByRole("button", { name, exact: true });
      await control.focus();
      await expect(control).toBeFocused();
      const area = await touchArea(control);
      expect(area.width).toBeGreaterThanOrEqual(44);
      expect(area.height).toBeGreaterThanOrEqual(44);
    }
  });

  test("il tondo di una riga e il «+» di un riquadro hanno un'area di tocco da 44 px", async ({
    page,
    baseURL,
    casa,
  }) => {
    await seedHome(casa);
    await open(page, baseURL, casa, "Marco", { lens: "io" });
    for (const target of [
      tickTodo(page),
      page.getByRole("link", { name: "Aggiungi a Spesa", exact: true }),
      tile(page, "Spesa").getByRole("link", { name: "Altre 3 cose" }),
    ]) {
      const area = await touchArea(target);
      expect(area.width).toBeGreaterThanOrEqual(44);
      expect(area.height).toBeGreaterThanOrEqual(44);
    }
  });
});
