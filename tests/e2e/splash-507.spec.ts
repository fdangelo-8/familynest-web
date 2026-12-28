import { expect, test } from "@playwright/test";
import { APP_VERSION } from "../../src/lib/app-version";
import {
  SPLASH_NOW,
  STATE_KEY,
  installApp,
  splash,
  splashShown,
  todayState,
  watchSplash,
  type LocalState,
} from "../fixtures/splash";

// F6 (#507): the splash of the installed app, with the date pinned
// (`setFixedTime`: timers keep running) and the timers real (the
// exact lengths and the skip are in `splash-507-orologio.spec.ts`, which stops
// the clock; users and Nests in `splash-507-utenti.spec.ts`). «App installata»
// is the `display-mode` query replaced before the page loads (spec 507 §9).
// Here: CA-1, CA-2, CA-4 (what is saved), CA-6…CA-8 (reload), CA-10…CA-13,
// CA-15, CA-16 (still marks), CA-17, CA-18, CA-21 (keys), CA-29, F6-4.

const SPLASH = "splash";

test.describe("splash dell'app installata", () => {
  test.beforeEach(async ({ page }, info) => {
    test.skip(
      info.project.name !== "desktop",
      "ogni test imposta la sua finestra",
    );
    await page.clock.setFixedTime(SPLASH_NOW);
  });

  test("#553 D-A20-1: sul telefono, finché l'entrata dell'accesso è da fare, su /accesso niente splash", async ({
    page,
  }) => {
    await page.setViewportSize({ width: 390, height: 844 });
    await installApp(page, undefined, { entranceSeen: false });
    await watchSplash(page);
    await page.goto("/accesso");
    await expect(page.getByLabel("La tua mail")).toBeAttached();
    expect(await splashShown(page)).toBe(false);
  });

  test("CA-1: la prima apertura è lunga, con il nome e la frase, senza la riga della versione", async ({
    page,
  }) => {
    await page.setViewportSize({ width: 390, height: 844 });
    await installApp(page);
    await page.goto("/accesso");
    await expect(splash(page)).toHaveAttribute("data-splash", "lunga");
    await expect(splash(page)).toContainText("La casa,");
    await expect(splash(page)).toContainText("in un posto solo.");
    // Lo splash è aria-hidden: il nome si cerca nel marchio, non per ruolo
    await expect(splash(page).locator('[aria-label="FamilyNest"]')).toHaveCount(
      1,
    );
    await expect(page.getByTestId("splash-versione")).toHaveCount(0);
  });

  test("CA-2: con lo stato di oggi è breve, senza la frase, e poi non c'è più (i confini sono in -orologio)", async ({
    page,
  }) => {
    await page.setViewportSize({ width: 390, height: 844 });
    await installApp(page, { ...todayState(), hiddenAgoMs: 600_000 });
    await watchSplash(page);
    await page.goto("/accesso");
    await expect(splash(page)).toHaveAttribute("data-splash", "breve");
    // Counter-proof of the recorder used by the «mai» tests
    expect(await splashShown(page)).toBe(true);
    await expect(splash(page)).not.toContainText("La casa,");
    await expect(splash(page)).toHaveCount(0, { timeout: 4_000 });
    // Sotto c'è la pagina, raggiungibile dal centro della finestra
    const onTop = await page.evaluate(
      () =>
        document
          .elementFromPoint(195, 422)
          ?.closest("[data-testid]")
          ?.getAttribute("data-testid") ?? "",
    );
    expect(onTop).not.toBe(SPLASH);
  });

  test("dopo la lunga si salvano il giorno e la versione (CA-4, confini in -orologio)", async ({
    page,
  }) => {
    await page.setViewportSize({ width: 390, height: 844 });
    await installApp(page);
    await page.goto("/accesso");
    await expect(splash(page)).toHaveAttribute("data-splash", "lunga");
    await expect(splash(page)).toHaveCount(0, { timeout: 6_000 });
    const saved = await page.evaluate(
      (key) => JSON.parse(localStorage.getItem(key) ?? "{}") as LocalState,
      STATE_KEY,
    );
    expect(saved.lastLongDay).toBe("2026-11-18");
    expect(saved.lastVersion).toBe(APP_VERSION);
  });

  test("CA-6: dopo un aggiornamento la lunga dice la versione; all'avvio dopo è breve", async ({
    page,
    context,
  }) => {
    await page.setViewportSize({ width: 390, height: 844 });
    await installApp(page, {
      lastLongDay: "2026-11-18",
      lastVersion: "0.0.1",
      hiddenAgoMs: 600_000,
    });
    await page.goto("/accesso");
    await expect(splash(page)).toHaveAttribute("data-splash", "lunga");
    await expect(page.getByTestId("splash-versione")).toHaveText(
      `Aggiornata alla versione ${APP_VERSION}`,
    );
    await expect(splash(page)).toHaveCount(0, { timeout: 6_000 });
    // Un altro avvio (un'altra scheda, senza il segno d'avvio) dopo il minuto
    await page.evaluate((key) => {
      const state = JSON.parse(localStorage.getItem(key) ?? "{}");
      state.lastHiddenAt = new Date(Date.now() - 600_000).toISOString();
      localStorage.setItem(key, JSON.stringify(state));
    }, STATE_KEY);
    const next = await context.newPage();
    await next.setViewportSize({ width: 390, height: 844 });
    await next.goto("/accesso");
    await expect(next.getByTestId(SPLASH)).toHaveAttribute(
      "data-splash",
      "breve",
    );
  });

  test("CA-7: a 59 s niente splash, mai; a 60 s la lunga con la versione", async ({
    page,
    context,
  }) => {
    await page.setViewportSize({ width: 390, height: 844 });
    await installApp(page, {
      lastLongDay: "2026-11-18",
      lastVersion: "0.0.1",
      hiddenAgoMs: 59_000,
    });
    await watchSplash(page);
    await page.goto("/accesso");
    await expect(page.locator("main, h1").first()).toBeVisible();
    await expect(splash(page)).toHaveCount(0);
    expect(await splashShown(page)).toBe(false);

    // Un altro avvio, a un minuto esatto: la lunga con la riga della versione
    await page.evaluate((key) => {
      const state = JSON.parse(localStorage.getItem(key) ?? "{}");
      state.lastHiddenAt = new Date(Date.now() - 60_000).toISOString();
      localStorage.setItem(key, JSON.stringify(state));
    }, STATE_KEY);
    const next = await context.newPage();
    await next.setViewportSize({ width: 390, height: 844 });
    await next.goto("/accesso");
    await expect(next.getByTestId(SPLASH)).toHaveAttribute(
      "data-splash",
      "lunga",
    );
    await expect(next.getByTestId("splash-versione")).toHaveCount(1);
  });

  test("CA-8: una ricarica nello stesso avvio non rifà lo splash", async ({
    page,
  }) => {
    await page.setViewportSize({ width: 390, height: 844 });
    await installApp(page);
    await page.goto("/accesso");
    await expect(splash(page)).toHaveCount(1);
    await expect(splash(page)).toHaveCount(0, { timeout: 6_000 });
    await page.reload();
    await expect(page.getByRole("heading", { level: 1 }).first()).toBeVisible();
    await expect(splash(page)).toHaveCount(0);
  });

  test("se la pagina se ne va a splash acceso e già interattiva, quella d'arrivo ha il suo splash", async ({
    page,
  }) => {
    await page.setViewportSize({ width: 390, height: 844 });
    await installApp(page);
    await page.goto("/accesso");
    // `data-splash` on the splash itself: the app has started and listens
    await expect(page.locator("div.splash[data-splash]")).toHaveCount(1);
    // A redirect that arrives late: the browser says «hidden» while leaving
    await page.evaluate((target) => {
      (window as unknown as { leaving: boolean }).leaving = true;
      location.assign(target);
    }, new URL("/onboarding", page.url()).href);
    await page.waitForFunction(
      () => !(window as unknown as { leaving?: boolean }).leaving,
    );
    // Without a session the onboarding sends to the access page
    await expect(page).toHaveURL(/\/accesso$/);
    await expect(splash(page)).toHaveAttribute("data-splash", /breve|lunga/);
    await expect(splash(page)).toBeVisible();
    const saved = await page.evaluate(
      (key) => JSON.parse(localStorage.getItem(key) ?? "{}") as LocalState,
      STATE_KEY,
    );
    expect(saved.lastHiddenAt).toBeUndefined();
  });

  test("CA-10: nella scheda del browser non c'è mai, a 390 e a 1280", async ({
    page,
  }) => {
    await watchSplash(page);
    for (const size of [
      { width: 390, height: 844 },
      { width: 1280, height: 800 },
    ]) {
      await page.setViewportSize(size);
      await page.goto("/accesso");
      await expect(
        page.getByRole("heading", { level: 1 }).first(),
      ).toBeVisible();
      await expect(splash(page)).toHaveCount(0);
      expect(await splashShown(page)).toBe(false);
      expect(
        await page.evaluate(() => localStorage.getItem("fn-splash-v1")),
      ).toBeNull();
    }
  });

  test("CA-11: sulle pagine pubbliche non compare", async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 844 });
    await installApp(page);
    await watchSplash(page);
    await page.goto("/privacy");
    await expect(page.getByRole("heading", { level: 1 }).first()).toBeVisible();
    await expect(splash(page)).toHaveCount(0);
    expect(await splashShown(page)).toBe(false);
  });

  test("CA-29: nell'app installata con la forma del computer non compare", async ({
    page,
  }) => {
    await page.setViewportSize({ width: 1280, height: 800 });
    await installApp(page);
    await watchSplash(page);
    await page.goto("/accesso");
    await expect(page.getByRole("heading", { level: 1 }).first()).toBeVisible();
    await expect(splash(page)).toHaveCount(0);
    expect(await splashShown(page)).toBe(false);
  });

  test("CA-12: se il deposito lancia un errore, lo splash è breve e la pagina si usa", async ({
    page,
  }) => {
    const errors: string[] = [];
    page.on("pageerror", (error) => errors.push(error.message));
    await page.setViewportSize({ width: 390, height: 844 });
    await installApp(page);
    await page.addInitScript(() => {
      const original = Storage.prototype.getItem;
      Storage.prototype.getItem = function (key: string) {
        if (this === window.localStorage) throw new Error("storage shut");
        return original.call(this, key);
      };
    });
    await page.goto("/accesso");
    await expect(splash(page)).toHaveAttribute("data-splash", "breve");
    await expect(splash(page)).toHaveCount(0, { timeout: 4_000 });
    await expect(page.getByRole("heading", { level: 1 }).first()).toBeVisible();
    expect(errors).toEqual([]);
  });

  test("CA-13: senza i file dell'app lo splash copre già la finestra", async ({
    page,
  }) => {
    await page.setViewportSize({ width: 390, height: 844 });
    await installApp(page);
    await page.route("**/_next/static/**/*.js", (route) => route.abort());
    await page.goto("/accesso");
    await expect(splash(page)).toBeVisible();
    const box = await splash(page).boundingBox();
    expect(box).toMatchObject({ x: 0, y: 0, width: 390, height: 844 });
    await page.unrouteAll({ behavior: "ignoreErrors" });
  });

  test("un tasto salta la breve (i 150 ms sono in -orologio)", async ({
    page,
  }) => {
    await page.setViewportSize({ width: 390, height: 844 });
    await installApp(page, { ...todayState(), hiddenAgoMs: 600_000 });
    await page.goto("/accesso");
    await expect(splash(page)).toHaveAttribute("data-splash", "breve");
    await page.keyboard.press("Space");
    await expect(splash(page)).toHaveCount(0, { timeout: 1_000 });
  });

  test("con il movimento ridotto marchio e nome sono fermi e visibili (CA-16, confini in -orologio)", async ({
    page,
  }) => {
    await page.emulateMedia({ reducedMotion: "reduce" });
    await page.setViewportSize({ width: 390, height: 844 });
    await installApp(page, { ...todayState(), hiddenAgoMs: 600_000 });
    await page.goto("/accesso");
    await expect(splash(page)).toHaveAttribute("data-splash", "breve");
    const state = await splash(page).evaluate((el) => {
      const name = el.querySelector(".marchio__nome");
      const mark = el.querySelector(".marchio__segno");
      return {
        nameOpacity: name ? getComputedStyle(name).opacity : "",
        markAnimations: mark
          ? mark.getAnimations({ subtree: true }).length
          : -1,
        nameAnimations: name ? name.getAnimations().length : -1,
        rootAnimations: el.getAnimations().length,
      };
    });
    expect(state.nameOpacity).toBe("1");
    expect(state.markAnimations).toBe(0);
    expect(state.nameAnimations).toBe(0);
    // Restano il fondo che si schiarisce e l'uscita
    expect(state.rootAnimations).toBe(2);
    await expect(splash(page)).toHaveCount(0, { timeout: 3_000 });
  });

  test("CA-17: nella breve non c'è nessuno spostamento né cambio di scala", async ({
    page,
  }) => {
    await page.setViewportSize({ width: 390, height: 844 });
    await installApp(page, { ...todayState(), hiddenAgoMs: 600_000 });
    await page.goto("/accesso");
    await expect(splash(page)).toHaveAttribute("data-splash", "breve");
    const transforms = await splash(page).evaluate((el) => {
      const read = () => [
        getComputedStyle(el).transform,
        getComputedStyle(el.querySelector(".marchio")!).transform,
        getComputedStyle(document.querySelector("main")!).transform,
      ];
      const animations = el.getAnimations({ subtree: true });
      const result: string[][] = [];
      for (const time of [0, 900, 1200]) {
        for (const animation of animations) {
          animation.pause();
          animation.currentTime = time;
        }
        result.push(read());
      }
      return result;
    });
    for (const row of transforms) expect(row).toEqual(["none", "none", "none"]);
  });

  for (const [scheme, expected] of [
    ["light", ["rgb(11, 42, 49)", "rgb(42, 127, 142)", "rgb(187, 225, 244)"]],
    ["dark", ["rgb(11, 42, 49)", "rgb(13, 34, 56)", "rgb(18, 41, 74)"]],
  ] as const) {
    test(`CA-18, F6-4: il fondo passa da notte a cielo (${scheme})`, async ({
      page,
    }) => {
      await page.emulateMedia({ colorScheme: scheme });
      await page.setViewportSize({ width: 390, height: 844 });
      await installApp(page, { ...todayState(), hiddenAgoMs: 600_000 });
      await page.goto("/accesso");
      await expect(splash(page)).toHaveAttribute("data-splash", "breve");
      const { colors, all } = await splash(page).evaluate((el) => {
        const animations = el.getAnimations();
        const at = (time: number) => {
          for (const animation of animations) {
            animation.pause();
            animation.currentTime = time;
          }
          return getComputedStyle(el).backgroundColor;
        };
        return {
          // Inizio, metà del passaggio (1000 ms) e dopo la fine (1300 ms)
          colors: [at(0), at(1000), at(1300)],
          all: Array.from({ length: 28 }, (_, step) => at(step * 50)),
        };
      });
      expect(colors).toEqual([...expected]);
      // F6-4: al buio mai i colori chiari, in nessun istante
      if (scheme === "dark") {
        expect(all).not.toContain("rgb(187, 225, 244)");
        expect(all).not.toContain("rgb(42, 127, 142)");
      }
    });
  }

  test("CA-21: le chiavi salvate sono solo le tre dello splash e nessun nome", async ({
    page,
  }) => {
    await page.setViewportSize({ width: 390, height: 844 });
    await installApp(page);
    await page.goto("/accesso");
    await expect(splash(page)).toHaveCount(0, { timeout: 6_000 });
    const stored = await page.evaluate((key) => {
      const raw = localStorage.getItem(key) ?? "{}";
      return {
        keys: Object.keys(JSON.parse(raw) as object).sort(),
        launch: sessionStorage.getItem("fn-splash-launch"),
        localKeys: Object.keys(localStorage),
      };
    }, STATE_KEY);
    expect(stored.keys).toEqual(["lastLongDay", "lastVersion"]);
    expect(stored.launch).toBe("1");
    expect(
      stored.localKeys.filter((key) => key.startsWith("fn-splash")),
    ).toEqual([STATE_KEY]);
  });
});
