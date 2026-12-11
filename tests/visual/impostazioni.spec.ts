import { expect, test, type Page } from "@playwright/test";
import { hasTestUser, signInAs } from "../fixtures/visual-login";
import {
  throwawayConfigured,
  throwawaySkipReason,
  type ThrowawayUser,
} from "../fixtures/throwaway-user";
import {
  FIXED_NOW,
  baseURL,
  openLeaveDialog,
  userWithNest,
} from "../fixtures/impostazioni";
import { openSettings, waitHydrated } from "../fixtures/impostazioni-ca";

// A18 (#551): references of «Impostazioni» and its six pages at 390 and
// 1280 px, light and dark, and the states of «Esci dalla casa» that the old
// page spec (#41) had: dialog, case B, only you, last adult, leaving in
// progress and leaving without network. The references of the old spec were
// deleted: the visual tester generates these (`npm run test:visual:update`).
// The whole-page error cannot be provoked from the browser (the reads run on
// the server): checked by hand, no reference.

test.use({
  locale: "it-IT",
  timezoneId: "Europe/Rome",
  reducedMotion: "reduce",
});

test.beforeEach(async ({ page }) => {
  await page.clock.setFixedTime(FIXED_NOW);
});

type Key = "A" | "B" | "C";
async function signIn(page: Page, key: Key | "B2") {
  const ok = await signInAs(page.context(), baseURL(), key as Key);
  test.skip(!ok, `Utente di prova ${key} non disponibile`);
}

async function shoot(page: Page, name: string, fullPage = true) {
  await page.mouse.move(0, 0);
  await expect(page).toHaveScreenshot(name, { fullPage });
}

const PAGES: [string, string, string][] = [
  ["indice", "/impostazioni", "Impostazioni"],
  ["aspetto", "/impostazioni/aspetto", "Aspetto"],
  ["notifiche", "/impostazioni/notifiche", "Notifiche"],
  ["ricezione", "/impostazioni/notifiche/ricezione", "Come vuoi riceverle"],
  ["sintesi", "/impostazioni/notifiche/sintesi", "Sintesi del mattino"],
  ["privacy", "/impostazioni/privacy", "Privacy"],
  ["informazioni", "/impostazioni/informazioni", "Informazioni"],
];

test.describe("le sette pagine, chiaro e scuro", () => {
  test.skip(!throwawayConfigured(), throwawaySkipReason);

  let user: ThrowawayUser | null = null;
  test.afterEach(async () => {
    await user?.remove();
    user = null;
  });

  for (const scheme of ["light", "dark"] as const) {
    for (const [slug, path, title] of PAGES) {
      test(`A18: ${slug}, ${scheme}`, async ({ page }) => {
        await page.emulateMedia({ colorScheme: scheme });
        user = await userWithNest(page);
        await page.goto(path);
        await expect(
          page.getByRole("heading", { level: 1, name: title, exact: true }),
        ).toBeAttached();
        await waitHydrated(page.getByRole("main"));
        await page.evaluate(() => document.fonts.ready);
        await shoot(
          page,
          `impostazioni-${slug}${scheme === "dark" ? "-scuro" : ""}.png`,
        );
      });
    }
  }
});

test.describe("esci dalla casa: utenti del seed", () => {
  test("A18: dialogo di uscita, ultimo adulto (Marco)", async ({ page }) => {
    test.skip(!hasTestUser("A"), "Utente A non configurato");
    await signIn(page, "A");
    await openSettings(page, "Casa D'Angelo");
    const dialog = await openLeaveDialog(page, "Casa D'Angelo");
    await expect(
      dialog.getByRole("button", { name: "Esci e cancella la casa" }),
    ).toBeVisible();
    await shoot(page, "impostazioni-dialogo-ultimo-adulto.png", false);
  });

  test("A18: unico amministratore con un altro adulto (Giulia), bottone spento", async ({
    page,
  }) => {
    test.skip(!hasTestUser("B"), "Utente B non configurato");
    await signIn(page, "B");
    await openSettings(page, "Casa Bianchi");
    await expect(
      page.getByRole("button", { name: "Esci da Casa Bianchi" }),
    ).toBeDisabled();
    await shoot(page, "impostazioni-caso-b.png");
  });

  test("A18: dialogo di uscita (Paolo)", async ({ page }) => {
    test.skip(!hasTestUser("B2" as Key), "Utente B2 non configurato");
    await signIn(page, "B2");
    await openSettings(page, "Casa Bianchi");
    const dialog = await openLeaveDialog(page, "Casa Bianchi");
    await expect(
      dialog.getByRole("button", { name: "Esci dalla casa" }),
    ).toBeVisible();
    await shoot(page, "impostazioni-dialogo.png", false);
  });

  test("A18: non organizza (Paolo): «Chi organizza» senza «Cambia»", async ({
    page,
  }) => {
    test.skip(!hasTestUser("B2" as Key), "Utente B2 non configurato");
    await signIn(page, "B2");
    await openSettings(page, "Casa Bianchi");
    await shoot(page, "impostazioni-non-organizza.png");
  });
});

test.describe("esci dalla casa: utente usa e getta", () => {
  test.skip(!throwawayConfigured(), throwawaySkipReason);

  let user: ThrowawayUser | null = null;
  test.afterEach(async () => {
    await user?.remove();
    user = null;
  });

  test("A18: solo tu", async ({ page }) => {
    user = await userWithNest(page);
    await openSettings(page, "Casa De Santis");
    await shoot(page, "impostazioni-solo-tu.png");
  });

  test("A18: dialogo di uscita, solo tu", async ({ page }) => {
    user = await userWithNest(page);
    await openSettings(page, "Casa De Santis");
    await openLeaveDialog(page, "Casa De Santis");
    await shoot(page, "impostazioni-dialogo-solo-tu.png", false);
  });

  test("A18: uscita in corso", async ({ page }) => {
    user = await userWithNest(page);
    await openSettings(page, "Casa De Santis");
    const dialog = await openLeaveDialog(page, "Casa De Santis");
    let release: () => void = () => {};
    const gate = new Promise<void>((resolve) => (release = resolve));
    await page.route("**/impostazioni", async (route) => {
      if (route.request().method() === "POST") await gate;
      await route.continue();
    });
    const confirm = dialog.getByRole("button", {
      name: "Esci e cancella la casa",
    });
    await confirm.click();
    await expect(confirm).toHaveAttribute("aria-busy", "true");
    await shoot(page, "impostazioni-uscita-in-corso.png", false);
    release();
    await expect(page).toHaveURL(/\/onboarding/);
  });

  test("A18: uscita non riuscita (rete)", async ({ page }) => {
    user = await userWithNest(page);
    await openSettings(page, "Casa De Santis");
    const dialog = await openLeaveDialog(page, "Casa De Santis");
    await page.route("**/impostazioni", async (route) => {
      if (route.request().method() === "POST") await route.abort();
      else await route.continue();
    });
    await dialog
      .getByRole("button", { name: "Esci e cancella la casa" })
      .click();
    await expect(
      dialog.getByText("Non siamo riusciti a farti uscire dalla casa."),
    ).toBeVisible();
    await shoot(page, "impostazioni-uscita-rete.png", false);
  });
});
