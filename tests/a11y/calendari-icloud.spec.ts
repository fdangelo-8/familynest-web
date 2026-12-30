import AxeBuilder from "@axe-core/playwright";
import { expect, test, type Locator, type Page } from "@playwright/test";
import { ICLOUD } from "../fixtures/calendari-collegati";
import {
  FIXED_NOW,
  openCalendars,
  openSheet,
  withUser,
  type Ctx,
} from "../fixtures/calendari-collegati-visuale";
import {
  WRONG_PASSWORD,
  mailField,
  passwordField,
  send,
  sheetOf,
} from "../fixtures/calendari-icloud";
import { setAspetto } from "../fixtures/tema";

// Accessibility of iCloud in «Calendari collegati» (#36, spec §8): axe on the
// sheet (empty, field errors, refused, reconnect) and on the page of the
// account, light and dark; names, order and ring of the focus, no trap, Esc
// and return of the focus, 44 px touch areas at 390 px.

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

async function axeBoth(page: Page) {
  await axe(page);
  await setAspetto(page, "scuro");
  await axe(page);
  await setAspetto(page, null);
}

const prepareICloud = (ctx: Ctx) =>
  ctx.fake.setup({ userId: ctx.user.id, ...ICLOUD });

const opener = (page: Page) =>
  page.getByRole("button", { name: "Collega iCloud", exact: true });

const openICloudSheet = (page: Page) =>
  openSheet(page, () => opener(page), "Collega iCloud");

/** Keyboard focus is drawn: outline or inner ring, on the element or its box. */
async function focusRingVisible(page: Page) {
  return page.evaluate(() => {
    const el = document.activeElement as HTMLElement | null;
    if (!el || el === document.body) return false;
    return [
      getComputedStyle(el),
      getComputedStyle(el, "::before"),
      getComputedStyle(el.parentElement!),
    ].some(
      (s) =>
        (s.outlineStyle !== "none" && parseFloat(s.outlineWidth) > 0) ||
        s.boxShadow !== "none",
    );
  });
}

async function expectTouchArea(page: Page, target: Locator) {
  await target.scrollIntoViewIfNeeded();
  const box = await target.boundingBox();
  expect(box).not.toBeNull();
  const handle = await target.elementHandle();
  const hit = await page.evaluate(
    ({ x, y, el }) =>
      [
        [x - 21, y],
        [x + 21, y],
        [x, y - 21],
        [x, y + 21],
      ].every(([px, py]) => {
        const found = document.elementFromPoint(px!, py!);
        return !!found && (el!.contains(found) || found.contains(el!));
      }),
    {
      x: box!.x + box!.width / 2,
      y: box!.y + box!.height / 2,
      el: handle,
    },
  );
  expect(hit, String(target)).toBe(true);
}

/** Tabs through the controls in the order given, then back to the first. */
async function expectTabCycle(page: Page, controls: Locator[], start: number) {
  for (let step = 1; step <= controls.length; step += 1) {
    await page.keyboard.press("Tab");
    const next = controls[(start + step) % controls.length]!;
    await expect(next).toBeFocused();
    expect(await focusRingVisible(page), String(next)).toBe(true);
  }
}

test("«Collega iCloud»: nomi, fuoco, axe, Esc e aree di tocco", async ({
  page,
}, testInfo) => {
  await withUser(page, async (ctx) => {
    await prepareICloud(ctx);
    await openCalendars(page, "empty");
    const sheet = await openICloudSheet(page);
    await expect(sheet).toHaveAccessibleName("Collega iCloud");
    await expect(mailField(sheet)).toBeFocused();
    await expect(passwordField(sheet)).toHaveAttribute("autocomplete", "off");
    await expect(passwordField(sheet)).toHaveValue("");
    await expect(
      sheet.getByRole("list", {
        name: "Come creare la password per app",
      }),
    ).toBeVisible();
    await axeBoth(page);

    const controls = [
      sheet.getByRole("button", { name: "Chiudi", exact: true }),
      sheet.getByRole("link", { name: /^Leggi la guida di Apple/ }),
      mailField(sheet),
      passwordField(sheet),
      sheet.getByRole("button", { name: "Mostra la password" }),
      sheet.getByRole("button", { name: "Collega iCloud", exact: true }),
    ];
    await mailField(sheet).focus();
    await expectTabCycle(page, controls, 2);
    if (testInfo.project.name === "mobile") {
      for (const control of controls) await expectTouchArea(page, control);
    }

    await page.keyboard.press("Escape");
    await expect(sheet).toBeHidden();
    await expect(opener(page)).toBeFocused();
  });
});

test("«Collega iCloud»: errori dei campi e rifiuto di Apple", async ({
  page,
}) => {
  await withUser(page, async (ctx) => {
    await prepareICloud(ctx);
    await openCalendars(page, "empty");
    const sheet = await openICloudSheet(page);
    await sheet
      .getByRole("button", { name: "Collega iCloud", exact: true })
      .click();
    await expect(mailField(sheet)).toBeFocused();
    for (const field of [mailField(sheet), passwordField(sheet)]) {
      await expect(field).toHaveAttribute("aria-invalid", "true");
    }
    await axeBoth(page);

    await send(sheet, WRONG_PASSWORD);
    await expect(sheet.getByRole("alert")).toContainText(
      "Apple non ha accettato",
    );
    await expect(passwordField(sheet)).toBeFocused();
    await expect(passwordField(sheet)).toHaveValue("");
    await expect(passwordField(sheet)).toHaveAccessibleDescription(
      /Apple non ha accettato/,
    );
    await axeBoth(page);
  });
});

test("pagina dell'account e «Ricollega iCloud»: axe, fuoco, aree", async ({
  page,
}, testInfo) => {
  await withUser(page, async (ctx) => {
    await prepareICloud(ctx);
    await openCalendars(page, "empty");
    await openICloudSheet(page);
    await send(sheetOf(page), ICLOUD.appPassword);
    await expect(
      page.getByRole("heading", { level: 1, name: "iCloud di Marco" }),
    ).toBeFocused();
    await ctx.fake.sync(ctx.user.id);
    await axeBoth(page);

    const { error } = await ctx.user.admin
      .from("calendar_accounts")
      .update({
        status: "reconnect",
        failing_since: new Date(Date.now() - 300_000).toISOString(),
      })
      .eq("email", ICLOUD.email)
      .eq("provider", "icloud");
    expect(error).toBeNull();
    await page.context().clearCookies({ name: "fn-calendar-link" });
    await page.reload();
    const again = page.getByRole("button", {
      name: "Collega di nuovo",
      exact: true,
    });
    await expect(again).toBeVisible();
    await axeBoth(page);
    if (testInfo.project.name === "mobile") {
      await expectTouchArea(page, again);
    }

    const sheet = await openSheet(page, () => again, "Ricollega iCloud");
    await expect(passwordField(sheet)).toBeFocused();
    await axeBoth(page);
    const controls = [
      sheet.getByRole("button", { name: "Chiudi", exact: true }),
      sheet.getByRole("link", { name: /^Leggi la guida di Apple/ }),
      passwordField(sheet),
      sheet.getByRole("button", { name: "Mostra la password" }),
      sheet.getByRole("button", { name: "Ricollega iCloud", exact: true }),
    ];
    await expectTabCycle(page, controls, 2);
    await page.keyboard.press("Escape");
    await expect(sheet).toBeHidden();
    await expect(again).toBeFocused();
  });
});
