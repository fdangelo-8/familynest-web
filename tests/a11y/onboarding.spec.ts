import AxeBuilder from "@axe-core/playwright";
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
  linkOutlook,
  signIn,
  withCreator,
  withUser,
  type MemberRow,
} from "../fixtures/primo-avvio";

// Accessibility of the first start (A21 #554 CA-40): axe on the four steps, the
// sheet, the waiting screen and «Pronto», in light and dark, at 390 and 1280 px
// (the two projects), and touch targets of 44 px on the phone.

test.use({
  locale: "it-IT",
  timezoneId: "Europe/Rome",
  reducedMotion: "reduce",
});

const FAMILY: MemberRow[] = [
  LAURA,
  { name: "Sofia", kind: "child", color: "salvia" },
  { name: "Biscotto", kind: "pet", color: "zafferano" },
];

async function expectClean(page: Page) {
  for (const colorScheme of ["light", "dark"] as const) {
    await page.emulateMedia({ colorScheme, reducedMotion: "reduce" });
    const results = await new AxeBuilder({ page }).analyze();
    expect(
      results.violations
        .filter((v) => ["serious", "critical"].includes(v.impact ?? ""))
        .map((v) => ({ id: v.id, nodes: v.nodes.map((n) => n.target) })),
      colorScheme,
    ).toEqual([]);
  }
  const duplicated = await page.evaluate(() => {
    const ids = Array.from(document.querySelectorAll("[id]"), (el) => el.id);
    return ids.filter((id, i) => ids.indexOf(id) !== i);
  });
  expect(duplicated).toEqual([]);
}

/** The point 21 px from the centre in each direction still hits the control. */
async function expectTarget(control: Locator) {
  if (!isMobile()) return;
  await control.scrollIntoViewIfNeeded();
  const missed = await control.evaluate((el) => {
    const box = el.getBoundingClientRect();
    const x = box.left + box.width / 2;
    const y = box.top + box.height / 2;
    return [
      [x - 21, y],
      [x + 21, y],
      [x, y - 21],
      [x, y + 21],
    ].filter(([px, py]) => {
      const hit = document.elementFromPoint(px!, py!);
      // The whole row of a service answers for its pill.
      const area = el.closest(".riga-collega") ?? el;
      return !hit || !area.contains(hit);
    }).length;
  });
  expect(missed, await control.innerText()).toBe(0);
}

async function expectHeading(page: Page, title: string | RegExp) {
  await expect(page.getByRole("heading", { level: 1 })).toHaveText(title);
  await expect(page.getByRole("heading", { level: 1 })).toHaveCount(1);
}

test("passo 1: axe e aree di tocco", async ({ page, baseURL }) => {
  await withUser("Marco Bianchi", async (user) => {
    await signIn(page, user, baseURL);
    await page.goto("/onboarding");
    await expectHeading(page, "Chi vive con te?");
    await expectTarget(page.getByRole("radio").first());
    await expectClean(page);
    await page.getByRole("radio", { name: /In famiglia/ }).click();
    await expectTarget(button(page, "Continua"));
    await expectClean(page);
  });
});

test("passi 2 e 3: axe, foglio «Aggiungi» e aree di tocco", async ({
  page,
  baseURL,
}) => {
  await withCreator("family_with_children", FAMILY, async ({ user }) => {
    await signIn(page, user, baseURL);
    await page.goto("/onboarding/persone");
    await expectHeading(page, "Chi c'è nel tuo Nest?");
    await expectClean(page);
    const add = page
      .getByRole("button", { name: "Aggiungi una persona o un animale" })
      .filter({ visible: true });
    if (isMobile()) {
      await expectTarget(add);
      await expectTarget(
        page
          .getByRole("list", { name: "Persone del Nest" })
          .locator("button")
          .first(),
      );
    }
    await add.click();
    await expect(page.getByRole("dialog")).toBeVisible();
    await expectClean(page);

    await page.goto("/onboarding/calendario");
    await expectHeading(page, "Porta qui il tuo calendario");
    await expectClean(page);
    if (isMobile()) {
      await expectTarget(button(page, "Collega Google Calendar"));
      await expectTarget(link(page, "Più tardi"));
    }
  });
});

test("CA-40: «Stiamo preparando la casa»: axe in chiaro e al buio", async ({
  page,
  baseURL,
}) => {
  test.setTimeout(60_000);
  test.skip(!fakeCalendarConfigured(), fakeCalendarSkipReason);
  await withCreator("single", [], async (creator) => {
    let fake: ReturnType<typeof fakeCalendar> | null = null;
    try {
      fake = await linkOutlook(page, baseURL as string, creator, 3);
      // A slow provider and a first synchronisation still to be done keep the
      // waiting screen up (at most 10 seconds) while axe reads it twice.
      await fake.fail({
        userId: creator.user.id,
        email: STANDARD_FAKE_ACCOUNT.email,
        provider: "outlook",
        slowMs: 9000,
      });
      const reset = await admin()
        .from("calendar_accounts")
        .update({ last_synced_at: null })
        .eq("household_id", creator.householdId);
      if (reset.error) throw new Error("Account di prova non azzerato");
      await page.goto("/onboarding/pronto", { waitUntil: "commit" });
      const waiting = page
        .getByRole("status")
        .filter({ hasText: "Stiamo preparando la casa" });
      await expect(waiting).toBeVisible();
      await expectClean(page);
      // Both scans ran on the waiting screen, not on «Pronto».
      await expect(waiting).toBeVisible({ timeout: 0 });
      await expect(page.getByRole("heading", { level: 1 })).toHaveCount(0);
    } finally {
      await fake?.reset(creator.user.id);
    }
  });
});

test("passo 4, il suo foglio e Pronto: axe e aree di tocco", async ({
  page,
  baseURL,
}) => {
  await withCreator("couple", [LAURA], async ({ user }) => {
    await signIn(page, user, baseURL);
    await page.goto("/onboarding/invito");
    await expectHeading(page, "Invita Laura");
    await expectClean(page);
    if (isMobile()) await expectTarget(button(page, "Lo faccio dopo"));
    await button(page, "Manda il link a Laura").click();
    const sheet = page.getByRole("dialog");
    await expect(sheet).toBeVisible();
    await expectTarget(sheet.getByRole("button", { name: "Copia il link" }));
    await expectTarget(sheet.getByRole("button", { name: "Condividi" }));
    await expectClean(page);

    await page.goto("/onboarding/pronto");
    await expectHeading(page, "Casa Bianchi è pronta.");
    await expectTarget(link(page, isMobile() ? "Vai a Oggi" : "Apri Oggi"));
    await expectClean(page);
  });
});
