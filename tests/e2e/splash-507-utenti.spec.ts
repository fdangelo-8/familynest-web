import { expect, test, type Page } from "@playwright/test";
import { signInAs, skipReason, usersConfigured } from "../fixtures/auth";
import { SEED_HOME_A, SEED_HOME_B } from "../fixtures/invito";
import { APP_VERSION } from "../../src/lib/app-version";
import {
  SPLASH_NOW,
  STATE_KEY,
  installApp,
  splash,
  splashShown,
  watchSplash,
} from "../fixtures/splash";
import {
  createThrowawayUser,
  throwawayConfigured,
  throwawaySkipReason,
  type ThrowawayUser,
} from "../fixtures/throwaway-user";

// F6 (#507) with people signed in. CA-9 (background) and CA-20 (the splash
// shows nothing of the person) use the shared user A, read-only. The tests that
// press «Esci» (CA-8, CA-21) use throwaway users with a Nest of their own,
// created with `create_household` and deleted in `finally`, so the shared
// sessions of the other tests are never closed. The two redirects of /oggi
// (no Nest → /onboarding, no session → /accesso) must end on a page that has
// the splash, whole.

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

type NestUser = {
  user: ThrowawayUser;
  /** Everything that must not be in the storage of the splash */
  secrets: string[];
};

/** A throwaway adult with a Nest of their own */
async function createNestUser(
  fullName: string,
  nestName: string,
  memberName: string,
): Promise<NestUser> {
  const user = await createThrowawayUser(fullName);
  try {
    const { error } = await user.client.rpc("create_household", {
      name: nestName,
      household_type: "single",
      member_name: memberName,
      color: "pomodoro",
    });
    if (error) throw new Error("Nest di prova non creato");
    const { data: householdId } = await user.client.rpc("current_household_id");
    if (typeof householdId !== "string") throw new Error("Nest senza id");
    return {
      user,
      secrets: [
        householdId,
        nestName,
        memberName,
        fullName,
        user.id,
        user.email,
      ],
    };
  } catch (caught) {
    await user.remove();
    throw caught;
  }
}

/** Opens /oggi as the installed app and waits for the splash */
async function openOggi(page: Page, baseURL: string, who: "A" | ThrowawayUser) {
  await page.setViewportSize(PHONE);
  if (typeof who === "string") {
    await signInAs(page.context(), baseURL, who);
  } else {
    await who.signInContext(page.context(), baseURL);
  }
  await page.goto("/oggi", { waitUntil: "commit" });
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
    await page.clock.setFixedTime(SPLASH_NOW);
    await installApp(page);
    await openOggi(page, baseURL as string, "A");
    await expect(splash(page)).toHaveCount(0, { timeout: 8_000 });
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
    expect(saved.lastHiddenAt).toBe(SPLASH_NOW.toISOString());
    // Back to the app five minutes later: no splash, and the instant stays
    // the one of the exit
    await page.clock.setFixedTime(new Date(SPLASH_NOW.getTime() + 300_000));
    await page.evaluate(() => {
      (
        window as unknown as { visibility: { value: string } }
      ).visibility.value = "visible";
      document.dispatchEvent(new Event("visibilitychange"));
    });
    await expect(splash(page)).toHaveCount(0);
    await expect(page.locator("html")).not.toHaveAttribute("data-splash");
    const after = JSON.parse((await splashStorage(page)).state ?? "{}") as {
      lastHiddenAt?: string;
    };
    expect(after.lastHiddenAt).toBe(saved.lastHiddenAt);
  });

  test("/oggi che porta a /onboarding (senza Nest): la pagina finale ha lo splash", async ({
    page,
    baseURL,
  }) => {
    needsThrowaway();
    const user = await createThrowawayUser("Persona senza Nest");
    try {
      await page.setViewportSize(PHONE);
      await installApp(page);
      await user.signInContext(page.context(), baseURL as string);
      await page.goto("/oggi", { waitUntil: "commit" });
      await expect(page).toHaveURL(/\/onboarding$/, { timeout: 20_000 });
      await expect(splash(page)).toHaveAttribute("data-splash", /breve|lunga/, {
        timeout: 20_000,
      });
      await expect(splash(page)).toBeVisible();
    } finally {
      await user.remove();
    }
  });

  test("/oggi che porta a /accesso (senza sessione): la pagina finale ha lo splash", async ({
    page,
  }) => {
    await page.setViewportSize(PHONE);
    await installApp(page);
    await page.goto("/oggi", { waitUntil: "commit" });
    await expect(page).toHaveURL(/\/accesso$/, { timeout: 20_000 });
    await expect(splash(page)).toHaveAttribute("data-splash", /breve|lunga/, {
      timeout: 20_000,
    });
    await expect(splash(page)).toBeVisible();
  });

  test("CA-8: con un Nest, dopo «Esci» si arriva su /accesso senza splash", async ({
    page,
    baseURL,
  }) => {
    needsThrowaway();
    const { user } = await createNestUser(
      "Persona di prova",
      "Casa di prova",
      "Prova",
    );
    try {
      await installApp(page);
      await openOggi(page, baseURL as string, user);
      await expect(page).toHaveURL(/\/oggi$/);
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

  test("CA-8: ricarica di /oggi ed «Esci» premuto davvero: nessun altro splash", async ({
    page,
    baseURL,
  }) => {
    needsThrowaway();
    const { user } = await createNestUser(
      "Persona di prova",
      "Casa di prova",
      "Prova",
    );
    try {
      await installApp(page);
      await watchSplash(page);
      await openOggi(page, baseURL as string, user);
      await expect(splash(page)).toHaveCount(0, { timeout: 8_000 });

      await page.reload();
      await expect(page).toHaveURL(/\/oggi$/);
      await expect(
        page.getByRole("heading", { level: 1 }).first(),
      ).toBeVisible();
      await expect(splash(page)).toHaveCount(0);
      expect(await splashShown(page)).toBe(false);

      await page.goto("/profilo");
      await page.getByRole("button", { name: "Esci", exact: true }).click();
      await page
        .getByRole("alertdialog")
        .getByRole("button", { name: "Esci", exact: true })
        .click();
      await expect(page).toHaveURL(/\/accesso$/, { timeout: 20_000 });
      await expect(
        page.getByRole("heading", { level: 1 }).first(),
      ).toBeVisible();
      await expect(splash(page)).toHaveCount(0);
      expect(await splashShown(page)).toBe(false);
    } finally {
      await user.remove();
    }
  });

  test("CA-19: con la lettura di Oggi trattenuta, finito lo splash si vede lo scheletro", async ({
    page,
    baseURL,
  }) => {
    needsThrowaway();
    const { user } = await createNestUser(
      "Persona di prova",
      "Casa di prova",
      "Prova",
    );
    let release: () => void = () => {};
    const gate = new Promise<void>((resolve) => {
      release = resolve;
    });
    let held = 0;
    try {
      await page.setViewportSize(PHONE);
      await installApp(page, {
        lastLongDay: "2026-11-18",
        lastVersion: APP_VERSION,
        lastHiddenAt: "2026-11-18T13:50:00.000Z",
      });
      await user.signInContext(page.context(), baseURL as string);
      // The reads of the page are the browser's: they wait here
      await page.route("**/rest/v1/**", async (route) => {
        held += 1;
        await gate;
        await route.continue().catch(() => undefined);
      });
      // The date is pinned, the timers run: the page arrives in streaming and
      // a stopped clock would never show it. The 1400 ms are CA-3.
      await page.clock.setFixedTime(SPLASH_NOW);
      await page.goto("/oggi", { waitUntil: "commit" });
      await expect(splash(page)).toHaveAttribute("data-splash", "breve", {
        timeout: 20_000,
      });
      await expect.poll(() => held, { timeout: 20_000 }).toBeGreaterThan(0);
      await expect(splash(page)).toHaveCount(0, { timeout: 8_000 });
      await expect(
        page.locator('[aria-busy="true"]').filter({
          has: page.locator(".skeleton"),
        }),
      ).toBeVisible();
    } finally {
      release();
      await page.unrouteAll({ behavior: "ignoreErrors" });
      await user.remove();
    }
  });

  test("CA-21: una persona esce e un'altra entra sullo stesso browser: i depositi dello splash non hanno nulla dei Nest", async ({
    page,
    baseURL,
  }) => {
    needsThrowaway();
    const first = await createNestUser("Prima Persona", "Casa Prima", "Primo");
    let second: NestUser | undefined;
    try {
      second = await createNestUser(
        "Seconda Persona",
        "Casa Seconda",
        "Secondo",
      );
      await installApp(page);
      await openOggi(page, baseURL as string, first.user);
      await expect(page).toHaveURL(/\/oggi$/);
      await expect(splash(page)).toHaveCount(0, { timeout: 8_000 });
      const firstRun = await splashStorage(page);

      await page.request.post("/auth/signout", { maxRedirects: 0 });
      await page.context().clearCookies();
      await second.user.signInContext(page.context(), baseURL as string);
      // A new launch of the app for the second person: another tab, same browser
      const next = await page.context().newPage();
      await next.setViewportSize(PHONE);
      await next.goto("/oggi", { waitUntil: "commit" });
      await expect(next.getByTestId("splash")).toHaveAttribute(
        "data-splash",
        /breve|lunga/,
        { timeout: 20_000 },
      );
      await expect(next).toHaveURL(/\/oggi$/);
      const text = (await next.getByTestId("splash").textContent()) ?? "";
      for (const name of PEOPLE) expect(text).not.toContain(name);
      for (const secret of [...first.secrets, ...second.secrets]) {
        expect(text).not.toContain(secret);
      }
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
          ...first.secrets,
          ...second.secrets,
        ]) {
          expect(dump).not.toContain(forbidden);
        }
        const keys = Object.keys(JSON.parse(run.state ?? "{}") as object);
        for (const key of keys) {
          expect(["lastHiddenAt", "lastLongDay", "lastVersion"]).toContain(key);
        }
      }
    } finally {
      await first.user.remove();
      await second?.user.remove();
    }
  });
});
