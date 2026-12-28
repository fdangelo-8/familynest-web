import { expect, test, type Page } from "@playwright/test";
import {
  isMobile,
  LAURA,
  signIn,
  withCreator,
  withUser,
} from "../fixtures/primo-avvio";

// Keyboard order, focus ring and large text of the first start (A21 #554,
// graphic specification §15).

test.use({
  locale: "it-IT",
  timezoneId: "Europe/Rome",
  reducedMotion: "reduce",
});

/** Accessible names met pressing Tab, each with a visible focus ring. */
async function tabNames(page: Page, count: number) {
  const names: string[] = [];
  for (let i = 0; i < count; i += 1) {
    await page.keyboard.press("Tab");
    const focused = await page.evaluate(() => {
      const el = document.activeElement as HTMLElement;
      const style = getComputedStyle(el);
      return {
        name: (el.getAttribute("aria-label") ?? el.textContent ?? "").trim(),
        ring: style.outlineStyle !== "none" || style.boxShadow !== "none",
      };
    });
    expect(focused.ring, `anello del fuoco: ${focused.name}`).toBe(true);
    names.push(focused.name);
  }
  return names;
}

/** Waits for the page to be interactive and starts Tab from the top. */
async function open(page: Page, path: string, title: string) {
  await page.goto(path);
  await expect(page.getByRole("heading", { level: 1 })).toHaveText(title);
  await page.waitForLoadState("networkidle");
  await page.getByRole("heading", { level: 1 }).click();
}

test("passo 1: freccia, gruppo, «Continua» (spento ma raggiungibile)", async ({
  page,
  baseURL,
}) => {
  test.skip(!isMobile(), "Ordine del telefono");
  await withUser("Marco Bianchi", async (user) => {
    await signIn(page, user, baseURL);
    await page.goto("/onboarding");
    await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
    await page.waitForLoadState("networkidle");
    const names = await tabNames(page, 3);
    expect(names[0]).toBe("Indietro");
    expect(names[1]).toContain("Per conto mio");
    expect(names[2]).toBe("Continua");
  });
});

test("passo 4: freccia, «Manda il link», «Lo faccio dopo»; il foglio non lascia uscire il fuoco", async ({
  page,
  baseURL,
}) => {
  test.skip(!isMobile(), "Ordine del telefono");
  await withCreator("couple", [LAURA], async ({ user }) => {
    await signIn(page, user, baseURL);
    await open(page, "/onboarding/invito", "Invita Laura");
    const names = await tabNames(page, 2);
    expect(names).toEqual(["Manda il link a Laura", "Lo faccio dopo"]);
    const opener = page
      .getByRole("button", { name: "Manda il link a Laura" })
      .filter({ visible: true });
    await opener.focus();
    await page.keyboard.press("Enter");
    const sheet = page.getByRole("dialog");
    await expect(sheet.getByRole("textbox")).toBeFocused();
    for (let i = 0; i < 6; i += 1) {
      await page.keyboard.press("Tab");
      expect(
        await sheet.evaluate((el) => el.contains(document.activeElement)),
      ).toBe(true);
    }
    await page.keyboard.press("Escape");
    await expect(sheet).toHaveCount(0);
    await expect(opener).toBeFocused();
  });
});

test("testo al 200%: nessun passo scorre di lato", async ({
  page,
  baseURL,
}) => {
  await withCreator("couple", [LAURA], async ({ user }) => {
    await signIn(page, user, baseURL);
    const cdp = await page.context().newCDPSession(page);
    await cdp.send("Page.enable");
    await cdp.send("Page.setFontSizes", { fontSizes: { standard: 32 } });
    for (const path of ["persone", "calendario", "invito", "pronto"]) {
      await page.goto(`/onboarding/${path}`);
      await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
      expect(
        await page.evaluate(
          () =>
            document.documentElement.scrollWidth -
            document.documentElement.clientWidth,
        ),
        path,
      ).toBeLessThanOrEqual(0);
    }
  });
});
