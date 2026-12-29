import { expect, test, type Page } from "@playwright/test";
import {
  giveLauraACalendar,
  openAs,
  withAlone,
  withCouple,
  withNestA,
} from "../fixtures/nest-a13";
import { holdNavigation } from "../fixtures/held-navigation";
import {
  throwawayConfigured,
  throwawaySkipReason,
} from "../fixtures/throwaway-user";

// A13 (#546): references of «Il tuo Nest» (/nest) and of the adult page
// (/membri/<id>) at 390 and 1280 px (projects mobile and desktop).
// States: full Nest (organizer), participant, expired and unsent invitation,
// only you, couple, no pets, loading, the invite sheet (open, empty name,
// sending sheet), the add sheet, the cancel dialog, the adult page (with the
// role sheet and the remove dialog) and the page seen by someone who only
// participates.
// Every test builds its own Nest with throwaway users. Ages are built from
// dates of birth far from a birthday, and the invitation days are written by
// the fixture as «yesterday 12:00», so the texts do not change from run to run.
// The page error of the whole page cannot be provoked from the browser (the
// read happens on the server): no reference.

test.use({
  locale: "it-IT",
  timezoneId: "Europe/Rome",
  reducedMotion: "reduce",
});

test.skip(!throwawayConfigured(), throwawaySkipReason);

test.beforeEach(async ({ page }) => {
  await page.clock.setFixedTime(new Date());
});

async function settle(page: Page) {
  await page.evaluate(() => document.fonts.ready);
  await page.waitForLoadState("load");
  await page.mouse.move(0, 0);
}

async function shoot(page: Page, name: string, fullPage = true) {
  await settle(page);
  await expect(page).toHaveScreenshot(name, { fullPage });
}

/** Opens the invite sheet from the control that exists at this width. */
async function openInvite(page: Page) {
  await page.getByRole("button", { name: "Invita una persona" }).click();
  const dialog = page
    .getByRole("dialog")
    .filter({ hasText: "Chi vuoi invitare?" });
  await expect(dialog).toBeVisible();
  return dialog;
}

test.describe("pagina /nest", () => {
  test("casa piena, chi organizza (Marco)", async ({ page, baseURL }) => {
    await withNestA(async (nest) => {
      await openAs(page, nest.marco, baseURL);
      await expect(
        page.getByRole("heading", { level: 2, name: "Persone 4" }),
      ).toBeVisible();
      await expect(page.getByText("Invito mandato ieri")).toBeVisible();
      await shoot(page, "nest-casa-piena.png");
    });
  });

  test("chi partecipa (Laura)", async ({ page, baseURL }) => {
    await withNestA(async (nest) => {
      await openAs(page, nest.laura!, baseURL);
      await expect(
        page.getByText("Invito in attesa", { exact: true }),
      ).toBeVisible();
      await shoot(page, "nest-partecipa.png");
    });
  });

  test("invito scaduto", async ({ page, baseURL }) => {
    await withNestA(
      async (nest) => {
        await openAs(page, nest.marco, baseURL);
        await expect(page.getByText("Invito scaduto")).toBeVisible();
        await shoot(page, "nest-invito-scaduto.png");
      },
      { giorgia: "expired" },
    );
  });

  test("invito non ancora mandato", async ({ page, baseURL }) => {
    await withNestA(
      async (nest) => {
        await openAs(page, nest.marco, baseURL);
        // Scoped to the visible «In attesa» group (#981): while the page
        // streams, React keeps a hidden copy of the content (div#S:n[hidden])
        // next to the visible one; getByRole ignores hidden elements, so the
        // hidden copy's section is not matched. One invitation, one line.
        await expect(
          page
            .locator("section")
            .filter({
              has: page.getByRole("heading", { level: 2, name: "In attesa 1" }),
            })
            .getByText("Invito non ancora mandato", { exact: true }),
        ).toBeVisible();
        await shoot(page, "nest-invito-non-mandato.png");
      },
      { giorgia: "unsent" },
    );
  });

  test("senza animali", async ({ page, baseURL }) => {
    await withNestA(
      async (nest) => {
        await openAs(page, nest.marco, baseURL);
        await expect(page.getByText("Nessun animale, per ora.")).toBeVisible();
        await shoot(page, "nest-senza-animali.png");
      },
      { pets: false },
    );
  });

  test("solo tu (Elena)", async ({ page, baseURL }) => {
    await withAlone(async (elena) => {
      await openAs(page, elena, baseURL);
      await expect(
        page.getByText("Per ora ci sei solo tu").first(),
      ).toBeVisible();
      await shoot(page, "nest-solo-tu.png");
    });
  });

  test("in coppia (Anna)", async ({ page, baseURL }) => {
    await withCouple(async (nest) => {
      await openAs(page, nest.anna, baseURL);
      await expect(
        page.getByText(
          "In due siete alla pari: ognuno può cambiare le impostazioni.",
        ),
      ).toBeVisible();
      await shoot(page, "nest-in-coppia.png");
    });
  });

  test("caricamento", async ({ page, baseURL }) => {
    await withNestA(async (nest) => {
      await nest.marco.signInContext(page.context(), baseURL as string);
      const { release, clickWhenReady } = await holdNavigation(
        page,
        /\/nest\?_rsc=/,
      );
      await page.goto("/spazi");
      await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
      await page.evaluate(() => document.fonts.ready);
      // A15 (#548): with «Liste dei desideri» in Spazi, «Il tuo Nest» is in the
      // page on the phone and only in the sidebar on a computer.
      const nestLink =
        test.info().project.name === "mobile"
          ? page.getByRole("main").getByRole("link", { name: /^Il tuo Nest/ })
          : page
              .getByTestId("barra-laterale")
              .getByRole("link", { name: /Il tuo Nest/ });
      await clickWhenReady(nestLink);
      await expect(page.getByText("Caricamento in corso")).toBeAttached();
      await shoot(page, "nest-caricamento.png", false);
      release();
      await expect(
        page.getByRole("heading", { level: 2, name: "Persone 4" }),
      ).toBeVisible();
    });
  });
});

test.describe("invito e aggiunta", () => {
  test("foglio «Chi vuoi invitare?»", async ({ page, baseURL }) => {
    await withNestA(async (nest) => {
      await openAs(page, nest.marco, baseURL);
      await openInvite(page);
      await shoot(page, "invito-foglio.png", false);
    });
  });

  test("foglio «Chi vuoi invitare?», nome vuoto", async ({ page, baseURL }) => {
    await withNestA(async (nest) => {
      await openAs(page, nest.marco, baseURL);
      const dialog = await openInvite(page);
      await dialog.getByRole("button", { name: "Manda l'invito" }).click();
      await expect(
        dialog.getByText("Scrivi il nome per continuare."),
      ).toBeVisible();
      await shoot(page, "invito-nome-vuoto.png", false);
    });
  });

  test("foglio di invio «Manda l'invito a Nonna Rita»", async ({
    page,
    baseURL,
  }, info) => {
    test.skip(
      info.project.name !== "mobile",
      "su computer non ci sono WhatsApp e Messaggi",
    );
    await withNestA(async (nest) => {
      await openAs(page, nest.marco, baseURL);
      const dialog = await openInvite(page);
      await dialog
        .getByRole("textbox", { name: "Come si chiama" })
        .fill("Nonna Rita");
      await dialog.getByRole("button", { name: "Manda l'invito" }).click();
      await expect(
        page.getByRole("dialog", { name: "Manda l'invito a Nonna Rita" }),
      ).toBeVisible();
      await shoot(page, "invito-invio.png", false);
    });
  });

  test("foglio «Aggiungi un figlio o un animale» dal + di Animali", async ({
    page,
    baseURL,
  }) => {
    await withNestA(async (nest) => {
      await openAs(page, nest.marco, baseURL);
      await page
        .locator("section")
        .filter({
          has: page.getByRole("heading", { level: 2, name: /^Animali/ }),
        })
        .getByRole("button", { name: "Aggiungi un figlio o un animale" })
        .click();
      const dialog = page.getByRole("dialog", {
        name: "Aggiungi un figlio o un animale",
      });
      await expect(dialog).toBeVisible();
      await expect(
        dialog.getByRole("radio", { name: "Corallo, già di Marco" }),
      ).toBeDisabled();
      await shoot(page, "aggiungi-foglio.png", false);
      // The initials on the taken circles are small pieces (#955): one letter
      // can be under the 40 pixels of the whole page, so the group has its own.
      await expect(
        dialog.getByRole("radiogroup", { name: /colore/i }),
        // tolleranza: #957 una sola lettera vale circa 40 pixel
      ).toHaveScreenshot("aggiungi-colori.png", { maxDiffPixels: 10 });
    });
  });

  test("conferma «Annullare l'invito a Giorgia?»", async ({
    page,
    baseURL,
  }) => {
    await withNestA(async (nest) => {
      await openAs(page, nest.marco, baseURL);
      await page
        .getByRole("button", { name: "Annulla l'invito a Giorgia" })
        .click();
      await expect(page.getByRole("alertdialog")).toBeVisible();
      await shoot(page, "invito-annulla-conferma.png", false);
    });
  });

  test("Nest al completo, avviso al tocco di «Invita una persona»", async ({
    page,
    baseURL,
  }) => {
    await withNestA(
      async (nest) => {
        for (const [name, color] of [
          ["Ada", "ceruleo"],
          ["Bea", "lampone"],
          ["Cleo", "basilico"],
          ["Dina", "zafferano"],
          ["Eva", "cannella"],
        ] as const) {
          await nest.addDirect({ name, kind: "child", color });
        }
        await openAs(page, nest.marco, baseURL);
        await page
          .getByRole("button", { name: "Invita una persona" })
          .first()
          .click();
        await expect(
          page.getByText("Il Nest è al completo", { exact: false }),
        ).toBeVisible();
        await shoot(page, "nest-al-completo.png", false);
      },
      { pets: false },
    );
  });
});

test.describe("scheda adulto /membri/<id>", () => {
  test("Laura vista da Marco", async ({ page, baseURL }) => {
    await withNestA(async (nest) => {
      await giveLauraACalendar(nest);
      await openAs(
        page,
        nest.marco,
        baseURL,
        `/membri/${nest.ids["Laura"]}`,
        "Laura",
      );
      await expect(page.getByText("Con voi da")).toBeVisible();
      await shoot(page, "membro-adulto.png");
    });
  });

  test("foglio «Ruolo di Laura»", async ({ page, baseURL }) => {
    await withNestA(async (nest) => {
      await openAs(
        page,
        nest.marco,
        baseURL,
        `/membri/${nest.ids["Laura"]}`,
        "Laura",
      );
      await page.getByRole("button", { name: /^Cambia/ }).click();
      await expect(page.getByRole("dialog")).toBeVisible();
      await shoot(page, "membro-ruolo-foglio.png", false);
    });
  });

  test("dialogo «Togliere Laura dal Nest?»", async ({ page, baseURL }) => {
    await withNestA(async (nest) => {
      await openAs(
        page,
        nest.marco,
        baseURL,
        `/membri/${nest.ids["Laura"]}`,
        "Laura",
      );
      await page.getByRole("button", { name: "Togli Laura" }).click();
      await expect(page.getByRole("alertdialog")).toBeVisible();
      await shoot(page, "membro-dialogo-togli.png", false);
    });
  });

  test("Marco visto da Laura (senza «Cambia» né «Togli»)", async ({
    page,
    baseURL,
  }) => {
    await withNestA(async (nest) => {
      await openAs(
        page,
        nest.laura!,
        baseURL,
        `/membri/${nest.ids["Marco"]}`,
        "Marco",
      );
      await expect(page.getByRole("button", { name: /^Togli/ })).toHaveCount(0);
      await shoot(page, "membro-partecipa.png");
    });
  });

  test("caricamento", async ({ page, baseURL }) => {
    await withNestA(async (nest) => {
      await nest.marco.signInContext(page.context(), baseURL as string);
      const { release, clickWhenReady } = await holdNavigation(
        page,
        /\/membri\/[^?]+\?_rsc=/,
      );
      await page.goto("/nest");
      await expect(
        page.getByRole("heading", { level: 2, name: "Persone 4" }),
      ).toBeVisible();
      await page.evaluate(() => document.fonts.ready);
      await clickWhenReady(page.getByRole("link", { name: /^Laura/ }));
      await expect(page.getByText("Caricamento in corso")).toBeAttached();
      await shoot(page, "membro-caricamento.png", false);
      release();
      await expect(
        page.getByRole("heading", { level: 1, name: "Laura" }),
      ).toBeVisible();
    });
  });
});

test.describe("tema scuro", () => {
  test.use({ colorScheme: "dark" });

  test("casa piena, chi organizza (Marco)", async ({ page, baseURL }) => {
    await withNestA(async (nest) => {
      await openAs(page, nest.marco, baseURL);
      await expect(
        page.getByRole("heading", { level: 2, name: "Persone 4" }),
      ).toBeVisible();
      await expect(page.getByText("Invito mandato ieri")).toBeVisible();
      await shoot(page, "scuro-nest-casa-piena.png");
    });
  });

  test("foglio «Chi vuoi invitare?»", async ({ page, baseURL }) => {
    await withNestA(async (nest) => {
      await openAs(page, nest.marco, baseURL);
      await openInvite(page);
      await shoot(page, "scuro-invito-foglio.png", false);
    });
  });

  test("foglio «Aggiungi un figlio o un animale»", async ({
    page,
    baseURL,
  }) => {
    await withNestA(async (nest) => {
      await openAs(page, nest.marco, baseURL);
      await page
        .locator("section")
        .filter({
          has: page.getByRole("heading", { level: 2, name: /^Animali/ }),
        })
        .getByRole("button", { name: "Aggiungi un figlio o un animale" })
        .click();
      const dialog = page.getByRole("dialog", {
        name: "Aggiungi un figlio o un animale",
      });
      await expect(dialog).toBeVisible();
      await expect(
        dialog.getByRole("radio", { name: "Corallo, già di Marco" }),
      ).toBeDisabled();
      await shoot(page, "scuro-aggiungi-foglio.png", false);
    });
  });

  test("Laura vista da Marco", async ({ page, baseURL }) => {
    await withNestA(async (nest) => {
      await giveLauraACalendar(nest);
      await openAs(
        page,
        nest.marco,
        baseURL,
        `/membri/${nest.ids["Laura"]}`,
        "Laura",
      );
      await expect(page.getByText("Con voi da")).toBeVisible();
      await shoot(page, "scuro-membro-adulto.png");
    });
  });
});
