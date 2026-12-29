import { randomUUID } from "node:crypto";
import { expect, test } from "@playwright/test";
import {
  SHOP_ORIGIN,
  T_I1,
  fillIdea,
  ideaRow,
  ideasOfNest,
  openAdd,
  openList,
  shopHitsOf,
  startShop,
  submitIdea,
} from "../fixtures/desideri";
import { withAltraCasa, withFigli } from "../fixtures/figlio";
import {
  throwawayConfigured,
  throwawaySkipReason,
} from "../fixtures/throwaway-user";

// Limite di utilizzo per la lettura dei link dei negozi (#418). Servono
// l'origine di prova dei negozi (SHOP_LINK_TEST_ORIGIN) e l'utente usa e getta.
// Il caso «la funzione del limite risponde con un errore» non si può provocare
// da fuori: la chiamata parte dal server dell'app con la sessione dell'utente.

test.use({ locale: "it-IT", timezoneId: "Europe/Rome" });

// A15 (#548, #1004): un link che non si legge, senza nome, dà l'errore sul nome.
const UNREADABLE_ERROR = "Scrivi che cosa vorrebbe Mia.";
// Il limite (20 letture in 10 minuti, più 24 ore) è in
// supabase/migrations/20261117215127_shop_link_reads_functions.sql, costanti
// c_short_max e c_short_window. Se cambia lì, cambia anche questo valore.
const LIMIT_IN_TEN_MINUTES = 20;

// A link of this test only: the shop is shared by the tests running beside, so
// its requests are counted by this token (#1085).
let token = "";
let link = "";
const shopRequests = () => shopHitsOf(token);

test.beforeEach(() => {
  token = randomUUID();
  link = `${SHOP_ORIGIN}/diario?t=${token}`;
  test.skip(!throwawayConfigured(), throwawaySkipReason);
  test.skip(!SHOP_ORIGIN, "SHOP_LINK_TEST_ORIGIN non è impostata dal workflow");
  test.skip(
    test.info().project.name !== "mobile",
    "Criterio valido a 390 px (la logica è sul server)",
  );
});

test.describe("limite di lettura dei link dei negozi", () => {
  test("un figlio altrui o inesistente dà un errore e il negozio non riceve richieste", async ({
    page,
    baseURL,
  }) => {
    test.setTimeout(120_000);
    const shop = await startShop();
    try {
      await withAltraCasa(async (altra) => {
        await withFigli(async (ctx) => {
          await openList(page, baseURL, ctx, "Ugo", ctx.mia, "Mia");
          // The browser only knows its own child: the id is swapped on the way.
          let replacement = altra.nina;
          await page.route(/\/figli\//, async (route) => {
            const request = route.request();
            const body = request.postData();
            if (
              request.method() === "POST" &&
              request.headers()["next-action"] &&
              body?.includes(ctx.mia)
            ) {
              await route.continue({
                postData: body.replaceAll(ctx.mia, replacement),
              });
              return;
            }
            await route.fallback();
          });

          for (const other of [altra.nina, randomUUID()]) {
            replacement = other;
            const dialog = await openAdd(page);
            await fillIdea(dialog, { link, idea: "Diario altrui" });
            await submitIdea(dialog).click();
            await expect(
              dialog.getByText(
                "Non siamo riusciti a salvare per un problema nostro. Riprova tra qualche minuto.",
              ),
            ).toBeVisible({ timeout: 30_000 });
            expect(await shopRequests()).toEqual([]);
            await dialog
              .getByRole("button", { name: "Chiudi", exact: true })
              .click();
            await expect(dialog).toBeHidden();
          }
          expect(await ideasOfNest(ctx)).toEqual([]);
        });
      });
    } finally {
      await page.unrouteAll({ behavior: "ignoreErrors" });
      shop.close();
    }
  });

  test("oltre il limite il negozio non riceve richieste e il link si comporta come non leggibile", async ({
    page,
    baseURL,
  }) => {
    test.setTimeout(120_000);
    const shop = await startShop();
    try {
      await withFigli(async (ctx) => {
        // Real calls with the session of the user (the table of the readings
        // is not reachable by the administrative role).
        const user = ctx.nest.users["Ugo"]!;
        for (let i = 0; i < LIMIT_IN_TEN_MINUTES; i += 1) {
          const { data, error } = await user.client.rpc("claim_shop_link_read");
          expect(error).toBeNull();
          expect(data).toBe(true);
        }
        await openList(page, baseURL, ctx, "Ugo", ctx.mia, "Mia");

        // Without a name: the usual error of the unreadable link.
        const dialog = await openAdd(page);
        await fillIdea(dialog, { link });
        await submitIdea(dialog).click();
        await expect(dialog.getByText(UNREADABLE_ERROR)).toBeVisible({
          timeout: 30_000,
        });
        expect(await ideasOfNest(ctx)).toEqual([]);

        // With a name: saved with the link, without the data of the page.
        await fillIdea(dialog, { idea: "Diario" });
        await submitIdea(dialog).click();
        await expect(dialog).toBeHidden({ timeout: 30_000 });
        await expect(ideaRow(page, "Diario")).not.toContainText("circa");
        const rows = await ideasOfNest(ctx);
        expect(rows).toHaveLength(1);
        expect(rows[0]!.title).toBe("Diario");
        expect(rows[0]!.url).toBe(link);
        expect(rows[0]!.shop_name).toBeNull();
        expect(rows[0]!.price_cents).toBeNull();
        expect(await shopRequests()).toEqual([]);
      });
    } finally {
      shop.close();
    }
  });

  test("sotto il limite la lettura funziona come prima", async ({
    page,
    baseURL,
  }) => {
    test.setTimeout(120_000);
    const shop = await startShop();
    try {
      await withFigli(async (ctx) => {
        await openList(page, baseURL, ctx, "Ugo", ctx.mia, "Mia");
        const dialog = await openAdd(page);
        await fillIdea(dialog, { link });
        await submitIdea(dialog).click();
        await expect(dialog).toBeHidden({ timeout: 30_000 });
        // The counter works: the «no request» of the other tests means something.
        expect(await shopRequests()).toHaveLength(1);
        const row = ideaRow(page, T_I1);
        await expect(row).toContainText("circa 18 €");
        const rows = await ideasOfNest(ctx);
        expect(rows).toHaveLength(1);
        expect(rows[0]!.price_cents).toBe(1800);
        expect(rows[0]!.shop_name).toBe("Feltrinelli");
      });
    } finally {
      shop.close();
    }
  });
});
