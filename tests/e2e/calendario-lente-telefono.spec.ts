import { createEvent } from "../fixtures/calendario";
import { expect, isMobileProject, test } from "../fixtures/casa";
import { TUE, open, reopen } from "../fixtures/giorno";
import { setPreferences } from "../fixtures/preferenze";

// A4 (#537, decision of 30/11) and A5 (#538, CA-31): the profile lens «Io»
// does not change the blocks of Giorno at any width (the page has its own
// filter of the people, «Tutti» at the start). Mese, on the phone, shows the
// whole Nest; from 900 px the lens of the profile still rules there (the
// sidebar has it). The value of the profile is not touched.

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
    if (isMobileProject()) {
      await reopen(page, "/calendario/mese?mese=2026-10");
      await expect(page.getByText("Cena di Paolo").first()).toBeVisible();
      await expect(page.getByText("impegni degli altri nascosti")).toHaveCount(
        0,
      );
    }
  });
});

// The threshold is 900 px (ARCHITETTURA §2): 899 is still the phone shape,
// 900 the first one with the sidebar and its lens.
for (const [width, phone] of [
  [899, true],
  [900, false],
] as const) {
  test.describe(`lente del profilo «Io» a ${width} px`, () => {
    test(`Giorno mostra tutto il Nest, Mese ${phone ? "pure" : "segue la lente del profilo"}`, async ({
      page,
      baseURL,
      bianchi,
    }) => {
      test.skip(isMobileProject(), "Larghezza scelta dal test, una sola volta");
      await page.setViewportSize({ width, height: 800 });
      await setPreferences(bianchi.users["Giulia"]!, { start_lens: "io" });
      await createEvent(bianchi, "Paolo", dinner());
      await open(page, baseURL, bianchi, { who: "Giulia" });
      await expect(
        page.getByRole("link", { name: /Cena di Paolo/ }).first(),
      ).toBeVisible();
      await reopen(page, "/calendario/mese?mese=2026-10");
      if (phone) {
        await expect(page.getByText("Cena di Paolo").first()).toBeVisible();
        await expect(
          page.getByText("impegni degli altri nascosti"),
        ).toHaveCount(0);
      } else {
        await expect(page.getByText("Cena di Paolo")).toHaveCount(0);
      }
    });
  });
}
