import { expect, test, type Locator } from "@playwright/test";
import {
  giveLauraACalendar,
  openAs,
  recordAnswers,
  withAlone,
  withCouple,
  withNestA,
} from "../fixtures/nest-a13";
import {
  throwawayConfigured,
  throwawaySkipReason,
} from "../fixtures/throwaway-user";

// La scheda di un adulto del Nest (`/membri/<id>`, A13, #546 §4, `cb1-20`):
// CA-26 ... CA-32, CA-35 e CA-45. Ogni test costruisce il suo Nest con utenti
// usa e getta (tests/fixtures/nest-a13.ts) e lo cancella alla fine.
// CA-45 sul computer (la freccia della barra in alto) dipende dalla #797.

test.skip(!throwawayConfigured(), throwawaySkipReason);

// 404 inside the frame of the app (A23 #556)
const NOT_FOUND = /^Qui non c.è niente$/;

const adultPath = (id: string | undefined) => `/membri/${id}`;

/**
 * A text of the page, once and visible. While the page streams, React can keep
 * a second, hidden copy of its content (div#S:n[hidden]) next to the visible
 * one for a moment (#1063): `toBeVisible` fails at once on two matches (strict
 * mode), `toHaveCount` waits for the final page. A copy that stays still fails.
 */
async function expectShownOnce(text: Locator) {
  await expect(text).toHaveCount(1);
  await expect(text).toBeVisible();
}

test.describe("scheda adulto", () => {
  test("CA-26: Marco vede Laura con ruolo, impegni, calendario, nota, «Cambia» e «Togli Laura»", async ({
    page,
    baseURL,
  }) => {
    await withNestA(async (nest) => {
      await giveLauraACalendar(nest);
      await openAs(
        page,
        nest.marco,
        baseURL,
        adultPath(nest.ids["Laura"]),
        "Laura",
      );
      await expectShownOnce(page.getByText("Partecipa", { exact: true }));
      await expect(
        page.getByRole("link", { name: "Impegni", exact: true }),
      ).toBeVisible();
      await expect(page.getByText("Con voi da", { exact: true })).toBeVisible();
      await expect(
        page.getByText("settembre 2026", { exact: true }),
      ).toBeVisible();
      await expect(
        page.getByText("Google «Lavoro»: per voi è solo «occupata»", {
          exact: true,
        }),
      ).toBeVisible();
      await expect(
        page.getByText(
          "Gli impegni privati di Laura non li vede nessuno, nemmeno chi organizza.",
          { exact: true },
        ),
      ).toBeVisible();
      await expect(page.getByRole("button", { name: /^Cambia/ })).toBeVisible();
      await expect(
        page.getByRole("button", { name: "Togli Laura", exact: true }),
      ).toBeVisible();
      await expect(page.getByText(/Contatti|Chiama|Messaggio/)).toHaveCount(0);
      // «In casa» is a section title (21/27, 700), not a small label.
      const inHome = page.getByRole("heading", { level: 2, name: "In casa" });
      await expect(inHome).toHaveCSS("font-size", "21px");
      await expect(inHome).toHaveCSS("font-weight", "700");
    });
  });

  test("CA-27: «Cambia», «Organizza» e «Salva» fanno organizzare Laura e la riga lo dice", async ({
    page,
    baseURL,
  }) => {
    await withNestA(async (nest) => {
      await openAs(
        page,
        nest.marco,
        baseURL,
        adultPath(nest.ids["Laura"]),
        "Laura",
      );
      await page.getByRole("button", { name: /^Cambia/ }).click();
      const sheet = page.getByRole("dialog", { name: "Ruolo di Laura" });
      await expect(sheet).toBeVisible();
      await sheet.getByRole("radio", { name: /^Organizza/ }).click();
      await sheet.getByRole("button", { name: "Salva", exact: true }).click();

      await expect(sheet).toBeHidden();
      await expect(
        page.getByText("Organizza: può invitare e cambiare le impostazioni", {
          exact: true,
        }),
      ).toBeVisible();
      const laura = (await nest.members()).find((m) => m.name === "Laura");
      expect(laura?.is_admin).toBe(true);
    });
  });

  test("CA-28: «Togli Laura» con conferma porta a /nest, Laura non c'è più e compare l'avviso", async ({
    page,
    baseURL,
  }) => {
    await withNestA(async (nest) => {
      await openAs(
        page,
        nest.marco,
        baseURL,
        adultPath(nest.ids["Laura"]),
        "Laura",
      );
      await page
        .getByRole("button", { name: "Togli Laura", exact: true })
        .click();
      const confirm = page.getByRole("alertdialog", {
        name: "Togliere Laura dal Nest?",
      });
      await expect(confirm).toBeVisible();
      await confirm
        .getByRole("button", { name: "Togli Laura", exact: true })
        .click();

      await expect(page).toHaveURL(/\/nest$/);
      await expect(
        page.getByRole("heading", { level: 1, name: "Il tuo Nest" }),
      ).toBeAttached();
      await expect(
        page.getByRole("main").getByRole("link", { name: /Laura/ }),
      ).toHaveCount(0);
      await expect(
        page.getByText(/Laura\s+non è più nel Nest\./),
      ).toBeVisible();
      expect((await nest.members()).some((m) => m.name === "Laura")).toBe(
        false,
      );
    });
  });

  test("CA-29: se il server rifiuta, Laura resta nel Nest e compare l'errore", async ({
    page,
    baseURL,
  }) => {
    await withNestA(async (nest) => {
      await openAs(
        page,
        nest.marco,
        baseURL,
        adultPath(nest.ids["Laura"]),
        "Laura",
      );
      // While the page is open Marco stops organizing (Laura does): the
      // server refuses the removal, as it does for any failed write.
      const lauraId = nest.ids["Laura"]!;
      const marcoId = nest.ids["Marco"]!;
      const first = await nest.marco.admin
        .from("household_members")
        .update({ is_admin: true })
        .eq("id", lauraId);
      expect(first.error).toBeNull();
      const second = await nest.marco.admin
        .from("household_members")
        .update({ is_admin: false })
        .eq("id", marcoId);
      expect(second.error).toBeNull();

      await page
        .getByRole("button", { name: "Togli Laura", exact: true })
        .click();
      await page
        .getByRole("alertdialog", { name: "Togliere Laura dal Nest?" })
        .getByRole("button", { name: "Togli Laura", exact: true })
        .click();

      await expect(
        page.getByText(
          "Non siamo riusciti a togliere Laura per un problema nostro. Riprova tra qualche minuto.",
        ),
      ).toBeVisible();
      await expect(page).toHaveURL(new RegExp(`/membri/${lauraId}$`));
      expect((await nest.members()).some((m) => m.name === "Laura")).toBe(true);
    });
  });

  test("CA-30: Laura apre la scheda di Marco, vede il ruolo senza «Cambia» e senza «Togli Marco»", async ({
    page,
    baseURL,
  }) => {
    await withNestA(async (nest) => {
      await openAs(
        page,
        nest.laura!,
        baseURL,
        adultPath(nest.ids["Marco"]),
        "Marco",
      );
      await expectShownOnce(page.getByText("Organizza", { exact: true }));
      await expect(
        page.getByText("Organizza: può invitare e cambiare le impostazioni", {
          exact: true,
        }),
      ).toBeVisible();
      await expect(page.getByRole("button", { name: /^Cambia/ })).toHaveCount(
        0,
      );
      await expect(
        page.getByRole("button", { name: "Togli Marco" }),
      ).toHaveCount(0);
    });
  });

  test("CA-31: Nest in coppia, Anna apre la scheda di Luca e non ci sono «Cambia» né «Togli Luca»", async ({
    page,
    baseURL,
  }) => {
    await withCouple(async (nest) => {
      await openAs(
        page,
        nest.anna,
        baseURL,
        adultPath(nest.ids["Luca"]),
        "Luca",
      );
      await expectShownOnce(
        page.getByText("Organizza con te", { exact: true }),
      );
      await expect(page.getByRole("button", { name: /^Cambia/ })).toHaveCount(
        0,
      );
      await expect(
        page.getByRole("button", { name: "Togli Luca" }),
      ).toHaveCount(0);
    });
  });

  test("CA-32: la propria scheda porta a /profilo, quella di Giorgia a /nest", async ({
    page,
    baseURL,
  }) => {
    await withNestA(async (nest) => {
      await openAs(page, nest.marco, baseURL);
      await page.goto(adultPath(nest.ids["Marco"]));
      await expect(page).toHaveURL(/\/profilo$/);

      await page.goto(adultPath(nest.ids["Giorgia"]));
      await expect(page).toHaveURL(/\/nest$/);
    });
  });

  test("CA-32 (altri indirizzi): un figlio porta alla sua pagina, un indirizzo non valido dà «Qui non c'è niente»", async ({
    page,
    baseURL,
  }) => {
    await withNestA(async (nest) => {
      await openAs(page, nest.marco, baseURL);
      await page.goto(adultPath(nest.ids["Sofia"]));
      await expect(page).toHaveURL(new RegExp(`/figli/${nest.ids["Sofia"]}$`));

      await page.goto("/membri/non-valido");
      await expect(
        page.getByRole("heading", { name: NOT_FOUND }),
      ).toBeVisible();
      await page.goto("/membri/00000000-0000-4000-8000-000000000000");
      await expect(
        page.getByRole("heading", { name: NOT_FOUND }),
      ).toBeVisible();
    });
  });

  test("CA-35: Marco del Nest A apre l'id di Paolo del Nest B, vede il 404 e nessuna risposta contiene «Paolo»", async ({
    page,
    baseURL,
  }) => {
    await withNestA(async (nest) => {
      await withAlone(
        async (paolo) => {
          const { data } = await paolo.admin
            .from("household_members")
            .select("id")
            .eq("user_id", paolo.id)
            .single();
          const answers = recordAnswers(page);
          await nest.marco.signInContext(page.context(), baseURL as string);
          await page.goto(adultPath(data!.id as string));
          await expect(
            page.getByRole("heading", { name: NOT_FOUND }),
          ).toBeVisible();
          // The 404 is inside the frame of the app.
          await expect(page.getByRole("main")).toBeVisible();
          await expect(page.getByText("Paolo")).toHaveCount(0);
          expect(await answers.text()).not.toContain("Paolo");
          expect(await answers.text()).not.toContain("Casa Verdi");
        },
        { member: "Paolo", nest: "Casa Verdi" },
      );
    });
  });

  test("CA-45: sul computer la freccia della barra in alto porta a /nest e il titolo è «Il tuo Nest»", async ({
    page,
    baseURL,
  }, info) => {
    test.skip(info.project.name !== "desktop", "Criterio valido a 1280 px");
    await withNestA(async (nest) => {
      await openAs(
        page,
        nest.marco,
        baseURL,
        adultPath(nest.ids["Laura"]),
        "Laura",
      );
      const bar = page.getByTestId("barra-alto");
      await expect(bar.getByText("Il tuo Nest", { exact: true })).toBeVisible();
      await bar.getByRole("link", { name: "Indietro", exact: true }).click();
      await expect(page).toHaveURL(/\/nest$/);
    });
  });
});
