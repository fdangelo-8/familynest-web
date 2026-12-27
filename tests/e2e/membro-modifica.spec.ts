import { expect, test } from "@playwright/test";
import {
  openAs,
  recordAnswers,
  withAlone,
  withNestA,
} from "../fixtures/nest-a13";
import {
  throwawayConfigured,
  throwawaySkipReason,
} from "../fixtures/throwaway-user";

// La pagina di un animale (`/membri/<id>` di un animale), che resta com'è finché
// non arriva la sua pagina (A25a): testa, «Modifica nome e colore» e «Togli».
// Dopo A13 la scheda di un adulto è un'altra (membro-nest.spec.ts); qui restano
// i controlli che servono a non rompere la pagina dell'animale e il suo
// isolamento. I test hanno il nome «Animale»: non sono criteri di #546.
// Ogni test costruisce il suo Nest con utenti usa e getta.

test.skip(!throwawayConfigured(), throwawaySkipReason);

// 404 inside the frame of the app (A23 #556)
const NOT_FOUND = /^Qui non c.è niente$/;
const SAVED = "Modifiche salvate.";

test.describe("pagina di un animale", () => {
  test("Animale: testa con nome e «Animale · 4 anni», «Modifica nome e colore» e «Togli Biscotto dal Nest» per chi organizza", async ({
    page,
    baseURL,
  }) => {
    await withNestA(async (nest) => {
      await openAs(
        page,
        nest.marco,
        baseURL,
        `/membri/${nest.ids["Biscotto"]}`,
        "Biscotto",
      );
      await expect(
        page.getByText("Animale · 4 anni", { exact: true }),
      ).toBeVisible();
      await expect(
        page.getByRole("button", {
          name: "Modifica nome e colore",
          exact: true,
        }),
      ).toBeVisible();
      await expect(
        page.getByRole("button", {
          name: "Togli Biscotto dal Nest",
          exact: true,
        }),
      ).toBeVisible();
      // Nothing of the adults' page: no role, no invitation.
      await expect(
        page.getByRole("main").getByText(/Ruolo|invito|Impegni/i),
      ).toHaveCount(0);
    });
  });

  test("Animale: cambiare nome e colore aggiorna la pagina e il database", async ({
    page,
    baseURL,
  }) => {
    await withNestA(async (nest) => {
      await openAs(
        page,
        nest.marco,
        baseURL,
        `/membri/${nest.ids["Biscotto"]}`,
        "Biscotto",
      );
      await page
        .getByRole("button", { name: "Modifica nome e colore", exact: true })
        .click();
      const dialog = page.getByRole("dialog", {
        name: "Modifica Biscotto",
        exact: true,
      });
      await expect(dialog).toBeVisible();
      await dialog
        .getByRole("textbox", { name: "Nome", exact: true })
        .fill("Briciola");
      await dialog.getByRole("radio", { name: "Azzurro", exact: true }).click();
      await dialog
        .getByRole("button", { name: "Salva le modifiche", exact: true })
        .click();

      await expect(dialog).toBeHidden();
      await expect(
        page.getByRole("heading", { level: 1, name: "Briciola" }),
      ).toBeVisible();
      await expect(page.getByText(SAVED)).toBeVisible();
      const row = (await nest.members()).find(
        (m) => m.id === nest.ids["Biscotto"],
      );
      expect(row).toMatchObject({
        name: "Briciola",
        color: "ceruleo",
        kind: "pet",
      });
    });
  });

  test("Animale: togliere un animale porta a /nest, con il dialogo e l'avviso", async ({
    page,
    baseURL,
  }) => {
    await withNestA(async (nest) => {
      await openAs(
        page,
        nest.marco,
        baseURL,
        `/membri/${nest.ids["Miele"]}`,
        "Miele",
      );
      await page
        .getByRole("button", { name: "Togli Miele dal Nest", exact: true })
        .click();
      const confirm = page.getByRole("alertdialog", {
        name: "Togliere Miele dal Nest?",
      });
      await expect(confirm).toBeVisible();
      await expect(confirm).toHaveAccessibleDescription(
        "Miele non comparirà più negli impegni e nelle cose da fare. Gli impegni e le cose da fare restano.",
      );
      await confirm
        .getByRole("button", { name: "Togli Miele", exact: true })
        .click();
      await expect(page).toHaveURL(/\/nest$/);
      await expect(
        page.getByRole("heading", { level: 2, name: "Animali 1" }),
      ).toBeVisible();
      expect((await nest.members()).some((m) => m.name === "Miele")).toBe(
        false,
      );
    });
  });

  test("Animale: chi non organizza non vede né «Modifica nome e colore» né «Togli»", async ({
    page,
    baseURL,
  }) => {
    await withNestA(async (nest) => {
      await openAs(
        page,
        nest.laura!,
        baseURL,
        `/membri/${nest.ids["Biscotto"]}`,
        "Biscotto",
      );
      await expect(
        page.getByRole("button", { name: "Modifica nome e colore" }),
      ).toHaveCount(0);
      await expect(page.getByRole("button", { name: /^Togli/ })).toHaveCount(0);
    });
  });

  test("Animale: Paolo del Nest B non apre Biscotto del Nest A e nessuna risposta lo nomina", async ({
    page,
    baseURL,
  }) => {
    await withNestA(async (nest) => {
      await withAlone(
        async (paolo) => {
          const answers = recordAnswers(page);
          await paolo.signInContext(page.context(), baseURL as string);
          await page.goto(`/membri/${nest.ids["Biscotto"]}`);
          await expect(
            page.getByRole("heading", { name: NOT_FOUND }),
          ).toBeVisible();
          expect(await answers.text()).not.toContain("Biscotto");
        },
        { member: "Paolo", nest: "Casa Verdi" },
      );
    });
  });
});
