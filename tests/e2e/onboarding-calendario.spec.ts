import { expect, test, type Locator, type Page } from "@playwright/test";
import {
  STANDARD_FAKE_ACCOUNT,
  fakeCalendar,
  fakeCalendarConfigured,
  fakeCalendarSkipReason,
} from "../fixtures/calendar-fake";
import {
  admin,
  button,
  isMobile,
  LAURA,
  link,
  openStep,
  signIn,
  steps,
  text,
  visible,
  withCreator,
  type Creator,
} from "../fixtures/primo-avvio";
import { createThrowawayUser } from "../fixtures/throwaway-user";

// First start, step 3 «Porta qui il tuo calendario» (A21 #554 CA-11..CA-14;
// still valid criteria of #37). The provider is the fake one.

test.use({ locale: "it-IT", timezoneId: "Europe/Rome" });

const PATH = "/onboarding/calendario";
const TITLE = "Porta qui il tuo calendario";
const DAY = 24 * 60 * 60 * 1000;

const collega = (page: Page, name: string) => button(page, `Collega ${name}`);
const rows = (page: Page) =>
  page.getByRole("list", { name: "Calendari da collegare" }).locator("li");

/** Boards of A21: sign of 24 px and 20 px of space before the text (#1152). */
async function expectTextColumn(page: Page) {
  for (const row of await rows(page).all()) {
    await expect
      .poll(() =>
        row.evaluate((el) => {
          const name = el.querySelector(".riga-collega__nome")!;
          return Math.round(
            name.getBoundingClientRect().left - el.getBoundingClientRect().left,
          );
        }),
      )
      .toBe(44);
    // On the phone the page margin is 24: the text starts at x = 68.
    if (isMobile()) {
      const box = await row.locator(".riga-collega__nome").boundingBox();
      expect(Math.round(box!.x)).toBe(68);
    }
  }
}

/** The sprite symbol drawn by the notice. */
const noticeIcon = (alert: Locator) => alert.locator("svg use");

function needsFake() {
  test.skip(!fakeCalendarConfigured(), fakeCalendarSkipReason);
}

function eventsFrom(firstDay: number, count: number, prefix: string) {
  return Array.from({ length: count }, (_, i) => {
    const start = new Date(Date.now() + (firstDay + i) * DAY);
    return {
      id: `${prefix}-${i}`,
      title: `Impegno ${prefix} ${i}`,
      startsAt: start.toISOString(),
      endsAt: new Date(start.getTime() + 3_600_000).toISOString(),
    };
  });
}

async function open(page: Page, { user }: Creator, baseURL?: string) {
  await signIn(page, user, baseURL);
  await openStep(page, PATH, TITLE);
}

test("CA-11: righe, promesse, «Più tardi» e «Continua senza calendario»", async ({
  page,
  baseURL,
}) => {
  await withCreator("couple", [LAURA], async (creator) => {
    await open(page, creator, baseURL);
    await expect(page).toHaveTitle(`FamilyNest · ${TITLE}`);
    await expect(text(page, "Le tue giornate")).toBeVisible();
    await expect(steps(page, 3, 4)).toBeVisible();
    await expect(rows(page)).toHaveCount(3);
    await expect(rows(page).nth(2)).toContainText("iCloud");
    await expect(rows(page).nth(2)).toContainText("Calendario di iPhone e Mac");
    await expect(rows(page).nth(0)).toContainText("Google Calendar");
    await expect(rows(page).nth(0)).toContainText("Calendario personale");
    await expect(rows(page).nth(1)).toContainText("Outlook");
    await expect(rows(page).nth(1)).toContainText(
      "Lavoro e calendari condivisi",
    );
    await expect(collega(page, "Google Calendar")).toBeVisible();
    await expectTextColumn(page);
    for (const line of [
      "Gli altri vedono solo che sei occupato",
      "Mai il titolo né il luogo degli impegni che arrivano da qui.",
      "Scegli dopo cosa tenere",
      "Da Impostazioni › Calendari collegati.",
    ]) {
      await expect(text(page, line)).toBeVisible();
    }
    await expect(page.getByText("In due direzioni")).toHaveCount(0);
    await expect(button(page, "Continua senza calendario")).toBeVisible();
    if (isMobile()) {
      await expect(link(page, "Più tardi")).toBeVisible();
      await expect(link(page, "Indietro")).toHaveAttribute(
        "href",
        "/onboarding/persone",
      );
    }
  });
});

test("CA-14: «Più tardi» (o il pulsante) porta a Invito con un adulto da invitare, a Pronto da solo", async ({
  page,
  baseURL,
}) => {
  const skip = () =>
    isMobile()
      ? link(page, "Più tardi")
      : button(page, "Continua senza calendario");
  await withCreator("family_with_children", [LAURA], async (creator) => {
    await open(page, creator, baseURL);
    await skip().click();
    await expect(page).toHaveURL(/\/onboarding\/invito$/);
  });
  await withCreator("single", [], async (creator) => {
    await page.context().clearCookies();
    await open(page, creator, baseURL);
    await expect(steps(page, 3, 3)).toBeVisible();
    await skip().click();
    await expect(page).toHaveURL(/\/onboarding\/pronto$/);
  });
});

test("CA-12: collegato, «Collegato», 12 impegni nelle prossime quattro settimane, «Continua», niente «Più tardi»", async ({
  page,
  baseURL,
}) => {
  test.setTimeout(60_000);
  needsFake();
  const fake = fakeCalendar(baseURL as string);
  await withCreator("single", [], async (creator) => {
    const userId = creator.user.id;
    try {
      await fake.setup({
        userId,
        ...STANDARD_FAKE_ACCOUNT,
        provider: "outlook",
        nextConsent: true,
      });
      await fake.setEvents({
        userId,
        email: STANDARD_FAKE_ACCOUNT.email,
        provider: "outlook",
        calendarId: "personale",
        events: [...eventsFrom(1, 12, "vicino"), ...eventsFrom(35, 3, "dopo")],
      });
      await open(page, creator, baseURL);
      await collega(page, "Outlook").click();
      await page.getByRole("link", { name: "Consenti", exact: true }).click();
      await expect(rows(page).nth(1)).toContainText("Collegato");
      await fake.sync(userId);
      await openStep(page, PATH, TITLE);
      await expect(rows(page).nth(1)).toContainText(
        "12 impegni nelle prossime quattro settimane",
        { timeout: 15_000 },
      );
      await expect(button(page, "Continua")).toBeVisible();
      await expect(link(page, "Più tardi")).toHaveCount(0);
      await expect(collega(page, "Outlook")).toHaveCount(0);
      // Another adult never sees this account (#37 CA-22).
      const accounts = await admin()
        .from("calendar_accounts")
        .select("member_id")
        .eq("household_id", creator.householdId);
      expect(accounts.data).toHaveLength(1);
    } finally {
      await fake.reset(userId);
    }
  });
});

test("CA-13: un ritorno con errore mostra l'avviso col fuoco, «Riprova» sulla riga e lascia continuare", async ({
  page,
  baseURL,
}) => {
  needsFake();
  const fake = fakeCalendar(baseURL as string);
  await withCreator("single", [], async (creator) => {
    try {
      await fake.setup({
        userId: creator.user.id,
        ...STANDARD_FAKE_ACCOUNT,
        nextConsent: true,
      });
      await open(page, creator, baseURL);
      await collega(page, "Google Calendar").click();
      await page.getByRole("link", { name: "Nega", exact: true }).click();
      const alert = page
        .getByRole("alert")
        .filter({ hasText: "collegare Google" });
      await expect(alert).toHaveText(
        "Non siamo riusciti a collegare Google. Riprova o salta questo passo.",
      );
      await expect(alert).toBeFocused();
      // The triangle of the boards, not the default circle (#1152).
      await expect(noticeIcon(alert)).toHaveAttribute(
        "href",
        "#i-triangle-alert",
      );
      await expect(
        rows(page)
          .nth(0)
          .getByRole("button", { name: /Riprova/ }),
      ).toBeVisible();
      await expect(button(page, "Continua senza calendario")).toBeEnabled();
      // Nothing secret in the address.
      expect(new URL(page.url()).search).toBe("");
    } finally {
      await fake.reset(creator.user.id);
    }
  });
});

test("senza connessione l'avviso lo dice e le righe sono inattive", async ({
  page,
  baseURL,
  context,
}) => {
  await withCreator("single", [], async (creator) => {
    await open(page, creator, baseURL);
    await context.setOffline(true);
    const alert = page.getByRole("alert").filter({ hasText: "Sei offline" });
    await expect(alert).toBeVisible();
    await expect(noticeIcon(alert)).toHaveAttribute("href", "#i-wifi-off");
    await expect(collega(page, "Google Calendar")).toHaveAttribute(
      "aria-disabled",
      "true",
    );
    await context.setOffline(false);
    await expect(page.getByText("Sei offline")).toHaveCount(0);
  });
});

test("#37 CA-14..16, #555 CA-28: chi è entrato con un invito ha «Passo 2 di 2», nessuna freccia e finisce in /oggi", async ({
  page,
  baseURL,
}) => {
  await withCreator("couple", [LAURA], async (creator) => {
    const invite = await admin()
      .from("invitations")
      .insert({
        household_id: creator.householdId,
        member_id: creator.members["Laura"]!,
        invited_by_member_id: creator.members["Marco"]!,
      })
      .select("token")
      .single();
    if (invite.error) throw new Error("Invito di prova non creato");
    const laura = await createThrowawayUser("Laura Bianchi");
    try {
      const accepted = await laura.client.rpc("accept_invitation_with_color", {
        p_token: invite.data.token,
        p_color: "glicine",
      });
      if (accepted.error) throw new Error("Invito di prova non accettato");
      await signIn(page, laura, baseURL);
      await openStep(page, PATH, TITLE);
      await expect(steps(page, 2, 2)).toBeVisible();
      await expect(
        page.getByRole("link", { name: "Indietro" }).filter(visible),
      ).toHaveCount(0);
      await button(page, "Continua senza calendario").click();
      await expect(page).toHaveURL(/\/oggi/);
    } finally {
      await laura.remove();
    }
  });
});
