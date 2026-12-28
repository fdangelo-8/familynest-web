import { createEvent } from "../fixtures/calendario";
import { expect, isMobileProject, test } from "../fixtures/casa";
import { TUE, open, reopen } from "../fixtures/giorno";
import { setPreferences } from "../fixtures/preferenze";

// A4 (#537, decision of 30/11) and A5 (#538, CA-31): in the phone shape the
// profile lens «Io» does not change the blocks of Giorno (the page has its own
// filter of the people, «Tutti» at the start). From the computer shape on the
// lens chooses the view and «Io» shows only mine (A4c, #671). Mese (A6, #539)
// has no lens at any width: it shows the whole Nest and filters with the same
// «Chi vedi». The value of the profile is not touched.

test.use({ locale: "it-IT", timezoneId: "Europe/Rome" });

const dinner = (title = "Cena di Paolo") => ({
  title,
  day: TUE,
  from: "19:00",
  to: "20:00",
});

test.describe("lente del profilo «Io»", () => {
  test("Giorno mostra tutto il Nest, Mese sul telefono pure", async ({
    page,
    baseURL,
    bianchi,
  }) => {
    // The phone shape also on the desktop project (too low for the computer).
    if (!isMobileProject()) {
      await page.setViewportSize({ width: 1280, height: 599 });
    }
    await setPreferences(bianchi.users["Giulia"]!, { start_lens: "io" });
    await createEvent(bianchi, "Paolo", dinner());
    await open(page, baseURL, bianchi, { who: "Giulia" });
    await expect(
      page.getByRole("group", { name: "Chi vedi" }).getByRole("button", {
        name: "Tutti",
        pressed: true,
      }),
    ).toBeVisible();
    await expect(
      page.getByRole("link", { name: /Cena di Paolo/ }).first(),
    ).toBeVisible();
    await expect(page.getByText("impegno degli altri nascosto")).toHaveCount(0);
    await reopen(page, "/calendario/mese?mese=2026-10");
    await expect(page.getByText("Cena di Paolo").first()).toBeVisible();
    await expect(page.getByText("impegni degli altri nascosti")).toHaveCount(0);
  });
});

// The threshold is 900 px (ARCHITETTURA §2): 899 is still the phone shape,
// 900 the first one with the sidebar and its lens.
for (const width of [899, 900] as const) {
  test.describe(`lente del profilo «Io» a ${width} px`, () => {
    test("Giorno segue la lente solo da computer, Mese mostra tutto il Nest", async ({
      page,
      baseURL,
      bianchi,
    }) => {
      test.skip(isMobileProject(), "Larghezza scelta dal test, una sola volta");
      await page.setViewportSize({ width, height: 800 });
      await setPreferences(bianchi.users["Giulia"]!, { start_lens: "io" });
      await createEvent(bianchi, "Paolo", dinner());
      await open(page, baseURL, bianchi, { who: "Giulia" });
      if (width < 900) {
        await expect(
          page.getByRole("link", { name: /Cena di Paolo/ }).first(),
        ).toBeVisible();
      } else {
        // A4c: «Io» has one column, mine, without the dinner of Paolo.
        await expect(page.locator(".giorno-computer__testa")).toHaveCount(1);
        await expect(page.getByText("Cena di Paolo")).toHaveCount(0);
      }
      // A6 (#539): Mese has no lens at any width, it shows the whole Nest.
      await reopen(page, "/calendario/mese?mese=2026-10");
      await expect(page.getByText("Cena di Paolo").first()).toBeVisible();
      await expect(page.getByText("impegni degli altri nascosti")).toHaveCount(
        0,
      );
    });
  });
}
