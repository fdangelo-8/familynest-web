import AxeBuilder from "@axe-core/playwright";
import { expect, test, type Page } from "@playwright/test";
import {
  keysConfigured,
  keysSkipReason,
  newAddress,
} from "../fixtures/accesso-password";
import { setInviteCookie } from "../fixtures/invito-ingresso";
import { withInviteNest } from "../fixtures/invito";

// The expired link (A23 #556, CA-30) on the real page: the three variants, in
// both looks, at 390 and 1280 px (projects mobile and desktop).

test.use({ locale: "it-IT", reducedMotion: "reduce" });

async function check(page: Page) {
  await expect(page.getByRole("heading", { level: 1 })).toHaveCount(1);
  await expect(page.getByRole("main")).toHaveCount(1);
  const results = await new AxeBuilder({ page }).analyze();
  expect(
    results.violations.filter(
      (v) => v.impact === "serious" || v.impact === "critical",
    ),
  ).toEqual([]);
}

/** The mark is never reached with the keyboard. */
async function markNeverFocused(page: Page) {
  for (let step = 0; step < 4; step += 1) {
    await page.keyboard.press("Tab");
    await expect(page.locator(".marchio:focus, .marchio :focus")).toHaveCount(
      0,
    );
  }
}

for (const scheme of ["light", "dark"] as const) {
  test.describe(`aspetto ${scheme}`, () => {
    test.use({ colorScheme: scheme });

    for (const query of ["?tipo=password", "?tipo=conferma", "?tipo=invito"]) {
      test(`${query} senza cookie: axe, un h1, marchio senza fuoco`, async ({
        page,
      }) => {
        await page.goto(`/accesso/link-scaduto${query}`);
        await check(page);
        await markNeverFocused(page);
      });
    }

    test("con l'indirizzo ricordato, prima e dopo la richiesta", async ({
      page,
      baseURL,
    }) => {
      const written = await page.request.post("/accesso/indirizzo", {
        headers: { Origin: new URL(baseURL!).origin },
        data: { kind: "password", email: newAddress("a11y") },
      });
      expect(written.status()).toBe(204);
      await page.route("**/accesso/link-scaduto/richiesta", (route) =>
        route.fulfill({ status: 200 }),
      );
      await page.goto("/accesso/link-scaduto?tipo=password");
      await check(page);
      const button = page.getByRole("button", {
        name: "Mandami un link nuovo",
      });
      const sent = page.getByRole("button", {
        name: "Richiesta mandata",
        exact: true,
      });
      await expect(async () => {
        await button.click({ timeout: 1000 });
        await expect(sent).toBeVisible({ timeout: 2000 });
      }).toPass();
      await check(page);
    });

    test("invito scaduto con il nome: axe, fuoco dal pulsante al link", async ({
      page,
      baseURL,
    }) => {
      test.skip(!keysConfigured(), keysSkipReason);
      await withInviteNest(async (nest) => {
        const guest = await nest.addAdult("Giulia");
        const invite = await nest.invite(guest, "expired");
        await setInviteCookie(page, baseURL!, invite.token);
        await page.goto("/accesso/link-scaduto?tipo=invito");
        await check(page);
        await page.keyboard.press("Tab");
        await expect(
          page.getByRole("button", { name: "Chiedi un link nuovo" }),
        ).toBeFocused();
        await page.keyboard.press("Tab");
        await expect(
          page.getByRole("link", { name: "Ho già un account: entra" }),
        ).toBeFocused();
      });
    });
  });
}
