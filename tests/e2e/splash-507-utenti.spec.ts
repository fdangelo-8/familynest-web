import { expect, test, type Page } from "@playwright/test";
import { signInAs, skipReason, usersConfigured } from "../fixtures/auth";
import { SEED_HOME_A, SEED_HOME_B } from "../fixtures/invito";
import { STATE_KEY, installApp, splash } from "../fixtures/splash";
import {
  createThrowawayUser,
  throwawayConfigured,
  throwawaySkipReason,
  type ThrowawayUser,
} from "../fixtures/throwaway-user";

// F6 (#507) with people signed in: CA-9 (background) and CA-20 (the splash
// shows nothing of the person) use the shared user A, read-only; the tests that
// press «Esci» (CA-8, CA-21) use their own throwaway users, created and deleted
// in `finally`, so the shared sessions of the other tests are never closed.

const PHONE = { width: 390, height: 844 };
const PEOPLE = ["Marco", "Giulia", "Paolo", "D'Angelo", "Bianchi"];

test.use({ locale: "it-IT", timezoneId: "Europe/Rome" });

test.beforeEach(({}, info) => {
  test.skip(
    info.project.name !== "desktop",
    "ogni test imposta la sua finestra",
  );
});

const needsShared = () => test.skip(!usersConfigured("A"), skipReason("A"));
const needsThrowaway = () =>
  test.skip(!throwawayConfigured(), throwawaySkipReason);

/** Opens Oggi as the installed app and waits for the end of the splash */
async function openOggi(
  page: Page,
  baseURL: string,
  who: "A" | "B" | ThrowawayUser,
) {
  await page.setViewportSize(PHONE);
  if (typeof who === "string") {
    await signInAs(page.context(), baseURL, who);
  } else {
    await who.signInContext(page.context(), baseURL);
  }
  // A person without a Nest lands on the onboarding: go there directly
  await page.goto(typeof who === "string" ? "/oggi" : "/onboarding", {
    waitUntil: "commit",
  });
  await expect(splash(page)).toHaveAttribute("data-splash", /breve|lunga/, {
    timeout: 20_000,
  });
}

const splashText = (page: Page) => splash(page).textContent();

/** What F6 wrote on the device: its two keys, nothing else */
const splashStorage = (page: Page) =>
  page.evaluate((key) => {
    const state = localStorage.getItem(key);
    return {
      state,
      launch: sessionStorage.getItem("fn-splash-launch"),
    };
  }, STATE_KEY);

test.describe("splash con la sessione aperta", () => {
  test("CA-20: lo splash su Oggi dice solo il nome del prodotto", async ({
    page,
    baseURL,
  }) => {
    needsShared();
    await installApp(page);
    await openOggi(page, baseURL as string, "A");
    const text = (await splashText(page)) ?? "";
    expect(text).toMatch(
      /^familynest(La casa,in un posto solo\.)?(Aggiornata alla versione [\d.]+)?$/,
    );
    for (const name of PEOPLE) expect(text).not.toContain(name);
  });

  test("CA-9: andando in sfondo si salva l'istante e tornando non c'è splash", async ({
    page,
    baseURL,
  }) => {
    needsShared();
    await installApp(page);
    await openOggi(page, baseURL as string, "A");
    await expect(splash(page)).toHaveCount(0, { timeout: 8_000 });
    const before = Date.now();
    await page.evaluate(() => {
      const state = { value: "hidden" };
      (window as unknown as { visibility: typeof state }).visibility = state;
      Object.defineProperty(document, "visibilityState", {
        configurable: true,
        get: () => state.value,
      });
      document.dispatchEvent(new Event("visibilitychange"));
    });
    const saved = JSON.parse((await splashStorage(page)).state ?? "{}") as {
      lastHiddenAt?: string;
    };
    const hiddenAt = Date.parse(saved.lastHiddenAt ?? "");
    expect(hiddenAt).toBeGreaterThanOrEqual(before - 50);
    expect(hiddenAt).toBeLessThanOrEqual(Date.now() + 50);
    // Back to the app: no splash, and the instant stays the one of the exit
    await page.evaluate(() => {
      (
        window as unknown as { visibility: { value: string } }
      ).visibility.value = "visible";
      document.dispatchEvent(new Event("visibilitychange"));
    });
    await page.waitForTimeout(500);
    await expect(splash(page)).toHaveCount(0);
    const after = JSON.parse((await splashStorage(page)).state ?? "{}") as {
      lastHiddenAt?: string;
    };
    expect(after.lastHiddenAt).toBe(saved.lastHiddenAt);
  });

  test("CA-8: dopo «Esci» si arriva su /accesso senza splash", async ({
    page,
    baseURL,
  }) => {
    needsThrowaway();
    const user = await createThrowawayUser("Persona di prova");
    try {
      await installApp(page);
      await openOggi(page, baseURL as string, user);
      await expect(splash(page)).toHaveCount(0, { timeout: 8_000 });
      const response = await page.request.post("/auth/signout", {
        maxRedirects: 0,
      });
      expect(response.status()).toBe(303);
      await page.goto("/accesso");
      await expect(page).toHaveURL(/\/accesso$/);
      await expect(
        page.getByRole("heading", { level: 1 }).first(),
      ).toBeVisible();
      await expect(splash(page)).toHaveCount(0);
    } finally {
      await user.remove();
    }
  });

  test("CA-21: una persona esce e un'altra entra sullo stesso browser: i depositi dello splash non hanno nulla dei Nest", async ({
    page,
    baseURL,
  }) => {
    needsThrowaway();
    const first = await createThrowawayUser("Prima persona");
    const second = await createThrowawayUser("Seconda persona");
    try {
      await installApp(page);
      await openOggi(page, baseURL as string, first);
      await expect(splash(page)).toHaveCount(0, { timeout: 8_000 });
      const firstRun = await splashStorage(page);

      await page.request.post("/auth/signout", { maxRedirects: 0 });
      await page.context().clearCookies();
      await second.signInContext(page.context(), baseURL as string);
      // A new launch of the app for the second person: another tab, same browser
      const next = await page.context().newPage();
      await next.setViewportSize(PHONE);
      await next.goto("/onboarding", { waitUntil: "commit" });
      await expect(next.getByTestId("splash")).toHaveAttribute(
        "data-splash",
        /breve|lunga/,
        { timeout: 20_000 },
      );
      const text = (await next.getByTestId("splash").textContent()) ?? "";
      for (const name of PEOPLE) expect(text).not.toContain(name);
      await expect(next.getByTestId("splash")).toHaveCount(0, {
        timeout: 8_000,
      });
      const secondRun = await splashStorage(next);

      for (const run of [firstRun, secondRun]) {
        const dump = JSON.stringify(run);
        for (const forbidden of [
          SEED_HOME_A,
          SEED_HOME_B,
          ...PEOPLE,
          "Prima persona",
          "Seconda persona",
          first.email,
          second.email,
          first.id,
          second.id,
        ]) {
          expect(dump).not.toContain(forbidden);
        }
        const keys = Object.keys(JSON.parse(run.state ?? "{}") as object);
        for (const key of keys) {
          expect(["lastHiddenAt", "lastLongDay", "lastVersion"]).toContain(key);
        }
      }
    } finally {
      await first.remove();
      await second.remove();
    }
  });
});
