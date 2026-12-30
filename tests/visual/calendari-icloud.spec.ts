import { expect, test, type Page } from "@playwright/test";
import { ICLOUD } from "../fixtures/calendari-collegati";
import {
  GOOGLE,
  FIXED_NOW,
  answerConsent,
  connectFromEmptyState,
  openCalendars,
  openConnectSheet,
  openSheet,
  putAccountIn,
  settled,
  shoot,
  withUser,
  type Ctx,
} from "../fixtures/calendari-collegati-visuale";
import {
  WRONG_PASSWORD,
  send,
  sheetOf,
  passwordField,
} from "../fixtures/calendari-icloud";
import { setAspetto } from "../fixtures/tema";

// iCloud in «Calendari collegati» (#36, docs/specifiche/36-icloud-grafica.md):
// the sheet «Collega iCloud» with its errors, the reconnect variant, the page
// of the account and the notice after «Scollega», at 390 and 1280 px, light and
// dark. The empty state, the sheet of the «+» and the first start have their
// references in the specs of those pages.

test.use({
  locale: "it-IT",
  timezoneId: "Europe/Rome",
  reducedMotion: "reduce",
});

test.describe.configure({ timeout: 120_000 });

test.beforeEach(async ({ page }) => {
  await page.clock.setFixedTime(FIXED_NOW);
});

/** The same state in the light and in the dark theme. */
async function shootBoth(page: Page, name: string, fullPage = false) {
  await shoot(page, `${name}.png`, fullPage);
  await setAspetto(page, "scuro");
  await shoot(page, `${name}-scuro.png`, fullPage);
  await setAspetto(page, null);
}

const prepareICloud = (ctx: Ctx) =>
  ctx.fake.setup({ userId: ctx.user.id, ...ICLOUD });

function openICloudSheet(page: Page) {
  return openSheet(
    page,
    () => page.getByRole("button", { name: "Collega iCloud", exact: true }),
    "Collega iCloud",
  );
}

/** Links the fake iCloud with the sheet; ends on the page of the account. */
async function linkICloud(page: Page, ctx: Ctx) {
  await prepareICloud(ctx);
  await openCalendars(page, "empty");
  await openICloudSheet(page);
  await send(sheetOf(page), ICLOUD.appPassword);
  await page.waitForURL(/\/calendari-collegati\/account\//);
  await ctx.fake.sync(ctx.user.id);
}

test("stato vuoto, scuro", async ({ page }) => {
  await withUser(page, async () => {
    await openCalendars(page, "empty");
    await setAspetto(page, "scuro");
    await shoot(page, "icloud-vuoto-scuro.png");
  });
});

test("foglio del «+», scuro", async ({ page }) => {
  await withUser(page, async (ctx) => {
    await openCalendars(page, "empty");
    await connectFromEmptyState(page, "Google");
    await answerConsent(page);
    await settled(page, ctx);
    await expect(
      page.getByRole("link", { name: new RegExp(`^${GOOGLE.name} di `) }),
    ).toBeVisible();
    await openConnectSheet(page);
    await setAspetto(page, "scuro");
    await shoot(page, "icloud-foglio-collega-scuro.png", false);
  });
});

test("foglio «Collega iCloud»: vuoto, errori dei campi, rifiuto", async ({
  page,
}) => {
  await withUser(page, async (ctx) => {
    await prepareICloud(ctx);
    await openCalendars(page, "empty");
    const sheet = await openICloudSheet(page);
    // As it opens: the focus is on the mail.
    await shootBoth(page, "icloud-foglio-apertura");
    // The top of the body. Which box scrolls differs between the sheet and
    // the window, and the title of the window never moves: every box around
    // the sentence under it goes back to the start.
    await sheet
      .getByText("Apple non ha un accesso con un tocco", { exact: false })
      .evaluate((node) => {
        for (let el = node.parentElement; el; el = el.parentElement) {
          el.scrollTop = 0;
        }
      });
    await shootBoth(page, "icloud-foglio-cima");

    await sheet
      .getByRole("button", { name: "Collega iCloud", exact: true })
      .click();
    await expect(
      sheet.getByText("Incolla la password per app", { exact: false }),
    ).toBeVisible();
    await passwordField(sheet).scrollIntoViewIfNeeded();
    await shootBoth(page, "icloud-foglio-errori-campi");

    await send(sheet, WRONG_PASSWORD);
    const alert = sheet.getByRole("alert");
    await expect(alert).toContainText("Apple non ha accettato");
    await alert.scrollIntoViewIfNeeded();
    await shootBoth(page, "icloud-foglio-rifiuto");
  });
});

test("foglio «Collega iCloud»: senza rete", async ({ page, context }) => {
  await withUser(page, async () => {
    await openCalendars(page, "empty");
    const sheet = await openICloudSheet(page);
    await context.setOffline(true);
    await expect(
      sheet.getByText("Sei offline: per collegare iCloud", { exact: false }),
    ).toBeVisible();
    await shootBoth(page, "icloud-foglio-offline");
    await context.setOffline(false);
  });
});

test("elenco, pagina dell'account e «Scollega»", async ({ page }) => {
  await withUser(page, async (ctx) => {
    await linkICloud(page, ctx);
    await page.context().clearCookies({ name: "fn-calendar-link" });
    await openCalendarsWithICloud(page);
    await shootBoth(page, "icloud-elenco", true);

    await page.getByRole("link", { name: /^iCloud di / }).click();
    await expect(page.getByRole("switch").first()).toBeVisible();
    await expect(page.locator('[aria-busy="true"]')).toHaveCount(0);
    await expect(page.getByText("Non salviamo", { exact: true })).toBeVisible();
    await expect(page.getByTestId("toast")).toHaveCount(0, {
      timeout: 15_000,
    });
    await shootBoth(page, "icloud-account", true);

    await page
      .getByRole("button", { name: "Scollega l'account iCloud" })
      .click();
    const dialog = page.getByRole("alertdialog");
    await expect(dialog).toBeVisible();
    await shootBoth(page, "icloud-dialogo-scollega");
    await dialog.getByRole("button", { name: "Scollega", exact: true }).click();
    await expect(
      page.getByText("cancella anche la password per app", { exact: false }),
    ).toBeVisible();
    await expect(page.getByTestId("toast")).toHaveCount(0, {
      timeout: 15_000,
    });
    await shootBoth(page, "icloud-scollegato");
  });
});

async function openCalendarsWithICloud(page: Page) {
  await page.goto("/calendari-collegati");
  await expect(page.getByRole("link", { name: /^iCloud di / })).toBeVisible();
  await page.evaluate(() => document.fonts.ready);
  await expect(page.locator('[aria-busy="true"]')).toHaveCount(0);
  await expect(page.getByTestId("toast")).toHaveCount(0);
}

test("«Ricollega iCloud»: avviso e foglio", async ({ page }) => {
  await withUser(page, async (ctx) => {
    await linkICloud(page, ctx);
    // Only this user's account: the other tests link the same fake mail.
    await putAccountIn(ctx, ICLOUD.email, {
      status: "reconnect",
      failingMinutesAgo: 5,
    });
    await page.context().clearCookies({ name: "fn-calendar-link" });
    await openCalendarsWithICloud(page);
    await shootBoth(page, "icloud-da-ricollegare", true);
    await openSheet(
      page,
      () => page.getByRole("button", { name: "Collega di nuovo", exact: true }),
      "Ricollega iCloud",
    );
    await shootBoth(page, "icloud-foglio-ricollega");
  });
});
