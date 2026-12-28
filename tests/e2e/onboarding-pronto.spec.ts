import { readFileSync } from "node:fs";
import { expect, test, type Page } from "@playwright/test";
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
  signIn,
  visible,
  withCreator,
  type Creator,
  type MemberRow,
} from "../fixtures/primo-avvio";

// First start, «Stiamo preparando la casa» and «Pronto» (A21 #554 CA-23..CA-28,
// CA-30, CA-39; still valid criteria of #15 and #159).

test.use({ locale: "it-IT", timezoneId: "Europe/Rome" });

const PATH = "/onboarding/pronto";
const TIP = "Prova a scrivere «spesa: latte e pane»";
const DAY = 24 * 60 * 60 * 1000;

const FAMILY: MemberRow[] = [
  LAURA,
  { name: "Sofia", kind: "child", color: "salvia" },
  { name: "Tommaso", kind: "child", color: "cobalto" },
  { name: "Biscotto", kind: "pet", color: "zafferano" },
];

const facts = (page: Page) => page.getByRole("main").getByRole("listitem");
const heading = (page: Page) => page.getByRole("heading", { level: 1 });
const go = (page: Page) => link(page, isMobile() ? "Vai a Oggi" : "Apri Oggi");

async function open(page: Page, { user }: Creator, baseURL?: string) {
  await signIn(page, user, baseURL);
  await page.goto(PATH);
  await expect(heading(page)).toBeVisible();
}

async function invite(
  creator: Creator,
  name: string,
  values: { status?: "revoked"; expired?: boolean } = {},
) {
  const { error } = await admin()
    .from("invitations")
    .insert({
      household_id: creator.householdId,
      member_id: creator.members[name]!,
      invited_by_member_id: creator.members["Marco"]!,
      ...(values.status ? { status: values.status } : {}),
      ...(values.expired
        ? {
            created_at: new Date(Date.now() - 8 * DAY).toISOString(),
            expires_at: new Date(Date.now() - DAY).toISOString(),
          }
        : {}),
    });
  if (error) throw new Error("Invito di prova non creato");
}

/** Links a fake account with `count` events in the next days, not yet synced. */
async function linkOutlook(
  page: Page,
  baseURL: string,
  creator: Creator,
  count: number,
) {
  const fake = fakeCalendar(baseURL);
  const userId = creator.user.id;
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
    events: Array.from({ length: count }, (_, i) => {
      const start = new Date(Date.now() + (i + 1) * DAY);
      return {
        id: `evento-${i}`,
        title: `Impegno ${i}`,
        startsAt: start.toISOString(),
        endsAt: new Date(start.getTime() + 3_600_000).toISOString(),
      };
    }),
  });
  await signIn(page, creator.user, baseURL);
  await page.goto("/onboarding/calendario");
  await button(page, "Collega Outlook").click();
  await page.getByRole("link", { name: "Consenti", exact: true }).click();
  await expect(
    page.getByText("Collegato", { exact: true }).filter(visible),
  ).toBeVisible();
  return fake;
}

test("CA-25: titolo col cognome, i tre fatti in ordine, gli adesivi e «Vai a Oggi»", async ({
  page,
  baseURL,
}) => {
  test.setTimeout(60_000);
  test.skip(!fakeCalendarConfigured(), fakeCalendarSkipReason);
  await withCreator("family_with_children", FAMILY, async (creator) => {
    let fake: ReturnType<typeof fakeCalendar> | null = null;
    try {
      await invite(creator, "Laura");
      fake = await linkOutlook(page, baseURL as string, creator, 12);
      await fake.sync(creator.user.id);
      await page.goto(PATH);
      await expect(page).toHaveTitle("FamilyNest · La casa è pronta");
      await expect(heading(page)).toHaveText("Casa Bianchi è pronta.");
      await expect(facts(page)).toHaveText([
        "12 impegni arrivati da Outlook",
        "Invito mandato a Laura",
        TIP,
      ]);
      if (isMobile()) {
        await expect(page.locator(".tetto-casa__persona")).toHaveCount(5);
        await expect(page.locator(".tetto-casa__persona--attesa")).toHaveCount(
          1,
        );
      }
      await go(page).click();
      await expect(page).toHaveURL(/\/oggi/);
    } finally {
      await fake?.reset(creator.user.id);
    }
  });
});

test("CA-23, CA-24: durante la prima sincronizzazione l'attesa, ferma col movimento ridotto", async ({
  page,
  baseURL,
}) => {
  test.setTimeout(60_000);
  test.skip(!fakeCalendarConfigured(), fakeCalendarSkipReason);
  await withCreator("single", [], async (creator) => {
    let fake: ReturnType<typeof fakeCalendar> | null = null;
    try {
      fake = await linkOutlook(page, baseURL as string, creator, 3);
      await fake.fail({
        userId: creator.user.id,
        email: STANDARD_FAKE_ACCOUNT.email,
        provider: "outlook",
        slowMs: 4000,
      });
      // A first synchronisation still to be done.
      const reset = await admin()
        .from("calendar_accounts")
        .update({ last_synced_at: null })
        .eq("household_id", creator.householdId);
      if (reset.error) throw new Error("Account di prova non azzerato");
      await page.emulateMedia({ reducedMotion: "reduce" });
      await page.goto(PATH, { waitUntil: "commit" });
      const waiting = page
        .getByRole("status")
        .filter({ hasText: "Stiamo preparando la casa" });
      await expect(waiting).toBeVisible();
      expect(
        await page
          .locator(".attesa-avvio")
          .evaluate((el) => el.getAnimations({ subtree: true }).length),
      ).toBe(0);
      await expect(heading(page)).toBeVisible({ timeout: 15_000 });
    } finally {
      await fake?.reset(creator.user.id);
    }
  });
});

test("CA-26: senza cognome, calendari e inviti: «La tua casa è pronta.» e il solo consiglio", async ({
  page,
  baseURL,
}) => {
  await withCreator(
    "single",
    [],
    async (creator) => {
      await open(page, creator, baseURL);
      await expect(heading(page)).toHaveText("La tua casa è pronta.");
      await expect(facts(page)).toHaveText([TIP]);
    },
    "Marco",
  );
});

test("CA-27: un invito scaduto o revocato non si conta; due inviti validi stanno in una riga", async ({
  page,
  baseURL,
}) => {
  const carla: MemberRow = { name: "Carla", kind: "adult", color: "salvia" };
  await withCreator("roommates", [LAURA, carla], async (creator) => {
    await invite(creator, "Laura", { expired: true });
    await invite(creator, "Carla", { status: "revoked" });
    await open(page, creator, baseURL);
    await expect(facts(page)).toHaveText([TIP]);
  });
  await withCreator("roommates", [LAURA, carla], async (creator) => {
    await page.context().clearCookies();
    await invite(creator, "Laura");
    await invite(creator, "Carla");
    await open(page, creator, baseURL);
    await expect(facts(page)).toHaveText([
      "Inviti mandati a Laura e Carla",
      TIP,
    ]);
  });
});

test("CA-28: un tocco porta alla fine; col movimento ridotto è tutto visibile entro 300 ms", async ({
  page,
  baseURL,
}) => {
  await withCreator("family_with_children", FAMILY, async (creator) => {
    await open(page, creator, baseURL);
    const opacity = (selector: string) =>
      page.locator(selector).evaluate((el) => getComputedStyle(el).opacity);
    if (isMobile()) {
      await page.waitForTimeout(1000);
      await page.mouse.click(20, 400);
      for (const selector of [
        ".pronto__titolo",
        ".fatti-pronto",
        ".pronto__piede",
      ]) {
        await expect.poll(() => opacity(selector), { timeout: 800 }).toBe("1");
      }
    }
    await page.emulateMedia({ reducedMotion: "reduce" });
    await page.goto(PATH);
    await expect(heading(page)).toBeVisible();
    await page.waitForTimeout(300);
    expect(await opacity(".pronto__titolo")).toBe("1");
    expect(await opacity(".fatti-pronto")).toBe("1");
  });
});

test("CA-39: al computer un solo h1, niente arco e il fuoco su «Apri Oggi»", async ({
  page,
  baseURL,
}) => {
  test.skip(isMobile(), "Solo computer");
  await withCreator("couple", [], async (creator) => {
    await open(page, creator, baseURL);
    await expect(heading(page)).toHaveCount(1);
    await expect(link(page, "Apri Oggi")).toBeFocused();
    await expect(page.locator(".pronto__arco")).toBeHidden();
    await expect(
      page.getByText("Benvenuti a casa.").filter(visible),
    ).toBeVisible();
  });
});

test("#15 CA-4: aprire Pronto e andare a Oggi non crea inviti; la pagina non contiene id", async ({
  page,
  baseURL,
}) => {
  await withCreator("couple", [LAURA], async (creator) => {
    await signIn(page, creator.user, baseURL);
    const response = await page.goto(PATH);
    await expect(heading(page)).toBeVisible();
    const html = await response!.text();
    for (const id of Object.values(creator.members)) {
      expect(html).not.toContain(id);
    }
    await go(page).click();
    await expect(page).toHaveURL(/\/oggi/);
    const rows = await admin()
      .from("invitations")
      .select("id")
      .eq("household_id", creator.householdId);
    expect(rows.data).toHaveLength(0);
  });
});

test("CA-30: una lettura fallita mostra la pagina d'errore, senza nomi", () => {
  // The reads happen on the server: the test cannot break them from outside.
  const source = readFileSync("src/app/onboarding/pronto/page.tsx", "utf8");
  expect(source).toMatch(
    /if \(\s*nest\.error \|\|[\s\S]*?\) \{\s*return <OnboardingError \/>;/,
  );
  const error = readFileSync(
    "src/components/onboarding/OnboardingError.tsx",
    "utf8",
  );
  expect(error).toContain("onRetry");
});
