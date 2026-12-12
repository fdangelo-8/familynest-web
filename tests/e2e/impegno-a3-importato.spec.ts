import {
  GOOGLE,
  at,
  expect,
  linkInBackground,
  needsFake,
  test,
  today,
  waitHydrated,
  withLinker,
  type Linker,
} from "../fixtures/calendari-collegati";
import {
  buttonOf,
  detailPath,
  editDialog,
  fieldOf,
  groupOf,
  openForm,
} from "../fixtures/impegni";

// Impegno (A3, #536), CA-20: un impegno importato di Marco (qui U) si apre, e
// con «Modifica» si cambia solo «Chi lo vede»; nel dettaglio non c'è
// «Elimina l'impegno». Fornitore finto, utente usa e getta, pulizia nel
// `finally` di `withLinker`.

test.use({ locale: "it-IT", timezoneId: "Europe/Rome" });
test.describe.configure({ timeout: 120_000 });

const VISITA = "Visita in banca";

test.describe("impegno importato", () => {
  test("CA-20: nel dettaglio non c'è «Elimina l'impegno» e in «Modifica» solo «Chi lo vede» si cambia", async ({
    page,
    browser,
    baseURL,
  }) => {
    needsFake();
    await withLinker(baseURL, async (u: Linker) => {
      await u.prepare(GOOGLE);
      await linkInBackground(browser, u, "google");
      await u.setCalendar("Personale", { visibility: "busy" });
      await u.provide(GOOGLE, "personale", [
        {
          id: "visita",
          title: VISITA,
          location: "Via Roma 1",
          startsAt: at(today(), 10),
          endsAt: at(today(), 11),
        },
      ]);
      await u.fake.sync(u.user.id);
      await u.waitForEvents(VISITA, 1);
      const id = (await u.events(VISITA))[0]!.id;

      await u.signIn(page);
      await page.goto(detailPath(id));
      await waitHydrated(page.getByRole("heading", { level: 1 }));
      const main = page.getByRole("main");
      await expect(main).toContainText(VISITA);
      await expect(main).toContainText("Google");
      // No way to delete it from here, and no rides to change.
      await expect(
        page.getByRole("button", { name: "Elimina l'impegno" }),
      ).toHaveCount(0);
      await expect(
        page.getByRole("button", { name: /^Cambia chi lo (porta|riprende)/ }),
      ).toHaveCount(0);

      const dialog = await openForm(page);
      for (const label of ["Titolo", "Giorno", "Dalle", "Alle", "Dove"]) {
        await expect(fieldOf(dialog, label)).toBeDisabled();
      }
      await expect(fieldOf(dialog, "Si ripete")).toBeDisabled();
      await expect(
        groupOf(dialog, "Chi lo vede").getByRole("button", {
          name: "Solo io",
          exact: true,
        }),
      ).toBeEnabled();
      await expect(buttonOf(dialog, "Elimina impegno")).toHaveCount(0);
      await expect(buttonOf(dialog, "Elimina l'impegno")).toHaveCount(0);
      await expect(dialog.getByRole("switch")).toHaveCount(0);
      await page.keyboard.press("Escape");
      await expect(editDialog(page)).toHaveCount(0);
    });
  });
});
