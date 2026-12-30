import { expect, test, type Page } from "@playwright/test";
import { holdNavigation } from "../fixtures/held-navigation";
import {
  FIXED_NOW,
  GOOGLE,
  OUTLOOK,
  answerConsent,
  connectFromEmptyState,
  linkBoth,
  openAccount,
  openBeforeSheet,
  openCalendars,
  openConnectSheet,
  putAccountIn,
  shoot,
  withUser,
  type Ctx,
} from "../fixtures/calendari-collegati-visuale";
import { waitForStreamReveal } from "../fixtures/stream-reveal";
import { setAspetto } from "../fixtures/tema";

// «Calendari collegati» (A12, #545; #34 part 1, #35): references of the list,
// of the page of an account and of the sheets at 390 and 1280 px, one per state
// of the specification. Every test makes a throwaway user, prepares the fake
// provider and links the accounts with the real path of the page. The times
// come from the server clock: they are put back to fixed ones before the shot
// (see freezeTimes). The whole-page error cannot be provoked from the browser
// (the read runs on the server): checked by hand, no reference.

test.use({
  locale: "it-IT",
  timezoneId: "Europe/Rome",
  reducedMotion: "reduce",
});

test.describe.configure({ timeout: 120_000 });

test.beforeEach(async ({ page }) => {
  await page.clock.setFixedTime(FIXED_NOW);
});

/**
 * The first synchronisation runs on the server after the answer of the return
 * route, and the page of the account never reads again by itself: rendered
 * before the end, it keeps «in attesa del primo aggiornamento» (#1239). The
 * redirect of that route is handed to the browser only when the
 * synchronisation is written.
 */
async function openAfterFirstSync(page: Page, ctx: Ctx) {
  await page.route(/\/calendari-collegati\/ritorno\//, async (route) => {
    const response = await route.fetch({ maxRedirects: 0 });
    await expect
      .poll(
        async () => {
          const { data } = await ctx.user.client
            .from("calendar_accounts")
            .select("last_synced_at")
            .eq("email", OUTLOOK.email);
          return data?.[0]?.last_synced_at ?? null;
        },
        { timeout: 30_000 },
      )
      .not.toBeNull();
    await route.fulfill({ response });
  });
}

test.describe("non collegato", () => {
  test("stato vuoto con «Google Calendar» e «Outlook»", async ({ page }) => {
    await withUser(page, async () => {
      await openCalendars(page, "empty");
      await shoot(page, "calendari-collegati-vuoto.png");
    });
  });

  test("foglio «Prima di collegare» (Outlook)", async ({ page }) => {
    await withUser(page, async () => {
      await openCalendars(page, "empty");
      await openBeforeSheet(page, "Outlook");
      await shoot(page, "calendari-collegati-foglio-prima.png", false);
    });
  });

  test("accesso annullato (Outlook)", async ({ page }) => {
    await withUser(page, async () => {
      await openCalendars(page, "empty");
      await connectFromEmptyState(page, "Outlook");
      await answerConsent(page, "Nega");
      // The page streams (loading.tsx): until React reveals it, the notice
      // can be twice in the DOM, one copy hidden.
      await waitForStreamReveal(page);
      await expect(page.getByText("annullato", { exact: false })).toBeVisible();
      await shoot(page, "calendari-collegati-annullato.png");
    });
  });

  test("l'azienda non permette app esterne (Outlook)", async ({ page }) => {
    await withUser(page, async () => {
      await openCalendars(page, "empty");
      await connectFromEmptyState(page, "Outlook");
      await answerConsent(page, "Serve l'approvazione dell'amministratore");
      await waitForStreamReveal(page);
      await expect(
        page.getByText("non permette di collegare app esterne", {
          exact: false,
        }),
      ).toBeVisible();
      await shoot(page, "calendari-collegati-approvazione.png");
    });
  });

  test("caricamento della pagina", async ({ page }) => {
    await withUser(page, async () => {
      // Only the real navigation is held, not the prefetch of the loading
      // shell; the click waits for that prefetch (fixtures/held-navigation.ts).
      const { release, clickWhenReady } = await holdNavigation(
        page,
        /\/calendari-collegati\?_rsc=/,
      );
      await page.goto("/profilo");
      await expect(
        page.getByRole("heading", { level: 1 }).locator("visible=true").first(),
      ).toBeVisible();
      await page.evaluate(() => document.fonts.ready);
      await clickWhenReady(
        page.getByRole("main").getByRole("link", {
          name: /^Calendari collegati/,
        }),
      );
      await expect(page.getByText("Caricamento in corso")).toBeAttached();
      await shoot(page, "calendari-collegati-caricamento.png", false);
      release();
      await expect(page).toHaveURL(/\/calendari-collegati$/);
      await expect(
        page.getByText("Nessun calendario collegato", { exact: true }),
      ).toBeVisible();
    });
  });
});

test.describe("collegato", () => {
  test("elenco con Outlook e Google", async ({ page }) => {
    await withUser(page, async (ctx) => {
      await linkBoth(page, ctx);
      await shoot(page, "calendari-collegati-collegato.png");
    });
  });

  test("pagina dell'account Google", async ({ page }) => {
    await withUser(page, async (ctx) => {
      await linkBoth(page, ctx);
      await openAccount(page, "Google");
      await shoot(page, "calendari-collegati-account.png");
    });
  });

  test("«Da ricollegare» e «In ritardo»", async ({ page }) => {
    await withUser(page, async (ctx) => {
      await linkBoth(page, ctx);
      await putAccountIn(ctx, OUTLOOK.email, {
        status: "reconnect",
        failingMinutesAgo: 5,
      });
      // Synchronised a moment ago, so the page does not synchronise again.
      await putAccountIn(ctx, GOOGLE.email, {
        status: "temporary_error",
        failingMinutesAgo: 30,
        syncedMinutesAgo: 1,
      });
      await openCalendars(page, "linked");
      await expect(
        page.getByRole("button", { name: "Collega di nuovo", exact: true }),
      ).toBeVisible();
      await shoot(page, "calendari-collegati-errori.png");
    });
  });

  test("offline", async ({ page, context }) => {
    await withUser(page, async (ctx) => {
      await linkBoth(page, ctx);
      await context.setOffline(true);
      await expect(page.getByText(/^Sei offline/)).toBeVisible();
      await shoot(page, "calendari-collegati-offline.png");
      await context.setOffline(false);
    });
  });
});

test.describe("fogli e dialoghi", () => {
  test("«Collega un altro calendario»", async ({ page }) => {
    await withUser(page, async (ctx) => {
      await linkBoth(page, ctx);
      await openConnectSheet(page);
      await shoot(page, "calendari-collegati-foglio-collega.png", false);
    });
  });

  // #1311: the ring of the keyboard focus on a row, clear of sign and pill.
  test("«Collega un altro calendario» con il fuoco da tastiera", async ({
    page,
  }) => {
    await withUser(page, async (ctx) => {
      await linkBoth(page, ctx);
      const sheet = await openConnectSheet(page);
      const outlook = sheet.getByRole("button", { name: "Collega Outlook" });
      await expect(
        sheet.getByRole("button", { name: "Collega Google Calendar" }),
      ).toBeFocused();
      await page.keyboard.press("Tab");
      await expect(outlook).toBeFocused();
      await page.mouse.move(0, 0);
      await shoot(page, "calendari-collegati-foglio-collega-fuoco.png", false);
      await setAspetto(page, "scuro");
      await expect(outlook).toBeFocused();
      await shoot(
        page,
        "calendari-collegati-foglio-collega-fuoco-scuro.png",
        false,
      );
    });
  });

  test("dialogo «Scollega»", async ({ page }) => {
    await withUser(page, async (ctx) => {
      await linkBoth(page, ctx);
      await openAccount(page, "Outlook");
      await page
        .getByRole("button", { name: "Scollega l'account Outlook" })
        .click();
      await expect(page.getByRole("alertdialog")).toBeVisible();
      await shoot(page, "calendari-collegati-dialogo-scollega.png", false);
    });
  });

  test("dopo «Scollega» di Outlook: avviso con i link a Microsoft", async ({
    page,
  }) => {
    await withUser(page, async (ctx) => {
      await linkBoth(page, ctx);
      await openAccount(page, "Outlook");
      await page
        .getByRole("button", { name: "Scollega l'account Outlook" })
        .click();
      await page
        .getByRole("alertdialog")
        .getByRole("button", { name: "Scollega", exact: true })
        .click();
      await expect(page.getByText("Account personale")).toBeVisible();
      await shoot(page, "calendari-collegati-scollegato.png", false);
      await setAspetto(page, "scuro");
      await shoot(page, "calendari-collegati-scollegato-scuro.png", false);
    });
  });

  test("toast «collegato» dopo il primo collegamento", async ({ page }) => {
    await withUser(page, async (ctx) => {
      await openCalendars(page, "empty");
      await connectFromEmptyState(page, "Outlook");
      await openAfterFirstSync(page, ctx);
      await answerConsent(page);
      await expect(
        page.getByText("collegato. Scegli quali calendari"),
      ).toBeVisible();
      await expect(page.getByText(/· aggiornato adesso$/)).toBeVisible();
      await shoot(page, "calendari-collegati-appena-collegato.png", false);
    });
  });
});
