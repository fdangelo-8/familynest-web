import {
  GOOGLE,
  at,
  expect,
  linkInBackground,
  needsFake,
  test,
  waitHydrated,
  withLinker,
  type Linker,
} from "../fixtures/calendari-collegati";
import { addDays, romeDay } from "../fixtures/casa";
import { buttonOf, detailPath } from "../fixtures/impegni";

// Impegno (#833), CA-4: an imported event that carries a repeat rule changes
// «Chi lo vede» only as a whole: the sheet has no «Solo alcune persone», the
// question «da questa volta in poi / tutto l'impegno» never appears and the
// save does not go through `update_event_visibility` (the function refuses the
// change from one time on). The Nest and its events are throwaway; the
// administrative key only prepares the repeat rule (the importer here gives
// single times), the change itself is made from the page with the session of U.

test.use({ locale: "it-IT", timezoneId: "Europe/Rome" });
test.describe.configure({ timeout: 120_000 });

const VISITA = "Visita in banca";

test.describe("impegno importato che si ripete", () => {
  test("#833 CA-4: nessuna domanda, «Chi lo vede» cambia per intero", async ({
    page,
    browser,
    baseURL,
  }) => {
    needsFake();
    await withLinker(baseURL, async (u: Linker) => {
      const day = addDays(romeDay(), 3);
      await u.prepare(GOOGLE);
      await linkInBackground(browser, u, "google");
      await u.setCalendar("Personale", { visibility: "busy" });
      await u.provide(GOOGLE, "personale", [
        {
          id: "visita",
          title: VISITA,
          startsAt: at(day, 10),
          endsAt: at(day, 11),
        },
      ]);
      await u.fake.sync(u.user.id);
      await u.waitForEvents(VISITA, 1);
      const id = (await u.events(VISITA))[0]!.id;

      // Preparation only: the event repeats every week for five weeks.
      const weekday = new Date(`${day}T12:00:00Z`).getUTCDay() || 7;
      const prepared = await u.user.admin
        .from("events")
        .update(
          {
            recurrence: "weekly",
            recurrence_weekdays: [weekday],
            recurrence_until: addDays(day, 28),
          },
          { count: "exact" },
        )
        .eq("id", id);
      expect(prepared.error).toBeNull();
      expect(prepared.count).toBe(1);

      const visibilityCalls: string[] = [];
      page.on("request", (request) => {
        if (/\/rest\/v1\/rpc\/update_event_visibility/.test(request.url())) {
          visibilityCalls.push(request.method());
        }
      });

      await u.signIn(page);
      await page.goto(detailPath(id, day));
      await waitHydrated(page.getByRole("heading", { level: 1 }));
      await expect(page.getByTestId("impegno-riga-ripete")).toBeVisible();

      await page.getByRole("button", { name: "Cambia chi lo vede" }).click();
      const sheet = page.getByRole("dialog", {
        name: "Chi lo vede",
        exact: true,
      });
      await expect(sheet).toBeVisible();
      // An imported event has no «Solo alcune persone».
      await expect(
        sheet.getByRole("radio", { name: "Solo alcune persone" }),
      ).toHaveCount(0);
      await sheet.getByRole("radio", { name: "Tutti in casa" }).click();
      await buttonOf(sheet, "Fatto").click();

      await expect(sheet).toBeHidden();
      await expect(
        page.getByRole("alertdialog", { name: /Salvare le modifiche/ }),
      ).toHaveCount(0);
      await expect(page.getByTestId("impegno-riga-chi-lo-vede")).toContainText(
        "Tutti in casa",
      );
      expect(visibilityCalls).toEqual([]);
      await expect
        .poll(async () => (await u.events(VISITA))[0]?.visibility)
        .toBe("household");
    });
  });
});
