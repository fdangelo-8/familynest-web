import { expect, test } from "@playwright/test";
import {
  STANDARD_FAKE_ACCOUNT,
  fakeCalendar,
  fakeCalendarConfigured,
  fakeCalendarSkipReason,
} from "../fixtures/calendar-fake";
import {
  button,
  LAURA,
  signIn,
  visible,
  withCreator,
} from "../fixtures/primo-avvio";
import { heading, snap, snapBoth } from "./primo-avvio-helpers";

// First start, step 3 «Porta qui il tuo calendario» (A21 #554), at 390 and
// 1280 px. The provider is the fake one.

test.use({
  locale: "it-IT",
  timezoneId: "Europe/Rome",
  reducedMotion: "reduce",
});

const TITLE = "Porta qui il tuo calendario";
const PATH = "/onboarding/calendario";
const DAY = 24 * 60 * 60 * 1000;

test("nessun collegamento e senza rete", async ({ page, baseURL, context }) => {
  await withCreator("couple", [LAURA], async ({ user }) => {
    await signIn(page, user, baseURL);
    await page.goto(PATH);
    await heading(page, TITLE);
    await page.waitForLoadState("networkidle");
    await snapBoth(page, "iniziale-amministratore");
    await context.setOffline(true);
    await expect(
      page.getByRole("alert").filter({ hasText: "Sei offline" }),
    ).toBeVisible();
    await snap(page, "offline");
    await context.setOffline(false);
  });
});

test("collegamento non riuscito e collegato", async ({ page, baseURL }) => {
  test.skip(!fakeCalendarConfigured(), fakeCalendarSkipReason);
  const fake = fakeCalendar(baseURL as string);
  await withCreator("couple", [LAURA], async ({ user }) => {
    const userId = user.id;
    try {
      await fake.setup({ userId, ...STANDARD_FAKE_ACCOUNT, nextConsent: true });
      await signIn(page, user, baseURL);
      await page.goto(PATH);
      await heading(page, TITLE);
      await button(page, "Collega Google Calendar").click();
      await page.getByRole("link", { name: "Nega", exact: true }).click();
      await expect(
        page.getByRole("alert").filter({ hasText: "collegare Google" }),
      ).toBeFocused();
      await snap(page, "errore-generico");

      await fake.setup({ userId, ...STANDARD_FAKE_ACCOUNT, nextConsent: true });
      await fake.setEvents({
        userId,
        email: STANDARD_FAKE_ACCOUNT.email,
        provider: "google",
        calendarId: "personale",
        events: Array.from({ length: 12 }, (_, i) => {
          const start = new Date(Date.now() + (i + 1) * DAY);
          return {
            id: `evento-${i}`,
            title: `Impegno ${i}`,
            startsAt: start.toISOString(),
            endsAt: new Date(start.getTime() + 3_600_000).toISOString(),
          };
        }),
      });
      await page.goto(PATH);
      await page
        .getByRole("button", { name: /Google/ })
        .filter(visible)
        .click();
      await page.getByRole("link", { name: "Consenti", exact: true }).click();
      await expect(
        page.getByText("Collegato", { exact: true }).filter(visible),
      ).toBeVisible();
      await fake.sync(userId);
      await page.goto(PATH);
      await expect(
        page
          .getByText("12 impegni nelle prossime quattro settimane")
          .filter(visible),
      ).toBeVisible({ timeout: 15_000 });
      await snapBoth(page, "collegato");
    } finally {
      await fake.reset(userId);
    }
  });
});
