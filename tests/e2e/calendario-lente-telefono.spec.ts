import { createEvent } from "../fixtures/calendario";
import { expect, isMobileProject, test } from "../fixtures/casa";
import { TUE, headNames, open, region, reopen } from "../fixtures/giorno";
import { setPreferences } from "../fixtures/preferenze";

// A4 (#537, decision of 30/11): on the phone, until A5 and A6 bring their own
// control, Giorno and Mese show the whole Nest whatever lens the profile
// keeps. From 900 px nothing changes. The value of the profile is not touched.

test.use({ locale: "it-IT", timezoneId: "Europe/Rome" });

test.describe("lente del profilo «Io» sul telefono", () => {
  test("Giorno e Mese mostrano tutto il Nest sul telefono, non da 900 px", async ({
    page,
    baseURL,
    bianchi,
  }) => {
    await setPreferences(bianchi.users["Giulia"]!, { start_lens: "io" });
    await createEvent(bianchi, "Paolo", {
      title: "Cena di Paolo",
      day: TUE,
      from: "19:00",
      to: "20:00",
    });
    await open(page, baseURL, bianchi, { who: "Giulia" });
    if (isMobileProject()) {
      await expect(page.getByText("Cena di Paolo").first()).toBeVisible();
      await expect(page.getByText("impegno degli altri nascosto")).toHaveCount(
        0,
      );
      await reopen(page, "/calendario/mese?mese=2026-10");
      await expect(page.getByText("Cena di Paolo").first()).toBeVisible();
      await expect(page.getByText("impegni degli altri nascosti")).toHaveCount(
        0,
      );
      await expect(page.getByText("impegno degli altri nascosto")).toHaveCount(
        0,
      );
    } else {
      // Computer: the lens of the profile still rules (the sidebar has it).
      await expect(region(page)).toBeVisible();
      await expect(headNames(page)).toHaveText(["Tu"]);
    }
  });
});
