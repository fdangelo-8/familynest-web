import AxeBuilder from "@axe-core/playwright";
import { expect, test, type Locator, type Page } from "@playwright/test";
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
  withUser,
} from "../fixtures/calendari-collegati-visuale";
import { waitForStreamReveal } from "../fixtures/stream-reveal";

// Accessibility of «Calendari collegati» (A12, #545; #34 part 1, #35). axe on
// every state (empty, notices, list, page of an account, «Da ricollegare»,
// offline, loading, the two sheets, the «Scollega» dialog), the names of the
// dialogs and of the controls, the order and the ring of the focus, Esc and
// the return of the focus, and the 44 px touch areas at 390 px. Every test
// makes a throwaway user and links the fake accounts with the real path.

test.use({
  locale: "it-IT",
  timezoneId: "Europe/Rome",
  reducedMotion: "reduce",
});

test.describe.configure({ timeout: 120_000 });

test.beforeEach(async ({ page }) => {
  await page.clock.setFixedTime(FIXED_NOW);
});

async function axe(page: Page) {
  const results = await new AxeBuilder({ page }).analyze();
  expect(
    results.violations
      .filter((v) => ["serious", "critical"].includes(v.impact ?? ""))
      .map((v) => ({ id: v.id, nodes: v.nodes.map((n) => n.target) })),
  ).toEqual([]);
}

/** The alerts of the page (the route announcer of Next is a `role="alert"` too). */
const alerts = (page: Page) =>
  page.locator('[role="alert"]:not(#__next-route-announcer__)');

async function focusRingVisible(page: Page) {
  return page.evaluate(() => {
    const el = document.activeElement as HTMLElement | null;
    if (!el || el === document.body) return false;
    const s = getComputedStyle(el);
    return (
      (s.outlineStyle !== "none" && parseFloat(s.outlineWidth) > 0) ||
      s.boxShadow !== "none"
    );
  });
}

/** True when the 44 x 44 area around the centre of the element hits it. */
async function hasTouchArea(page: Page, target: Locator) {
  const box = await target.boundingBox();
  expect(box).not.toBeNull();
  const cx = box!.x + box!.width / 2;
  const cy = box!.y + box!.height / 2;
  const handle = await target.elementHandle();
  return page.evaluate(
    ({ x, y, el }) =>
      [
        [x - 21, y],
        [x + 21, y],
        [x, y - 21],
        [x, y + 21],
      ].every(([px, py]) => {
        const hit = document.elementFromPoint(px!, py!);
        return !!hit && (el!.contains(hit) || hit.contains(el!));
      }),
    { x: cx, y: cy, el: handle },
  );
}

async function expectTouchAreas(page: Page, targets: Locator[]) {
  for (const target of targets) {
    await target.scrollIntoViewIfNeeded();
    expect(await hasTouchArea(page, target), String(target)).toBe(true);
  }
}

const pill = (page: Page, service: string) =>
  page.getByRole("button", { name: `Collega ${service}`, exact: true });

test.describe("non collegato", () => {
  test("axe sullo stato vuoto e sugli avvisi del ritorno dal fornitore", async ({
    page,
  }) => {
    await withUser(page, async () => {
      await openCalendars(page, "empty");
      await expect(page.locator("h1:visible")).toHaveCount(1);
      await axe(page);

      // Denied: the notice is announced at once (CA-7).
      await connectFromEmptyState(page, "Outlook");
      await answerConsent(page, "Nega");
      // No hidden streaming copy of the notice left (`alerts` is a CSS locator).
      await waitForStreamReveal(page);
      await expect(alerts(page)).toContainText("annullato");
      await axe(page);
    });
  });

  test("tastiera: le pillole «Collega» hanno il ring e l'area di tocco", async ({
    page,
  }, testInfo) => {
    await withUser(page, async () => {
      await openCalendars(page, "empty");
      const google = pill(page, "Google Calendar");
      const outlook = pill(page, "Outlook");
      // In the page the order is Google, then Outlook.
      await google.focus();
      await page.keyboard.press("Tab");
      await expect(outlook).toBeFocused();
      // The ring is drawn on the ::before that covers the whole row.
      await expect(outlook).toHaveJSProperty("tagName", "BUTTON");
      expect(
        await outlook.evaluate(
          (el) => getComputedStyle(el, "::before").outlineStyle,
        ),
      ).not.toBe("none");
      if (testInfo.project.name === "mobile") {
        await expectTouchAreas(page, [google, outlook]);
      }
    });
  });

  test("«Prima di collegare»: nome, fuoco sul titolo, axe, Esc e ritorno del fuoco", async ({
    page,
  }) => {
    await withUser(page, async () => {
      await openCalendars(page, "empty");
      const sheet = await openBeforeSheet(page, "Outlook");
      await expect(sheet).toHaveAccessibleName("Collega Outlook");
      await axe(page);
      await page.keyboard.press("Escape");
      await expect(sheet).toBeHidden();
      await expect(pill(page, "Outlook")).toBeFocused();
    });
  });

  test("caricamento: axe sullo scheletro", async ({ page }) => {
    await withUser(page, async () => {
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
      // The loading shell has no title of its own while the page is held: the
      // title of the page arrives with the page. Everything else is checked.
      const results = await new AxeBuilder({ page })
        .disableRules("document-title")
        .analyze();
      expect(
        results.violations
          .filter((v) => ["serious", "critical"].includes(v.impact ?? ""))
          .map((v) => ({ id: v.id, nodes: v.nodes.map((n) => n.target) })),
      ).toEqual([]);
      release();
      await expect(
        page.getByText("Nessun calendario collegato", { exact: true }),
      ).toBeVisible();
    });
  });

  test("collegamento riuscito: la pagina dell'account ha il fuoco sul titolo", async ({
    page,
  }) => {
    await withUser(page, async () => {
      await openCalendars(page, "empty");
      await connectFromEmptyState(page, "Outlook");
      await answerConsent(page);
      await expect(
        page.getByRole("heading", { level: 1, name: "Outlook di Marco" }),
      ).toBeFocused();
      await axe(page);
    });
  });
});

test.describe("collegato", () => {
  test("elenco e pagina dell'account: axe, un solo h1, nomi e aree di tocco", async ({
    page,
  }, testInfo) => {
    await withUser(page, async (ctx) => {
      await linkBoth(page, ctx);
      await expect(page.locator("h1:visible")).toHaveCount(1);
      await axe(page);
      const add = page.getByRole("button", {
        name: "Collega un altro calendario",
      });
      if (testInfo.project.name === "mobile") {
        await expectTouchAreas(page, [add]);
      }

      await openAccount(page, "Google");
      await expect(page.locator("h1:visible")).toHaveText("Google di Marco");
      const tennis = page.getByRole("switch", { name: "Porta Tennis" });
      await tennis.click();
      await expect(tennis).toHaveAttribute("aria-checked", "true");
      // Two calendars on: each row can be chosen for the segments below.
      const choice = page.locator(".riga-lista__scegli", {
        hasText: "Tennis",
      });
      await choice.focus();
      await page.keyboard.press("Enter");
      await expect(choice).toHaveAttribute("aria-pressed", "true");
      await expect(choice).toHaveAccessibleDescription(
        "Sotto scegli come lo vedono gli altri.",
      );
      await expect(
        page.getByRole("group", { name: "Come si vede «Tennis»" }),
      ).toBeVisible();
      await axe(page);
      if (testInfo.project.name === "mobile") {
        await expectTouchAreas(page, [
          tennis,
          choice,
          page.getByRole("button", { name: "Solo «occupato»", exact: true }),
          page.getByRole("button", { name: "Scollega l'account Google" }),
        ]);
      }
    });
  });

  test("«Da ricollegare»: axe, avviso e «Collega di nuovo»", async ({
    page,
  }, testInfo) => {
    await withUser(page, async (ctx) => {
      await linkBoth(page, ctx);
      await putAccountIn(ctx, OUTLOOK.email, {
        status: "reconnect",
        failingMinutesAgo: 5,
      });
      await putAccountIn(ctx, GOOGLE.email, {
        status: "temporary_error",
        failingMinutesAgo: 30,
        syncedMinutesAgo: 1,
      });
      await openCalendars(page, "linked");
      await expect(alerts(page)).toContainText("non si aggiorna più");
      const again = page.getByRole("button", {
        name: "Collega di nuovo",
        exact: true,
      });
      await expect(again).toBeVisible();
      await axe(page);
      await again.focus();
      expect(await focusRingVisible(page)).toBe(true);
      if (testInfo.project.name === "mobile") {
        await expectTouchAreas(page, [again]);
      }
    });
  });

  test("offline: avviso, controlli inattivi ma raggiungibili, axe", async ({
    page,
    context,
  }) => {
    await withUser(page, async (ctx) => {
      await linkBoth(page, ctx);
      await openAccount(page, "Outlook");
      await context.setOffline(true);
      await expect(page.getByRole("main")).toContainText("Sei offline");
      for (const control of [
        page.getByRole("switch", { name: "Porta Lavoro" }),
        page.getByRole("button", { name: "Con il titolo", exact: true }),
        page.getByRole("button", { name: "Scollega l'account Outlook" }),
      ]) {
        await expect(control).toHaveAttribute("aria-disabled", "true");
      }
      await axe(page);
      await context.setOffline(false);
      await expect(page.getByRole("main")).not.toContainText("Sei offline");
    });
  });
});

test.describe("fogli e dialoghi", () => {
  test("dialogo «Scollega»: nome, fuoco su «Annulla», axe, Esc", async ({
    page,
  }) => {
    await withUser(page, async (ctx) => {
      await linkBoth(page, ctx);
      await openAccount(page, "Outlook");
      const opener = page.getByRole("button", {
        name: "Scollega l'account Outlook",
      });
      await opener.click();
      const dialog = page.getByRole("alertdialog");
      await expect(dialog).toBeVisible();
      await expect(dialog).toHaveAccessibleName(
        `Scollegare «${OUTLOOK.email}»?`,
      );
      await expect(
        dialog.getByRole("button", { name: "Annulla", exact: true }),
      ).toBeFocused();
      await axe(page);
      await page.keyboard.press("Escape");
      await expect(dialog).toBeHidden();
      await expect(opener).toBeFocused();
    });
  });

  test("«Collega un altro calendario»: nomi dei bottoni, fuoco sul primo, axe", async ({
    page,
  }, testInfo) => {
    await withUser(page, async (ctx) => {
      await linkBoth(page, ctx);
      // The notice of the last link sits over the bottom of the sheet.
      await expect(page.getByTestId("toast")).toHaveCount(0, {
        timeout: 15_000,
      });
      const sheet = await openConnectSheet(page);
      const first = sheet.getByRole("button", {
        name: "Collega Google Calendar",
      });
      const second = sheet.getByRole("button", { name: "Collega Outlook" });
      await expect(first).toBeFocused();
      await expect(second).toBeVisible();
      await axe(page);
      if (testInfo.project.name === "mobile") {
        await expectTouchAreas(page, [first, second]);
      }
      await page.keyboard.press("Escape");
      await expect(sheet).toBeHidden();
      await expect(
        page.getByRole("button", { name: "Collega un altro calendario" }),
      ).toBeFocused();
    });
  });
});
