import { expect, test, type Page } from "@playwright/test";
import { waitForAnimationsToEnd } from "../fixtures/animations";
import {
  throwawayConfigured,
  throwawaySkipReason,
  type ThrowawayUser,
} from "../fixtures/throwaway-user";
import {
  FIXED_NOW,
  answerProfileReads,
  childNest,
  editButton,
  editDialog,
  openChild,
  provokeErrors,
  shoot,
} from "../fixtures/figlio-visuale";
import { statusMessages } from "../fixtures/status";

// A14 «Profilo del figlio» (/figli/<id>, #547, route #905) at 390 and 1280 px,
// light and dark: normal, empty, loading, page error, offline, the edit sheet
// (top, teachers, bottom, with errors), the sheet «Orario» and the toast
// «Modifiche salvate». The light references keep the names of the old ones
// (figlio-normale.png ...); the dark ones end in «-scuro». The data is read in
// the browser, so every state has its own throwaway user and the browser clock
// is pinned to Monday 2 November 2026.

test.use({
  locale: "it-IT",
  timezoneId: "Europe/Rome",
});

test.beforeEach(async ({ page }) => {
  await page.clock.setFixedTime(FIXED_NOW);
});

async function scheme(page: Page, which: "light" | "dark") {
  await page.emulateMedia({ colorScheme: which, reducedMotion: "reduce" });
}

async function openEdit(page: Page) {
  await editButton(page).click();
  await expect(editDialog(page)).toBeVisible();
  await waitForAnimationsToEnd(page);
}

const addTeacher = (page: Page) =>
  editDialog(page).getByRole("button", { name: "Aggiungi una maestra" });

for (const which of ["light", "dark"] as const) {
  const sfx = which === "dark" ? "-scuro" : "";
  const png = (name: string) => `${name}${sfx}.png`;

  test.describe(`con un utente usa e getta, ${which}`, () => {
    test.skip(!throwawayConfigured(), throwawaySkipReason);

    let user: ThrowawayUser | null = null;
    test.afterEach(async () => {
      await user?.remove();
      user = null;
    });

    test("normale", async ({ page }) => {
      await scheme(page, which);
      const nest = await childNest(page, "complete");
      user = nest.user;
      await openChild(page, nest.childId);
      await expect(page.getByText("Maestra Bianchi")).toBeVisible();
      await shoot(page, png("figlio-normale"));
    });

    test("vuoto (profilo da completare)", async ({ page }) => {
      await scheme(page, which);
      const nest = await childNest(page, "empty");
      user = nest.user;
      await openChild(page, nest.childId);
      await expect(
        page.getByText("Completa il profilo di Sofia"),
      ).toBeVisible();
      await shoot(page, png("figlio-vuoto"));
    });

    test("caricamento (scheletro)", async ({ page }) => {
      await scheme(page, which);
      const nest = await childNest(page, "complete");
      user = nest.user;
      let release: () => void = () => {};
      const hold = new Promise<void>((resolve) => (release = resolve));
      await answerProfileReads(page, { hold });
      try {
        const asked = page.waitForRequest(
          (r) =>
            /\/rest\/v1\/child_profiles/.test(r.url()) && r.method() === "GET",
        );
        await page.goto(`/figli/${nest.childId}`);
        await asked;
        // The hidden streamed copy has its own skeleton until React swaps it in.
        await expect(page.locator("main")).toHaveCount(1);
        await expect(page.getByText("Caricamento in corso")).toBeAttached();
        await page.evaluate(() => document.fonts.ready);
        await shoot(page, png("figlio-caricamento"));
      } finally {
        release();
      }
      await expect(
        page.getByRole("heading", { level: 1, name: "Sofia" }),
      ).toBeVisible();
    });

    test("errore della pagina", async ({ page }) => {
      await scheme(page, which);
      const nest = await childNest(page, "complete");
      user = nest.user;
      await answerProfileReads(page, "error");
      await page.goto(`/figli/${nest.childId}`);
      await expect(
        page.getByRole("heading", {
          level: 1,
          name: "Questa pagina non si è caricata",
        }),
      ).toBeVisible();
      await page.evaluate(() => document.fonts.ready);
      await page.waitForLoadState("load");
      await shoot(page, png("figlio-errore"));
    });

    test("offline (avviso sopra il profilo)", async ({ page }) => {
      await scheme(page, which);
      const nest = await childNest(page, "complete");
      user = nest.user;
      await openChild(page, nest.childId);
      await expect(page.getByText("Maestra Bianchi")).toBeVisible();
      await page.context().setOffline(true);
      await expect(
        page
          .locator('[role="status"]:not(#__next-route-announcer__)')
          .filter({ hasText: "Sei offline" }),
      ).toContainText(
        "Puoi guardare il profilo; per cambiarlo serve la connessione.",
      );
      await shoot(page, png("figlio-offline"));
    });

    test("foglio di modifica", async ({ page }) => {
      await scheme(page, which);
      const nest = await childNest(page, "complete");
      user = nest.user;
      await openChild(page, nest.childId);
      await openEdit(page);
      await shoot(page, png("figlio-modulo"), false);
    });

    test("foglio di modifica, parte bassa (scuola e maestre)", async ({
      page,
    }) => {
      await scheme(page, which);
      const nest = await childNest(page, "complete");
      user = nest.user;
      await openChild(page, nest.childId);
      await openEdit(page);
      await addTeacher(page).scrollIntoViewIfNeeded();
      await shoot(page, png("figlio-modulo-maestre"), false);
    });

    test("foglio di modifica, in fondo (taglie, note)", async ({ page }) => {
      await scheme(page, which);
      const nest = await childNest(page, "complete");
      user = nest.user;
      await openChild(page, nest.childId);
      await openEdit(page);
      await editDialog(page)
        .getByRole("textbox", { name: "Note" })
        .scrollIntoViewIfNeeded();
      await waitForAnimationsToEnd(page);
      await shoot(page, png("figlio-modulo-fondo"), false);
    });

    test("foglio di modifica con errori, in alto", async ({ page }) => {
      await scheme(page, which);
      const nest = await childNest(page, "complete");
      user = nest.user;
      await openChild(page, nest.childId);
      await openEdit(page);
      await provokeErrors(page);
      await editDialog(page)
        .getByRole("textbox", { name: "Nome", exact: true })
        .first()
        .scrollIntoViewIfNeeded();
      await shoot(page, png("figlio-modulo-errori"), false);
    });

    test("foglio di modifica con errori, maestre", async ({ page }) => {
      await scheme(page, which);
      const nest = await childNest(page, "complete");
      user = nest.user;
      await openChild(page, nest.childId);
      await openEdit(page);
      await provokeErrors(page);
      await expect(
        editDialog(page).getByText("Scrivi il nome della maestra."),
      ).toBeVisible();
      await addTeacher(page).scrollIntoViewIfNeeded();
      await shoot(page, png("figlio-modulo-errori-maestre"), false);
    });

    test("foglio «Orario»", async ({ page }) => {
      await scheme(page, which);
      const nest = await childNest(page, "complete");
      user = nest.user;
      await openChild(page, nest.childId);
      await openEdit(page);
      await editDialog(page)
        .getByRole("button", { name: /^Orario/ })
        .click();
      await expect(
        page.getByRole("dialog").getByRole("heading", { name: "Orario" }),
      ).toBeVisible();
      await waitForAnimationsToEnd(page);
      await shoot(page, png("figlio-orario"), false);
    });

    test("toast «Modifiche salvate»", async ({ page }) => {
      await scheme(page, which);
      const nest = await childNest(page, "complete");
      user = nest.user;
      await openChild(page, nest.childId);
      await openEdit(page);
      await editDialog(page)
        .getByRole("textbox", { name: "Classe" })
        .fill("5ª A");
      await editDialog(page)
        .getByRole("button", { name: "Salva", exact: true })
        .click();
      await expect(editDialog(page)).toHaveCount(0);
      await expect(
        statusMessages(page).filter({ hasText: "Modifiche salvate" }),
      ).toBeVisible();
      await expect(page.getByText("5ª A").first()).toBeVisible();
      await waitForAnimationsToEnd(page);
      await shoot(page, png("figlio-toast"), false);
    });
  });
}
