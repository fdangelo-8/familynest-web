import { expect, test } from "../fixtures/casa";
import { eventDialogOf, eventsOf, openEvent } from "../fixtures/aggiungi";
import {
  lensButton,
  setPreferences,
  type DefaultVisibility,
} from "../fixtures/preferenze";

// Default visibility of a new event in the sheet «Nuovo impegno» (issue #231,
// A2 #535): with the lens «Io» «Tutti in casa» only if the profile says so,
// every other choice starts as «Solo io» (the others see «Occupato»); with the
// lens «Nest» it is always «Tutti in casa». When the preferences cannot be read
// the page starts from «Io» and «Solo io». Every test uses its own throwaway
// Nest; what is saved is read from the database.

test.use({ locale: "it-IT", timezoneId: "Europe/Rome" });

const ROW_LABELS = {
  household: "Tutti in casa",
  busy: "Solo io",
} as const;

/** Checks the summary of the row «Chi lo vede», writes a title and saves. */
async function saveWithLabel(
  page: Parameters<typeof eventDialogOf>[0],
  expected: string,
) {
  const dialog = eventDialogOf(page);
  await expect(
    dialog.getByRole("button", { name: /^Chi lo vede/ }),
  ).toContainText(expected);
  await dialog.getByRole("textbox", { name: "Titolo" }).fill("Nuoto Sofia");
  await dialog.getByRole("button", { name: "Salva", exact: true }).click();
  await expect(dialog).toHaveCount(0);
}

test.describe("visibilità predefinita in Aggiungi (#231)", () => {
  const cases: {
    id: string;
    lens: "io" | "nest";
    preference: DefaultVisibility;
    saved: "household" | "busy";
  }[] = [
    { id: "e", lens: "io", preference: "private", saved: "busy" },
    { id: "f", lens: "io", preference: "household", saved: "household" },
    { id: "f", lens: "io", preference: "busy", saved: "busy" },
    { id: "g", lens: "nest", preference: "private", saved: "household" },
    { id: "g", lens: "nest", preference: "busy", saved: "household" },
    { id: "g", lens: "nest", preference: "household", saved: "household" },
  ];

  for (const item of cases) {
    test(`${item.id}) lente «${item.lens === "io" ? "Io" : "Nest"}» e ${item.preference}: si vede «${ROW_LABELS[item.saved]}» e nel database si salva ${item.saved}`, async ({
      page,
      baseURL,
      casa,
    }) => {
      await setPreferences(casa.users["Marco"]!, {
        default_event_visibility: item.preference,
      });
      await openEvent(page, baseURL, casa, "Marco", { lens: item.lens });
      await saveWithLabel(page, ROW_LABELS[item.saved]);

      await expect
        .poll(async () => (await eventsOf(casa)).map((row) => row.visibility))
        .toEqual([item.saved]);
    });
  }

  test("h) se le preferenze non si leggono si parte da «Io» e «Solo io» (decisione della #231)", async ({
    page,
    baseURL,
    casa,
  }) => {
    // The frame reads the profile on the server, so the browser cannot make the
    // read fail: the row is removed, which the page reads as «not readable».
    const marco = casa.users["Marco"]!;
    await setPreferences(marco, {
      start_lens: "nest",
      default_event_visibility: "household",
    });
    const { error } = await marco.admin
      .from("profiles")
      .delete()
      .eq("id", marco.id);
    if (error) throw new Error("Profilo di prova non rimosso");

    await openEvent(page, baseURL, casa, "Marco", { lens: null });
    await expect(lensButton(page, "Io")).toHaveAttribute(
      "aria-pressed",
      "true",
    );
    await saveWithLabel(page, "Solo io");
    await expect
      .poll(async () => (await eventsOf(casa)).map((row) => row.visibility))
      .toEqual(["busy"]);
  });

  test("isolamento: la preferenza di un utente non vale per un altro Nest", async ({
    page,
    baseURL,
    casa,
    bianchi,
  }) => {
    await setPreferences(bianchi.users["Giulia"]!, {
      default_event_visibility: "household",
    });
    await openEvent(page, baseURL, casa, "Marco", { lens: "io" });
    await saveWithLabel(page, "Solo io");
    await expect
      .poll(async () => (await eventsOf(casa)).map((row) => row.visibility))
      .toEqual(["busy"]);
    expect(await eventsOf(bianchi)).toEqual([]);
  });
});
