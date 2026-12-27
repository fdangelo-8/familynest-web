import { expect, test, type Locator, type Page } from "@playwright/test";
import {
  FULL_MIA,
  SAVE_RPC,
  anyToast,
  closeSheet,
  NOT_FOUND,
  dataPartOfUrl,
  recordUrls,
  colorRadio,
  failRequests,
  field,
  h1,
  openChild,
  openSheet,
  profileSection,
  readProfile,
  rowsOf,
  saveButton,
  sheetOf,
  withAltraCasa,
  withFigli,
  writeProfile,
} from "../fixtures/figlio";
import { dateField } from "../fixtures/campi-data-ora";
import {
  throwawayConfigured,
  throwawaySkipReason,
} from "../fixtures/throwaway-user";

// «Modifica Sofia» (A14, #547): the sheet of the profile of a child. At 390 px
// «Modifica» is the written action of the phone header. Seeded users only
// read: every test builds its own throwaway Nest (Ugo organises, Vera does
// not; Mia, Nico, Fido) and deletes it.

// A stuck action fails with its own message, not with the timeout of the test.
test.use({
  locale: "it-IT",
  timezoneId: "Europe/Rome",
  actionTimeout: 10_000,
});

const only390 = () =>
  test.skip(
    test.info().project.name !== "mobile",
    "Criterio valido a 390 px (il «Modifica» del computer arriva con la riga della barra)",
  );
const needsThrowaway = () =>
  test.skip(!throwawayConfigured(), throwawaySkipReason);

const NOTES = "Per danza serve il body rosa.";

const nameField = (dialog: Locator) =>
  dialog.getByRole("textbox", { name: "Nome", exact: true }).first();
const notesField = (dialog: Locator) =>
  dialog.getByRole("textbox", { name: "Note", exact: true });
const scheduleButton = (dialog: Locator) => dialog.getByTestId("figlio-orario");
const scheduleSheet = (page: Page) => page.getByTestId("figlio-orario-foglio");

async function fullMia(ctx: Parameters<Parameters<typeof withFigli>[0]>[0]) {
  await writeProfile(ctx, ctx.mia, {
    ...FULL_MIA,
    notes: NOTES,
    sizesUpdatedBy: ctx.nest.members["Vera"]!,
  });
}

test.describe("apertura e campi", () => {
  test("CA-14, CA-19, CA-20: i valori di Mia, il fuoco sul nome, i colori degli altri spenti", async ({
    page,
    baseURL,
  }) => {
    only390();
    needsThrowaway();
    await withFigli(async (ctx) => {
      await fullMia(ctx);
      await openChild(page, baseURL, ctx, "Ugo", ctx.mia, "Mia");
      const dialog = await openSheet(page, "Mia");
      await expect(nameField(dialog)).toBeFocused();
      await expect(nameField(dialog)).toHaveValue("Mia");
      await expect(colorRadio(dialog, "Menta")).toHaveAttribute(
        "aria-checked",
        "true",
      );
      await expect(
        dialog.getByRole("button", {
          name: "Data di nascita, 14 dicembre 2016",
        }),
      ).toBeVisible();
      await expect(field(dialog, "Scuola")).toHaveValue("scuola Manzoni");
      await expect(field(dialog, "Classe")).toHaveValue("4ª B");
      await expect(scheduleButton(dialog)).toHaveAccessibleName(
        "Orario, 8:15–16:15",
      );
      await expect(field(dialog, "Vestiti")).toHaveValue("9–10");
      await expect(field(dialog, "Scarpe")).toHaveValue("33");
      await expect(notesField(dialog)).toHaveValue(NOTES);
      await expect(
        dialog.getByText(
          "Scrivi quello che serve a chi veste o accompagna Mia. Niente informazioni sanitarie: qui non servono.",
        ),
      ).toBeVisible();

      // The colours of the other members are off and cannot be chosen.
      for (const [name, owner] of [
        ["Corallo", "Ugo"],
        ["Sabbia", "Vera"],
        ["Blu", "Nico"],
      ] as const) {
        const radio = dialog.getByRole("radio", {
          name: new RegExp(`^${name}, già di ${owner}$`),
        });
        await expect(radio).toBeDisabled();
      }
    });
  });

  test("«Aggiungi le taglie» e «Aggiungi la scuola» aprono il foglio con il fuoco sul campo", async ({
    page,
    baseURL,
  }) => {
    only390();
    needsThrowaway();
    await withFigli(async (ctx) => {
      await openChild(page, baseURL, ctx, "Ugo", ctx.nico, "Nico");
      await page
        .getByRole("button", { name: "Aggiungi le taglie", exact: true })
        .click();
      const dialog = sheetOf(page, "Nico");
      await expect(dialog).toBeVisible();
      await expect(field(dialog, "Vestiti")).toBeFocused();
      await closeSheet(page, dialog);

      await page
        .getByRole("button", { name: "Aggiungi la scuola", exact: true })
        .click();
      await expect(field(sheetOf(page, "Nico"), "Scuola")).toBeFocused();
    });
  });

  test("CA-34: «Togli Mia dal Nest» c'è per chi organizza e non per gli altri", async ({
    page,
    baseURL,
  }) => {
    only390();
    needsThrowaway();
    await withFigli(async (ctx) => {
      await openChild(page, baseURL, ctx, "Vera", ctx.mia, "Mia");
      const dialog = await openSheet(page, "Mia");
      await expect(
        dialog.getByRole("button", { name: "Togli Mia dal Nest" }),
      ).toHaveCount(0);
      await closeSheet(page, dialog);

      await page.context().clearCookies();
      await openChild(page, baseURL, ctx, "Ugo", ctx.mia, "Mia");
      const admin = await openSheet(page, "Mia");
      await expect(
        admin.getByRole("button", { name: "Togli Mia dal Nest" }),
      ).toBeVisible();
    });
  });
});

test.describe("salvataggio", () => {
  test("CA-21, CA-23: scarpe e note cambiano, pigiama, nota dell'orario e telefono restano; Vera vede «da Ugo»", async ({
    page,
    baseURL,
  }) => {
    only390();
    needsThrowaway();
    await withFigli(async (ctx) => {
      await fullMia(ctx);
      const before = await readProfile(ctx, ctx.mia);
      await openChild(page, baseURL, ctx, "Ugo", ctx.mia, "Mia");
      const dialog = await openSheet(page, "Mia");
      await field(dialog, "Scarpe").fill("34");
      await notesField(dialog).fill("Porta la merenda");
      await saveButton(dialog).click();
      await expect(dialog).toBeHidden();
      await expect(anyToast(page)).toContainText("Modifiche salvate");

      expect(await rowsOf(profileSection(page, "Taglie"))).toEqual([
        "Vestiti 9–10",
        "Scarpe 34",
      ]);
      await expect(profileSection(page, "Note")).toContainText(
        "Porta la merenda",
      );
      await expect(profileSection(page, "Taglie")).toContainText(
        /Aggiornate a \S+ da te\./,
      );

      const after = await readProfile(ctx, ctx.mia);
      expect(after.row?.shoe_size).toBe("34");
      expect(after.row?.notes).toBe("Porta la merenda");
      expect(after.row?.pajama_size).toBe(before.row?.pajama_size);
      expect(after.row?.school_note).toBe(before.row?.school_note);
      expect(after.teachers).toEqual(before.teachers);

      await page.context().clearCookies();
      await openChild(page, baseURL, ctx, "Vera", ctx.mia, "Mia");
      await expect(profileSection(page, "Taglie")).toContainText(
        /Aggiornate a \S+ da Ugo\./,
      );
    });
  });

  test("CA-22: cambiando solo le note la riga delle taglie resta uguale", async ({
    page,
    baseURL,
  }) => {
    only390();
    needsThrowaway();
    await withFigli(async (ctx) => {
      await fullMia(ctx);
      await openChild(page, baseURL, ctx, "Ugo", ctx.mia, "Mia");
      const line = profileSection(page, "Taglie").locator(".figlio-aggiornate");
      await expect(line).toHaveText("Aggiornate a settembre da Vera.");
      const dialog = await openSheet(page, "Mia");
      await notesField(dialog).fill("Solo le note");
      await saveButton(dialog).click();
      await expect(dialog).toBeHidden();
      await expect(profileSection(page, "Note")).toContainText("Solo le note");
      await expect(line).toHaveText("Aggiornate a settembre da Vera.");
    });
  });

  test("CA-24: il nome vuoto dà l'errore, il foglio resta aperto e il database non cambia", async ({
    page,
    baseURL,
  }) => {
    only390();
    needsThrowaway();
    await withFigli(async (ctx) => {
      await fullMia(ctx);
      await openChild(page, baseURL, ctx, "Ugo", ctx.mia, "Mia");
      const dialog = await openSheet(page, "Mia");
      await nameField(dialog).fill("");
      await saveButton(dialog).click();
      await expect(
        dialog.getByText("Scrivi il nome per continuare."),
      ).toBeVisible();
      await expect(dialog).toBeVisible();
      await expect(nameField(dialog)).toBeFocused();
      expect((await readProfile(ctx, ctx.mia)).member.name).toBe("Mia");
    });
  });

  test("CA-27: i campi non accettano caratteri oltre il limite", async ({
    page,
    baseURL,
  }) => {
    only390();
    needsThrowaway();
    await withFigli(async (ctx) => {
      await openChild(page, baseURL, ctx, "Ugo", ctx.mia, "Mia");
      const dialog = await openSheet(page, "Mia");
      const cases: Array<[Locator, number]> = [
        [nameField(dialog), 40],
        [field(dialog, "Scuola"), 60],
        [field(dialog, "Classe"), 20],
        [field(dialog, "Scarpe"), 10],
        [notesField(dialog), 300],
      ];
      for (const [input, limit] of cases) {
        await input.fill("x".repeat(limit + 1));
        await expect(input).toHaveValue("x".repeat(limit));
      }
    });
  });

  test("CA-31, CA-32: tolgo Paola, aggiungo Giulia; alla quinta maestra «Aggiungi una maestra» sparisce", async ({
    page,
    baseURL,
  }) => {
    only390();
    needsThrowaway();
    await withFigli(async (ctx) => {
      await writeProfile(ctx, ctx.mia, {
        schoolClass: "4ª B",
        teachers: [
          { name: "Elena", subject: "italiano", phone: "039 234 5678" },
          { name: "Paola", subject: "matematica" },
        ],
      });
      const before = await readProfile(ctx, ctx.mia);
      await openChild(page, baseURL, ctx, "Ugo", ctx.mia, "Mia");
      const dialog = await openSheet(page, "Mia");
      await dialog
        .getByRole("button", { name: "Togli questa maestra, Paola" })
        .click();
      await expect(
        dialog.getByRole("button", { name: "Aggiungi una maestra" }),
      ).toBeFocused();
      await dialog
        .getByRole("button", { name: "Aggiungi una maestra" })
        .click();
      const names = dialog.getByRole("textbox", { name: "Nome", exact: true });
      await names.last().fill("Giulia");
      await dialog
        .getByRole("textbox", { name: "Materia", exact: true })
        .last()
        .fill("inglese");
      await saveButton(dialog).click();
      await expect(dialog).toBeHidden();
      expect(await rowsOf(profileSection(page, "Scuola"))).toContain(
        "Maestre Elena (italiano) e Giulia (inglese)",
      );

      // Elena keeps her phone and her id.
      const after = await readProfile(ctx, ctx.mia);
      const elena = after.teachers.find((teacher) => teacher.name === "Elena");
      expect(elena?.phone).toBe("039 234 5678");
      expect(elena?.id).toBe(
        before.teachers.find((teacher) => teacher.name === "Elena")?.id,
      );

      // Five teachers: the button is gone.
      const again = await openSheet(page, "Mia");
      for (const name of ["Anna", "Bruna", "Carla"]) {
        await again
          .getByRole("button", { name: "Aggiungi una maestra" })
          .click();
        await again
          .getByRole("textbox", { name: "Nome", exact: true })
          .last()
          .fill(name);
      }
      await expect(
        again.getByRole("button", { name: "Aggiungi una maestra" }),
      ).toHaveCount(0);
    });
  });

  test("CA-33: la X chiude senza salvare", async ({ page, baseURL }) => {
    only390();
    needsThrowaway();
    await withFigli(async (ctx) => {
      await fullMia(ctx);
      await openChild(page, baseURL, ctx, "Ugo", ctx.mia, "Mia");
      const dialog = await openSheet(page, "Mia");
      await field(dialog, "Scarpe").fill("40");
      await closeSheet(page, dialog);
      expect(await rowsOf(profileSection(page, "Taglie"))).toEqual([
        "Vestiti 9–10",
        "Scarpe 33",
      ]);
    });
  });

  test("CA-30: il salvataggio fallisce: avviso nel foglio, i valori restano scritti, il profilo non cambia", async ({
    page,
    baseURL,
  }) => {
    only390();
    needsThrowaway();
    await withFigli(async (ctx) => {
      await fullMia(ctx);
      await openChild(page, baseURL, ctx, "Ugo", ctx.mia, "Mia");
      const dialog = await openSheet(page, "Mia");
      await field(dialog, "Scarpe").fill("44");
      await failRequests(page, SAVE_RPC);
      await saveButton(dialog).click();
      await expect(
        dialog.getByText(
          "Non siamo riusciti a salvare per un problema nostro. Riprova tra qualche minuto.",
        ),
      ).toBeVisible();
      await expect(dialog).toBeVisible();
      await expect(field(dialog, "Scarpe")).toHaveValue("44");
      expect((await readProfile(ctx, ctx.mia)).row?.shoe_size).toBe("33");
    });
  });
});

test.describe("orario", () => {
  test("CA-25: l'uscita prima dell'entrata dà l'errore e il campo non cambia", async ({
    page,
    baseURL,
  }) => {
    only390();
    needsThrowaway();
    await withFigli(async (ctx) => {
      await fullMia(ctx);
      await openChild(page, baseURL, ctx, "Ugo", ctx.mia, "Mia");
      const dialog = await openSheet(page, "Mia");
      await scheduleButton(dialog).click();
      const sub = scheduleSheet(page);
      await expect(sub).toBeVisible();
      await field(sub, "Entra alle").fill("16:30");
      await field(sub, "Entra alle").press("Tab");
      await field(sub, "Esce alle").fill("8:30");
      await field(sub, "Esce alle").press("Tab");
      await sub.getByRole("button", { name: "Fatto", exact: true }).click();
      await expect(
        sub.getByText("L'uscita deve essere dopo l'entrata."),
      ).toBeVisible();
      await sub.getByRole("button", { name: "Indietro", exact: true }).click();
      await expect(sub).toBeHidden();
      await expect(scheduleButton(dialog)).toHaveAccessibleName(
        "Orario, 8:15–16:15",
      );
    });
  });

  test("§5: «Orario» è lo stesso dialogo con un altro contenuto: indietro torna alla modifica con il fuoco su «Orario», senza «Annulla»", async ({
    page,
    baseURL,
  }) => {
    needsThrowaway();
    await withFigli(async (ctx) => {
      await fullMia(ctx);
      await openChild(page, baseURL, ctx, "Ugo", ctx.mia, "Mia");
      const dialog = await openSheet(page, "Mia");
      await scheduleButton(dialog).click();
      const sub = scheduleSheet(page);
      await expect(sub).toBeVisible();
      // One dialog only, titled «Orario», with «Fatto» and no «Annulla».
      await expect(page.getByRole("dialog")).toHaveCount(1);
      await expect(sub.getByRole("heading", { name: "Orario" })).toBeVisible();
      await expect(
        sub.getByRole("button", { name: "Fatto", exact: true }),
      ).toBeVisible();
      await expect(sub.getByRole("button", { name: "Annulla" })).toHaveCount(0);
      await field(sub, "Entra alle").fill("9:00");
      await field(sub, "Entra alle").press("Tab");
      await field(sub, "Esce alle").fill("12:00");
      await field(sub, "Esce alle").press("Tab");
      // Back discards the change and gives the focus to «Orario».
      await sub.getByRole("button", { name: "Indietro", exact: true }).click();
      await expect(sub).toBeHidden();
      await expect(dialog).toBeVisible();
      await expect(scheduleButton(dialog)).toBeFocused();
      await expect(scheduleButton(dialog)).toHaveAccessibleName(
        "Orario, 8:15–16:15",
      );
    });
  });

  test("CA-26: «Togli l'orario» svuota giorni e nota dell'orario", async ({
    page,
    baseURL,
  }) => {
    only390();
    needsThrowaway();
    await withFigli(async (ctx) => {
      await fullMia(ctx);
      await openChild(page, baseURL, ctx, "Ugo", ctx.mia, "Mia");
      const dialog = await openSheet(page, "Mia");
      await scheduleButton(dialog).click();
      const sub = scheduleSheet(page);
      await sub.getByRole("button", { name: "Togli l'orario" }).click();
      await sub.getByRole("button", { name: "Fatto", exact: true }).click();
      await expect(sub).toBeHidden();
      await saveButton(dialog).click();
      await expect(dialog).toBeHidden();

      const labels = (await rowsOf(profileSection(page, "Scuola"))).join("|");
      expect(labels).not.toContain("Orario");
      const saved = await readProfile(ctx, ctx.mia);
      expect(saved.row?.school_days).toEqual([]);
      expect(saved.row?.school_note).toBeNull();
    });
  });
});

test.describe("togliere il figlio dal Nest", () => {
  test("CA-35: «Annulla» non cambia niente; «Togli Mia» porta a /nest con l'avviso e la pagina non c'è più", async ({
    page,
    baseURL,
  }) => {
    only390();
    needsThrowaway();
    await withFigli(async (ctx) => {
      await openChild(page, baseURL, ctx, "Ugo", ctx.mia, "Mia");
      const dialog = await openSheet(page, "Mia");
      await dialog.getByRole("button", { name: "Togli Mia dal Nest" }).click();
      const confirm = page.getByRole("alertdialog", {
        name: "Togliere Mia dal Nest?",
      });
      await expect(confirm).toBeVisible();
      await confirm.getByRole("button", { name: "Annulla" }).click();
      await expect(confirm).toBeHidden();
      await expect(dialog).toBeVisible();

      await dialog.getByRole("button", { name: "Togli Mia dal Nest" }).click();
      await page
        .getByRole("alertdialog", { name: "Togliere Mia dal Nest?" })
        .getByRole("button", { name: "Togli Mia" })
        .click();
      await expect(page).toHaveURL(/\/nest$/);
      await expect(anyToast(page)).toContainText("Mia non è più nel Nest.");
      await page.goto(`/figli/${ctx.mia}`);
      await expect(h1(page)).toHaveText(NOT_FOUND);
    });
  });
});

test.describe("data, colore, rete e privacy", () => {
  test("CA-28: il selettore della data di nascita non lascia scegliere domani", async ({
    page,
    baseURL,
  }) => {
    only390();
    needsThrowaway();
    await withFigli(async (ctx) => {
      await fullMia(ctx);
      await openChild(page, baseURL, ctx, "Ugo", ctx.mia, "Mia");
      const dialog = await openSheet(page, "Mia");
      await dateField(dialog, "Data di nascita").click();
      const calendar = page.getByTestId("calendario");
      const grid = calendar.getByRole("grid");
      await expect(grid).toBeVisible();
      // From December 2016 to October 2026 (the clock says 20 October 2026).
      for (let step = 0; step < 9; step += 1) {
        await page.keyboard.press("Shift+PageDown");
      }
      for (let step = 0; step < 10; step += 1) {
        await page.keyboard.press("PageDown");
      }
      const today = calendar.locator(
        '[role="gridcell"][data-day="2026-10-20"]',
      );
      const tomorrow = calendar.locator(
        '[role="gridcell"][data-day="2026-10-21"]',
      );
      await expect(today).toBeVisible();
      await expect(today).not.toHaveAttribute("aria-disabled", "true");
      await expect(tomorrow).toHaveAttribute("aria-disabled", "true");
      await expect(
        calendar.getByRole("button", { name: "Mese successivo" }),
      ).toHaveAttribute("aria-disabled", "true");
      await tomorrow.click({ force: true });
      // The calendar stays open and nothing is chosen.
      await expect(calendar).toBeVisible();
      await page.keyboard.press("Escape");
      await expect(
        dialog.getByRole("button", {
          name: "Data di nascita, 14 dicembre 2016",
        }),
      ).toBeVisible();
      expect((await readProfile(ctx, ctx.mia)).member.birth_date).toBe(
        "2016-12-14",
      );
    });
  });

  test("CA-29: un colore preso nel frattempo da un altro: il foglio resta aperto con l'avviso e i valori scritti", async ({
    page,
    baseURL,
  }) => {
    only390();
    needsThrowaway();
    await withFigli(async (ctx) => {
      await fullMia(ctx);
      await openChild(page, baseURL, ctx, "Ugo", ctx.mia, "Mia");
      const dialog = await openSheet(page, "Mia");
      await expect(colorRadio(dialog, "Rosa")).toBeEnabled();
      // Meanwhile somebody else takes «Rosa» (peonia), still shown as free.
      const taken = await ctx.admin
        .from("household_members")
        .update({ color: "peonia" })
        .eq("id", ctx.fido);
      expect(taken.error).toBeNull();
      await colorRadio(dialog, "Rosa").click();
      await field(dialog, "Scarpe").fill("44");
      await saveButton(dialog).click();
      await expect(
        dialog.getByText(
          "Questo colore l'ha appena preso qualcun altro: scegline un altro.",
        ),
      ).toBeVisible();
      await expect(dialog).toBeVisible();
      await expect(field(dialog, "Scarpe")).toHaveValue("44");
      await expect(nameField(dialog)).toHaveValue("Mia");
      const saved = await readProfile(ctx, ctx.mia);
      expect(saved.member.color).toBe("salvia");
      expect(saved.row?.shoe_size).toBe("33");
    });
  });

  test("CA-30: senza rete il salvataggio dice «Controlla la connessione», il foglio resta aperto e il profilo non cambia", async ({
    page,
    baseURL,
  }) => {
    only390();
    needsThrowaway();
    await withFigli(async (ctx) => {
      await fullMia(ctx);
      await openChild(page, baseURL, ctx, "Ugo", ctx.mia, "Mia");
      const dialog = await openSheet(page, "Mia");
      await field(dialog, "Scarpe").fill("44");
      await page.route(SAVE_RPC, async (route) => {
        if (route.request().method() === "OPTIONS") {
          await route.continue();
          return;
        }
        await route.abort("failed");
      });
      await saveButton(dialog).click();
      await expect(
        dialog.getByText(
          "Non siamo riusciti a salvare. Controlla la connessione e riprova.",
        ),
      ).toBeVisible();
      await expect(dialog).toBeVisible();
      await expect(field(dialog, "Scarpe")).toHaveValue("44");
      expect((await readProfile(ctx, ctx.mia)).row?.shoe_size).toBe("33");
    });
  });

  test("CA-36: togliere senza rete: il dialogo si chiude, c'è l'avviso e Mia è ancora nel Nest", async ({
    page,
    baseURL,
  }) => {
    only390();
    needsThrowaway();
    await withFigli(async (ctx) => {
      await openChild(page, baseURL, ctx, "Ugo", ctx.mia, "Mia");
      const dialog = await openSheet(page, "Mia");
      await page.route(/\/rest\/v1\/household_members/, async (route) => {
        if (route.request().method() === "DELETE") {
          await route.abort("failed");
          return;
        }
        await route.continue();
      });
      await dialog.getByRole("button", { name: "Togli Mia dal Nest" }).click();
      const confirm = page.getByRole("alertdialog", {
        name: "Togliere Mia dal Nest?",
      });
      await confirm.getByRole("button", { name: "Togli Mia" }).click();
      await expect(confirm).toBeHidden();
      await expect(
        page.getByText(
          "Non siamo riusciti a togliere Mia. Controlla la connessione e riprova.",
        ),
      ).toBeVisible();
      await expect(page).not.toHaveURL(/\/nest$/);
      expect((await readProfile(ctx, ctx.mia)).member.name).toBe("Mia");
    });
  });

  test("CA-38: salvando, nessun indirizzo e nessun log contiene nome, taglie o note", async ({
    page,
    baseURL,
  }) => {
    only390();
    needsThrowaway();
    await withFigli(async (ctx) => {
      await fullMia(ctx);
      const urls = recordUrls(page);
      const logs: string[] = [];
      page.on("console", (message) => logs.push(message.text()));
      page.on("pageerror", (error) => logs.push(error.message));
      await openChild(page, baseURL, ctx, "Ugo", ctx.mia, "Mia");
      const dialog = await openSheet(page, "Mia");
      await field(dialog, "Scarpe").fill("34");
      await notesField(dialog).fill("Porta la merenda");
      await saveButton(dialog).click();
      await expect(dialog).toBeHidden();
      await expect(anyToast(page)).toContainText("Modifiche salvate");
      await expect(profileSection(page, "Note")).toContainText(
        "Porta la merenda",
      );

      const secret = /\bMia\b|merenda|9[–-]10|\b34\b|body rosa|Manzoni/i;
      const seen = urls.flatMap((url) => dataPartOfUrl(url) ?? []);
      expect(seen.length).toBeGreaterThan(0);
      expect(seen.filter((part) => secret.test(part))).toEqual([]);
      expect(logs.filter((line) => secret.test(line))).toEqual([]);
    });
  });
});

test.describe("isolamento", () => {
  test("CA-37: un'altra casa chiama save_child_profile e riceve 42501", async () => {
    needsThrowaway();
    await withFigli(async (ctx) => {
      await fullMia(ctx);
      await withAltraCasa(async (altra) => {
        const vito = altra.nest.users["Vito"]!.client;
        const before = await readProfile(ctx, ctx.mia);
        const save = await vito.rpc("save_child_profile", {
          p_member_id: ctx.mia,
          p_name: "Intrusa",
          p_color: "peonia",
          p_teachers: [],
          p_notes: "Nota falsa",
        });
        expect(save.error?.code).toBe("42501");
        expect(await readProfile(ctx, ctx.mia)).toEqual(before);
      });
    });
  });
});
