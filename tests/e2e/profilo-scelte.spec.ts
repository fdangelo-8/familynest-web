import { expect, test } from "../fixtures/casa";
import { NOW, eventDialogOf, eventsOf, openEvent } from "../fixtures/aggiungi";
import { chooseLens, lensButton } from "../fixtures/preferenze";
import {
  COLOR_NETWORK_ERROR,
  COLOR_SERVER_ERROR,
  COLOR_TAKEN_ERROR,
  NAME_EMPTY_ERROR,
  NAME_NETWORK_ERROR,
  NAME_SERVER_ERROR,
  adminClient,
  alertWith,
  breakWrites,
  colorOf,
  colorRadio,
  countRefreshes,
  dataAction,
  dataValue,
  h1,
  headAvatar,
  needsThrowaway,
  openColorSheet,
  openProfile,
  profileOf,
  sheetOf,
  waitHydrated,
  withMemberNest,
} from "../fixtures/profilo";

// «Il tuo profilo» (#38, A17 #550): the name and the colour, each in its sheet
// (CA-4 ... CA-10). Everything here writes, so it uses only throwaway users.
// The lens, the morning summary and the default visibility are no longer on
// this page (they moved to Impostazioni with A18, #551): only the effects of
// the saved values on Oggi and on Aggiungi stay here, with the values prepared
// in the database.

test.use({ locale: "it-IT", timezoneId: "Europe/Rome" });

const DAY_MS = 24 * 60 * 60 * 1000;

async function openNameSheet(page: import("@playwright/test").Page) {
  const action = dataAction(page, "Modifica Nome");
  await waitHydrated(action);
  await action.click();
  const sheet = sheetOf(page, "Il tuo nome");
  await expect(sheet).toBeVisible();
  return {
    sheet,
    field: sheet.getByRole("textbox", { name: "Nome", exact: true }),
    save: sheet.getByRole("button", { name: "Salva", exact: true }),
  };
}

// -------------------------------------------------------------------- nome

test.describe("nome", () => {
  test("CA-4: «Modifica Nome» apre il foglio con il fuoco nel campo e il valore attuale", async ({
    page,
    baseURL,
  }) => {
    needsThrowaway();
    await withMemberNest(async ({ user }) => {
      await user.signInContext(page.context(), baseURL as string);
      await openProfile(page);
      const { field } = await openNameSheet(page);
      await expect(field).toBeFocused();
      await expect(field).toHaveValue("Ilaria De Santis");
    });
  });

  test("CA-5: «  Ilaria Rossi  » si salva senza spazi, il foglio si chiude, h1 e riga cambiano e il nome nel Nest no", async ({
    page,
    baseURL,
  }) => {
    needsThrowaway();
    await withMemberNest(async ({ user }) => {
      await user.signInContext(page.context(), baseURL as string);
      await openProfile(page);
      const { sheet, field, save } = await openNameSheet(page);
      await field.fill("  Ilaria Rossi  ");
      await save.click();

      await expect(sheet).toBeHidden();
      await expect(h1(page)).toHaveText("Ilaria Rossi");
      await expect(dataValue(page, "Nome")).toHaveText("Ilaria Rossi");
      await expect
        .poll(async () => (await profileOf(user.id))?.display_name)
        .toBe("Ilaria Rossi");
      const member = await user.admin
        .from("household_members")
        .select("name")
        .eq("user_id", user.id)
        .single();
      expect(member.data?.name).toBe("Ilaria");
      // The focus goes back to the action that opened the sheet.
      await expect(dataAction(page, "Modifica Nome")).toBeFocused();
    });
  });

  test("CA-6: un nome vuoto o di soli spazi non parte: errore sotto il campo e aria-invalid", async ({
    page,
    baseURL,
  }) => {
    needsThrowaway();
    await withMemberNest(async ({ user }) => {
      await user.signInContext(page.context(), baseURL as string);
      await openProfile(page);
      let writes = 0;
      page.on("request", (request) => {
        if (
          request.method() === "PATCH" &&
          /\/rest\/v1\/profiles/.test(request.url())
        ) {
          writes += 1;
        }
      });
      const { sheet, field, save } = await openNameSheet(page);
      for (const value of ["", "   "]) {
        await field.fill(value);
        await save.click();
        await expect(sheet.getByText(NAME_EMPTY_ERROR)).toBeVisible();
        await expect(field).toHaveAttribute("aria-invalid", "true");
        await expect(field).toBeFocused();
      }
      expect(writes).toBe(0);
      expect((await profileOf(user.id))?.display_name).toBe("Ilaria De Santis");
    });
  });

  test("CA-7: il campo non accetta più di 100 caratteri", async ({
    page,
    baseURL,
  }) => {
    needsThrowaway();
    await withMemberNest(async ({ user }) => {
      await user.signInContext(page.context(), baseURL as string);
      await openProfile(page);
      const { field } = await openNameSheet(page);
      await field.fill("");
      await field.pressSequentially("x".repeat(101));
      await expect(field).toHaveValue("x".repeat(100));
    });
  });

  test("CA-8: se il salvataggio dà 500 il foglio resta aperto con il testo e l'avviso del server", async ({
    page,
    baseURL,
  }) => {
    needsThrowaway();
    await withMemberNest(async ({ user }) => {
      await user.signInContext(page.context(), baseURL as string);
      await breakWrites(page, "profiles", "server");
      await openProfile(page);
      const { sheet, field, save } = await openNameSheet(page);
      await field.fill("Ilaria Rossi");
      await save.click();
      await expect(alertWith(page, NAME_SERVER_ERROR)).toHaveText(
        NAME_SERVER_ERROR,
      );
      await expect(sheet).toBeVisible();
      await expect(field).toHaveValue("Ilaria Rossi");
      expect((await profileOf(user.id))?.display_name).toBe("Ilaria De Santis");
    });
  });

  test("CA-8: se il salvataggio non arriva (rete) l'avviso parla di connessione", async ({
    page,
    baseURL,
  }) => {
    needsThrowaway();
    await withMemberNest(async ({ user }) => {
      await user.signInContext(page.context(), baseURL as string);
      await breakWrites(page, "profiles", "network");
      await openProfile(page);
      const { sheet, field, save } = await openNameSheet(page);
      await field.fill("Ilaria Rossi");
      await save.click();
      await expect(alertWith(page, NAME_NETWORK_ERROR)).toHaveText(
        NAME_NETWORK_ERROR,
      );
      await expect(sheet).toBeVisible();
      await expect(h1(page)).toHaveText("Ilaria De Santis");
    });
  });

  test("Esc chiude il foglio senza cambiare niente", async ({
    page,
    baseURL,
  }) => {
    needsThrowaway();
    await withMemberNest(async ({ user }) => {
      await user.signInContext(page.context(), baseURL as string);
      await openProfile(page);
      const { sheet, field } = await openNameSheet(page);
      await field.fill("Altro nome");
      await page.keyboard.press("Escape");
      await expect(sheet).toBeHidden();
      await expect(h1(page)).toHaveText("Ilaria De Santis");
      expect((await profileOf(user.id))?.display_name).toBe("Ilaria De Santis");
    });
  });
});

// ------------------------------------------------------------------ colore

test.describe("colore", () => {
  test("CA-9: «Sabbia» si sceglie nel foglio, si salva, il foglio si chiude e la riga dice «Sabbia»", async ({
    page,
    baseURL,
  }) => {
    needsThrowaway();
    await withMemberNest(async ({ user }) => {
      await user.signInContext(page.context(), baseURL as string);
      await openProfile(page);
      const refreshes = countRefreshes(page);
      await expect(dataValue(page, "Colore")).toHaveText("Corallo");
      await expect(headAvatar(page)).toHaveClass(/membro-pomodoro/);

      await openColorSheet(page);
      await expect(colorRadio(page, "Corallo")).toHaveAttribute(
        "aria-checked",
        "true",
      );
      await waitHydrated(colorRadio(page, "Sabbia"));
      await colorRadio(page, "Sabbia").click();

      await expect(sheetOf(page, "Il tuo colore")).toBeHidden();
      await expect(dataValue(page, "Colore")).toHaveText("Sabbia");
      await expect(headAvatar(page)).toHaveClass(/membro-lampone/);
      await expect.poll(() => colorOf(user.id)).toBe("lampone");
      // router.refresh(): the frame reads the new colour.
      await expect.poll(refreshes).toBeGreaterThan(0);

      await page.reload();
      await expect(dataValue(page, "Colore")).toHaveText("Sabbia");
    });
  });

  test("le frecce spostano fuoco e scelta senza salvare né chiudere il foglio; Invio salva e chiude", async ({
    page,
    baseURL,
  }) => {
    needsThrowaway();
    await withMemberNest(async ({ user }) => {
      await user.signInContext(page.context(), baseURL as string);
      await openProfile(page);
      await openColorSheet(page);
      const radios = sheetOf(page, "Il tuo colore").getByRole("radio");
      const nextName = (await radios
        .nth(1)
        .getAttribute("aria-label")) as string;
      expect(nextName).toBeTruthy();
      expect(nextName).not.toMatch(/già usato/);

      await colorRadio(page, "Corallo").focus();
      await page.keyboard.press("ArrowRight");
      // The choice and the focus moved; nothing was saved, the sheet is open.
      const moved = radios.nth(1);
      await expect(moved).toBeFocused();
      await expect(moved).toHaveAttribute("aria-checked", "true");
      await expect(sheetOf(page, "Il tuo colore")).toBeVisible();
      expect(await colorOf(user.id)).toBe("pomodoro");
      await page.keyboard.press("ArrowRight");
      await page.keyboard.press("ArrowLeft");
      await expect(moved).toBeFocused();
      await expect(sheetOf(page, "Il tuo colore")).toBeVisible();
      expect(await colorOf(user.id)).toBe("pomodoro");

      await page.keyboard.press("Enter");
      await expect(sheetOf(page, "Il tuo colore")).toBeHidden();
      await expect.poll(() => colorOf(user.id)).toBe(nextName.toLowerCase());
    });
  });

  test("CA-10: se qualcuno prende il colore intanto il foglio resta aperto con l'avviso e quel colore si spegne", async ({
    page,
    baseURL,
  }) => {
    needsThrowaway();
    await withMemberNest(async ({ user, addPet }) => {
      await user.signInContext(page.context(), baseURL as string);
      await openProfile(page);
      await openColorSheet(page);
      await waitHydrated(colorRadio(page, "Azzurro"));
      await expect(colorRadio(page, "Azzurro")).toBeEnabled();

      // Meanwhile an animal with the colour «ceruleo» joins the Nest.
      await addPet("Fido", "ceruleo");

      await colorRadio(page, "Azzurro").click();
      await expect(alertWith(page, COLOR_TAKEN_ERROR)).toHaveText(
        COLOR_TAKEN_ERROR,
      );
      await expect(sheetOf(page, "Il tuo colore")).toBeVisible();
      await expect(colorRadio(page, "Corallo")).toHaveAttribute(
        "aria-checked",
        "true",
      );
      await expect(colorRadio(page, "Azzurro (già usato)")).toBeDisabled();
      expect(await colorOf(user.id)).toBe("pomodoro");
    });
  });

  test("se il salvataggio dà 500 resta il colore di prima e c'è l'avviso del server", async ({
    page,
    baseURL,
  }) => {
    needsThrowaway();
    await withMemberNest(async ({ user }) => {
      await user.signInContext(page.context(), baseURL as string);
      await breakWrites(page, "household_members", "server");
      await openProfile(page);
      const refreshes = countRefreshes(page);
      await openColorSheet(page);
      await waitHydrated(colorRadio(page, "Sabbia"));

      await colorRadio(page, "Sabbia").click();
      await expect(alertWith(page, COLOR_SERVER_ERROR)).toHaveText(
        COLOR_SERVER_ERROR,
      );
      await expect(colorRadio(page, "Corallo")).toHaveAttribute(
        "aria-checked",
        "true",
      );
      await expect(headAvatar(page)).toHaveClass(/membro-pomodoro/);
      expect(await colorOf(user.id)).toBe("pomodoro");
      // Nothing was saved: the page does not read again.
      expect(refreshes()).toBe(0);
    });
  });

  test("se il salvataggio non arriva (rete) il testo parla di connessione", async ({
    page,
    baseURL,
  }) => {
    needsThrowaway();
    await withMemberNest(async ({ user }) => {
      await user.signInContext(page.context(), baseURL as string);
      await breakWrites(page, "household_members", "network");
      await openProfile(page);
      await openColorSheet(page);
      await waitHydrated(colorRadio(page, "Sabbia"));

      await colorRadio(page, "Sabbia").click();
      await expect(alertWith(page, COLOR_NETWORK_ERROR)).toHaveText(
        COLOR_NETWORK_ERROR,
      );
      await expect(colorRadio(page, "Corallo")).toHaveAttribute(
        "aria-checked",
        "true",
      );
      expect(await colorOf(user.id)).toBe("pomodoro");
    });
  });
});

// ------------------------------------------- effetti fuori da questa pagina

test.describe("effetti su Oggi e su Aggiungi", () => {
  test("«All'apertura» = «Nest» salvato nel profilo apre Oggi sulla lente «Nest» alla prossima apertura", async ({
    page,
    baseURL,
    browser,
  }) => {
    needsThrowaway();
    await withMemberNest(async ({ user }) => {
      // Fixture: the value moved to Impostazioni (A18); here it is prepared
      // with the administrative key.
      const saved = await user.admin
        .from("profiles")
        .update({ start_lens: "nest" })
        .eq("id", user.id);
      expect(saved.error).toBeNull();
      await user.signInContext(page.context(), baseURL as string);

      const fresh = await browser.newContext({
        baseURL,
        viewport: page.viewportSize() ?? undefined,
      });
      try {
        await user.signInContext(fresh, baseURL as string);
        const oggi = await fresh.newPage();
        await oggi.goto("/oggi");
        await expect(lensButton(oggi, "Nest")).toHaveAttribute(
          "aria-pressed",
          "true",
        );
        // Touching «Io» holds after a reload in the same session.
        await chooseLens(oggi, "Io");
        await oggi.reload();
        await expect(lensButton(oggi, "Io")).toHaveAttribute(
          "aria-pressed",
          "true",
        );
      } finally {
        await fresh.close();
      }
    });
  });

  test("la visibilità predefinita salvata nel profilo vale in Aggiungi con la lente «Io», non con «Nest»", async ({
    page,
    baseURL,
    casa,
  }) => {
    const marco = casa.users["Marco"]!;
    await casa.signIn(page, baseURL, "Marco");
    // Fixture: the value moved to Impostazioni (A18); here it is prepared with
    // the administrative key.
    const saved = await adminClient()
      .from("profiles")
      .update({ default_event_visibility: "private" })
      .eq("id", marco.id);
    expect(saved.error).toBeNull();

    // Two different days, so the second event does not overlap the first
    const save = async (lens: "io" | "nest") => {
      const add = await page.context().newPage();
      const time = new Date(NOW.getTime() + (lens === "io" ? 0 : 2 * DAY_MS));
      await openEvent(add, baseURL, casa, "Marco", { lens, time });
      const sheet = eventDialogOf(add);
      await sheet.getByRole("textbox", { name: "Titolo" }).fill("Nuoto Sofia");
      await sheet.getByRole("button", { name: "Salva", exact: true }).click();
      await expect(sheet).toHaveCount(0);
      await add.close();
    };

    await save("io");
    await expect
      .poll(async () => (await eventsOf(casa)).map((r) => r.visibility))
      .toEqual(["busy"]);
    await save("nest");
    await expect
      .poll(async () => (await eventsOf(casa)).map((r) => r.visibility).sort())
      .toEqual(["busy", "household"]);
  });
});
