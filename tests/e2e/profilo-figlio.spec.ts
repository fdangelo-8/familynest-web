import AxeBuilder from "@axe-core/playwright";
import { expect, test, type Page } from "@playwright/test";
import { signInAs, skipReason, usersConfigured } from "../fixtures/auth";
import {
  BISCOTTO,
  FULL_MIA,
  LAURA,
  LOAD_ERROR,
  MARCO,
  NOT_FOUND,
  PAGE_TITLE,
  PROFILE_TABLE,
  SOFIA,
  TODAY,
  childPath,
  failRequests,
  h1,
  holdRequests,
  openChild,
  pageText,
  profileSection,
  readProfile,
  recordResponses,
  rowsOf,
  subtitle,
  withAltraCasa,
  withFigli,
  writeProfile,
} from "../fixtures/figlio";
import { setClock } from "../fixtures/casa";
import {
  throwawayConfigured,
  throwawaySkipReason,
} from "../fixtures/throwaway-user";

// «Profilo del figlio» (A14, #547, /figli/<id>): the page. The sheet «Modifica»
// is in profilo-figlio-modifica.spec.ts. Seeded users A, B, C only read; every
// test that writes uses its own throwaway Nest (Ugo, Vera, Mia, Nico, Fido),
// deleted at the end. The clock is fixed at martedì 20 ottobre 2026 where the
// age matters. A criterion holds at 390 px unless it says 1280.

test.use({ locale: "it-IT", timezoneId: "Europe/Rome" });

const isMobile = () => test.info().project.name === "mobile";
const only390 = () =>
  test.skip(!isMobile(), "Criterio valido a 390 px (non dice «1280»)");
const only1280 = () => test.skip(isMobile(), "Criterio valido solo a 1280 px");
const needsThrowaway = () =>
  test.skip(!throwawayConfigured(), throwawaySkipReason);
const needsSeed = (...keys: ("A" | "B" | "C")[]) =>
  test.skip(!usersConfigured(...keys), skipReason(...keys));

/** Mia as in the requirement: full school, sizes by Vera in September, notes. */
const MIA_NOTES =
  "Per danza serve il body rosa.\nNon le piacciono i maglioni che pungono.";

async function fullMia(
  ctx: Parameters<Parameters<typeof withFigli>[0]>[0],
  extra: { by?: "Vera" | "Ugo" | null } = {},
) {
  await writeProfile(ctx, ctx.mia, {
    ...FULL_MIA,
    notes: MIA_NOTES,
    ...(extra.by === null
      ? {}
      : { sizesUpdatedBy: ctx.nest.members[extra.by ?? "Vera"]! }),
  });
}

async function htmlOf(page: Page, path: string): Promise<string> {
  const response = await page.request.get(path);
  return response.text();
}

async function seriousViolations(page: Page) {
  const results = await new AxeBuilder({ page }).analyze();
  return results.violations
    .filter((violation) =>
      ["serious", "critical"].includes(violation.impact ?? ""),
    )
    .map((violation) => violation.id);
}

// ---------------------------------------------------- accesso e isolamento

test.describe("accesso e isolamento", () => {
  test("senza sessione /figli/<id> porta a /accesso", async ({ page }) => {
    only390();
    await page.goto(childPath(SOFIA));
    await expect(page).toHaveURL(/\/accesso/);
  });

  test("senza Nest si arriva a /onboarding", async ({ page, baseURL }) => {
    only390();
    needsSeed("C");
    await signInAs(page.context(), baseURL as string, "C");
    await page.goto(childPath(SOFIA));
    await expect(page).toHaveURL(/\/onboarding/);
  });

  test("CA-16: adulti, animale, id non valido e inesistente: «Qui non c'è niente»", async ({
    page,
    baseURL,
  }) => {
    only390();
    needsSeed("A");
    await signInAs(page.context(), baseURL as string, "A");
    const paths = [
      childPath(LAURA),
      childPath(BISCOTTO),
      childPath(MARCO),
      "/figli/abc",
      childPath("c7d2a4e0-5b1f-4c3a-9e8d-123456789abc"),
    ];
    for (const path of paths) {
      await page.goto(path);
      await expect(h1(page), path).toHaveText(NOT_FOUND);
      await expect(page.getByText(LOAD_ERROR), path).toHaveCount(0);
    }
  });

  test("CA-16 (posizione): lo stato «non c'è» ha un solo main e il titolo sta dove sta nella 404 della cornice, a 390 e a 1280", async ({
    page,
    baseURL,
  }) => {
    needsSeed("A");
    await signInAs(page.context(), baseURL as string, "A");
    for (const size of [
      { width: 390, height: 844 },
      { width: 1280, height: 800 },
    ]) {
      await page.setViewportSize(size);
      await page.goto("/pagina-che-non-esiste-894");
      await expect(h1(page)).toHaveText(NOT_FOUND);
      const frame = await h1(page).boundingBox();
      await page.goto(childPath(LAURA));
      await expect(h1(page)).toHaveText(NOT_FOUND);
      await expect(page.locator("main")).toHaveCount(1);
      const missing = await h1(page).boundingBox();
      expect(missing?.x).toBeCloseTo(frame?.x ?? -1, 0);
      expect(missing?.y).toBeCloseTo(frame?.y ?? -1, 0);
    }
  });

  test("CA-17: un'altra casa non vede il figlio: «Qui non c'è niente» e nessun dato in rete", async ({
    page,
    baseURL,
  }) => {
    only390();
    needsThrowaway();
    await withFigli(async (ctx) => {
      await fullMia(ctx);
      await withAltraCasa(async (altra) => {
        const responses = recordResponses(page);
        await altra.nest.signIn(page, baseURL, "Vito");
        await page.goto(childPath(ctx.mia));
        await expect(h1(page)).toHaveText(NOT_FOUND);
        const seen = `${await htmlOf(page, childPath(ctx.mia))}\n${await responses.text()}`;
        expect(seen).not.toMatch(/\bMia\b/);
        for (const text of ["Manzoni", "Bianchi", "234 5678", "body rosa"]) {
          expect(seen, text).not.toContain(text);
        }
      });
    });
  });
});

// ------------------------------------------------------------- contenuto

test.describe("contenuto", () => {
  test("CA-1, CA-3, CA-7, CA-10, CA-12, CA-18: la testa, la scuola, le taglie e le note di Mia", async ({
    page,
    baseURL,
  }) => {
    only390();
    needsThrowaway();
    await withFigli(async (ctx) => {
      await fullMia(ctx);
      await openChild(page, baseURL, ctx, "Ugo", ctx.mia, "Mia");

      await expect(page).toHaveTitle(PAGE_TITLE);
      await expect(h1(page)).toHaveCount(1);
      const avatar = page.locator("main .avatar--xl");
      await expect(avatar).toHaveText("M");
      await expect(avatar).toHaveClass(/\bmembro-salvia\b/);
      await expect(subtitle(page)).toHaveText(
        "9 anni · compie gli anni il 14 dicembre",
      );

      expect(await rowsOf(profileSection(page, "Scuola"))).toEqual([
        "Scuola scuola Manzoni",
        "Classe 4ª B",
        "Maestre Maestra Bianchi (Italiano e storia) e Maestro Rossi",
        "Orario 8:15–16:15, dal lunedì al venerdì",
      ]);
      const sizes = profileSection(page, "Taglie");
      expect(await rowsOf(sizes)).toEqual(["Vestiti 9–10", "Scarpe 33"]);
      await expect(sizes).toContainText("Aggiornate a settembre da Vera.");
      await expect(profileSection(page, "Note")).toContainText(
        "Per danza serve il body rosa.",
      );
      await expect(profileSection(page, "Note").locator("p")).toHaveCSS(
        "white-space",
        "pre-line",
      );

      // Nothing that goes away from the page, nothing about health, no phone.
      const text = await pageText(page);
      for (const absent of [
        "Figlia",
        "Figlio",
        "Pigiama",
        "pediatra",
        "Salute",
        "234 5678",
        "mensa compresa",
        "Questa settimana",
        "Lista desideri",
      ]) {
        expect(text, absent).not.toContain(absent);
      }
    });
  });

  test("CA-2: senza data di nascita sotto il nome non c'è niente", async ({
    page,
    baseURL,
  }) => {
    only390();
    needsThrowaway();
    await withFigli(
      async (ctx) => {
        await fullMia(ctx);
        await openChild(page, baseURL, ctx, "Ugo", ctx.mia, "Mia");
        await expect(subtitle(page)).toHaveCount(0);
        const text = await pageText(page);
        expect(text).not.toMatch(/\banni\b|compie/);
      },
      { Mia: "" },
    );
  });

  test("CA-8, CA-9: tre maestre senza telefono; la sola classe non porta le taglie", async ({
    page,
    baseURL,
  }) => {
    only390();
    needsThrowaway();
    await withFigli(async (ctx) => {
      await writeProfile(ctx, ctx.mia, {
        schoolClass: "2ª A",
        teachers: [
          { name: "Anna", subject: "italiano", phone: "039 111 2222" },
          { name: "Bruna" },
          { name: "Carla", subject: "inglese" },
        ],
      });
      await openChild(page, baseURL, ctx, "Ugo", ctx.mia, "Mia");
      expect(await rowsOf(profileSection(page, "Scuola"))).toEqual([
        "Classe 2ª A",
        "Maestre Anna (italiano), Bruna e Carla (inglese)",
      ]);
      await expect(profileSection(page, "Taglie")).toHaveCount(0);
      await expect(profileSection(page, "Note")).toHaveCount(0);
      expect(await pageText(page)).not.toContain("111 2222");
    });
  });

  test("CA-10, CA-11: «da te», senza autore e con l'anno se non è questo", async ({
    page,
    baseURL,
  }) => {
    only390();
    needsThrowaway();
    await withFigli(async (ctx) => {
      await fullMia(ctx);
      await openChild(page, baseURL, ctx, "Vera", ctx.mia, "Mia");
      await expect(profileSection(page, "Taglie")).toContainText(
        "Aggiornate a settembre da te.",
      );

      // The author left: no «da …».
      await writeProfile(ctx, ctx.mia, { ...FULL_MIA, notes: MIA_NOTES });
      await page.reload();
      await expect(h1(page)).toHaveText("Mia");
      const line = profileSection(page, "Taglie").locator(".figlio-aggiornate");
      await expect(line).toHaveText("Aggiornate a settembre.");

      // Another year: the year is written.
      await writeProfile(ctx, ctx.mia, {
        ...FULL_MIA,
        sizesUpdatedAt: "2025-09-15T10:00:00Z",
      });
      await page.reload();
      await expect(h1(page)).toHaveText("Mia");
      await expect(line).toHaveText("Aggiornate a settembre 2025.");
    });
  });

  test("CA-13: senza dati c'è «Completa il profilo di Nico» e nessuna sezione", async ({
    page,
    baseURL,
  }) => {
    only390();
    needsThrowaway();
    await withFigli(async (ctx) => {
      await openChild(page, baseURL, ctx, "Ugo", ctx.nico, "Nico");
      await expect(page.getByText("Completa il profilo di Nico")).toBeVisible();
      for (const name of ["Aggiungi la scuola", "Aggiungi le taglie"]) {
        await expect(
          page.getByRole("button", { name, exact: true }),
        ).toBeVisible();
      }
      for (const title of ["Scuola", "Taglie", "Note"]) {
        await expect(profileSection(page, title)).toHaveCount(0);
      }
    });
  });
});

// ------------------------------------------------------------------ pulsanti

test.describe("i suoi impegni e i suoi desideri", () => {
  test("CA-4: «I suoi desideri» porta alla lista del figlio", async ({
    page,
    baseURL,
  }) => {
    only390();
    needsThrowaway();
    await withFigli(async (ctx) => {
      await openChild(page, baseURL, ctx, "Ugo", ctx.mia, "Mia");
      await page.getByRole("link", { name: "I suoi desideri" }).click();
      await expect(page).toHaveURL(
        new RegExp(`/figli/${ctx.mia}/lista-desideri$`),
      );
    });
  });

  test("CA-5, CA-6: «I suoi impegni» apre il calendario filtrato, senza id in indirizzo o in memoria; ricaricando torna «Tutti»", async ({
    page,
    baseURL,
  }) => {
    only390();
    needsThrowaway();
    await withFigli(async (ctx) => {
      await openChild(page, baseURL, ctx, "Ugo", ctx.mia, "Mia");
      await page.getByRole("link", { name: "I suoi impegni" }).click();
      await expect(page).toHaveURL(/\/calendario$/);
      const filter = page.getByRole("group", { name: "Chi vedi" });
      await expect(
        filter.getByRole("button", { name: "Mia", exact: true }),
      ).toHaveAttribute("aria-pressed", "true");
      await expect(
        filter.getByRole("button", { name: "Tutti", exact: true }),
      ).toHaveAttribute("aria-pressed", "false");

      expect(page.url()).not.toContain(ctx.mia);
      const stored = await page.evaluate(
        () =>
          JSON.stringify(window.localStorage) +
          JSON.stringify(window.sessionStorage),
      );
      expect(stored).not.toContain(ctx.mia);

      await page.reload();
      await expect(
        page
          .getByRole("group", { name: "Chi vedi" })
          .getByRole("button", { name: "Tutti", exact: true }),
      ).toHaveAttribute("aria-pressed", "true");
    });
  });
});

// ---------------------------------------------- caricamento, errore, computer

test.describe("caricamento ed errore", () => {
  test("lettura trattenuta: scheletri, nessun h1; poi compare «Mia»", async ({
    page,
    baseURL,
  }) => {
    needsThrowaway();
    await withFigli(async (ctx) => {
      await fullMia(ctx);
      const hold = await holdRequests(page, PROFILE_TABLE);
      await setClock(page, TODAY);
      await ctx.nest.signIn(page, baseURL, "Ugo");
      await page.goto(childPath(ctx.mia));

      const loading = page
        .locator('main [aria-busy="true"]')
        .filter({ hasText: "Caricamento in corso" });
      await expect(loading).toHaveCount(1);
      await expect(h1(page).filter({ hasText: "Mia" })).toHaveCount(0);

      hold.release();
      await expect(h1(page)).toHaveText("Mia");
      await expect(loading).toHaveCount(0);
    });
  });

  test("CA-15: lettura in errore 500: pagina non caricata e nessun dato; «Riprova» mostra «Mia»", async ({
    page,
    baseURL,
  }) => {
    needsThrowaway();
    await withFigli(async (ctx) => {
      await fullMia(ctx);
      await failRequests(page, PROFILE_TABLE);
      await setClock(page, TODAY);
      await ctx.nest.signIn(page, baseURL, "Ugo");
      await page.goto(childPath(ctx.mia));

      await expect(page.getByText(LOAD_ERROR)).toBeVisible();
      const retry = page.getByRole("button", { name: "Riprova", exact: true });
      await expect(retry).toBeVisible();
      const text = await pageText(page);
      for (const absent of ["Manzoni", "Scuola", "body rosa"]) {
        expect(text, absent).not.toContain(absent);
      }

      await page.unroute(PROFILE_TABLE);
      await retry.click();
      await expect(h1(page)).toHaveText("Mia");
      await expect(page.getByText(LOAD_ERROR)).toHaveCount(0);
    });
  });
});

test.describe("computer", () => {
  test("CA-39: a 1280 px «Taglie» e «Note» stanno a destra di «Scuola» e «← Il tuo Nest» porta a /nest", async ({
    page,
    baseURL,
  }) => {
    only1280();
    needsThrowaway();
    await withFigli(async (ctx) => {
      await fullMia(ctx);
      await openChild(page, baseURL, ctx, "Ugo", ctx.mia, "Mia");
      const school = await profileSection(page, "Scuola").boundingBox();
      const sizes = await profileSection(page, "Taglie").boundingBox();
      const notes = await profileSection(page, "Note").boundingBox();
      expect(school && sizes && notes).toBeTruthy();
      expect(sizes!.x).toBeGreaterThan(school!.x + school!.width - 1);
      expect(notes!.x).toBeGreaterThan(school!.x + school!.width - 1);
      await page
        .getByRole("link", { name: "Il tuo Nest", exact: true })
        .click();
      await expect(page).toHaveURL(/\/nest$/);
    });
  });

  test("§3: a 1280 px il titolo «Taglie» parte all'altezza della testa, sotto «← Il tuo Nest»", async ({
    page,
    baseURL,
  }) => {
    only1280();
    needsThrowaway();
    await withFigli(async (ctx) => {
      await fullMia(ctx);
      await openChild(page, baseURL, ctx, "Ugo", ctx.mia, "Mia");
      const back = await page
        .getByRole("link", { name: "Il tuo Nest", exact: true })
        .boundingBox();
      const name = await h1(page).boundingBox();
      const sizes = await page
        .getByRole("heading", { name: "Taglie", exact: true })
        .boundingBox();
      expect(back && name && sizes).toBeTruthy();
      // Not above the back link, and not below the name of the child.
      expect(sizes!.y).toBeGreaterThanOrEqual(back!.y + back!.height - 1);
      expect(sizes!.y).toBeLessThanOrEqual(name!.y + name!.height);
    });
  });
});

// ------------------------------------------------------------- accessibilità

test.describe("accessibilità (axe)", () => {
  test("profilo completo di Mia e Nico nello stato vuoto: nessuna violazione serious o critica", async ({
    page,
    baseURL,
  }) => {
    needsThrowaway();
    await withFigli(async (ctx) => {
      await fullMia(ctx);
      await openChild(page, baseURL, ctx, "Ugo", ctx.mia, "Mia");
      await expect(profileSection(page, "Taglie")).toBeVisible();
      expect(await seriousViolations(page)).toEqual([]);

      await page.goto(childPath(ctx.nico));
      await expect(page.getByText("Completa il profilo di Nico")).toBeVisible();
      expect(await seriousViolations(page)).toEqual([]);
    });
  });
});

// ----------------------------------------------------------------- privacy

test.describe("privacy", () => {
  test("nelle risposte di rete non arriva la data di nascita di altri membri", async ({
    page,
    baseURL,
  }) => {
    only390();
    needsThrowaway();
    const others = { Nico: "2020-04-02", Fido: "2019-03-03" };
    await withFigli(async (ctx) => {
      await fullMia(ctx);
      const responses = recordResponses(page);
      await openChild(page, baseURL, ctx, "Ugo", ctx.mia, "Mia");
      await expect(profileSection(page, "Taglie")).toBeVisible();
      const seen = await responses.text();
      expect(seen).toContain("2016-12-14");
      for (const [name, date] of Object.entries(others)) {
        expect(seen, `data di ${name}`).not.toContain(date);
      }
      const saved = await readProfile(ctx, ctx.mia);
      expect(saved.row?.notes).toBe(MIA_NOTES);
    }, others);
  });
});
