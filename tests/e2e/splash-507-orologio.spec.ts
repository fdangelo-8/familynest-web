import { expect, test, type Page } from "@playwright/test";
import { APP_VERSION } from "../../src/lib/app-version";
import {
  SPLASH_NOW,
  STATE_KEY,
  installApp,
  openWithStoppedClock,
  splash,
  todayState,
  type LocalState,
} from "../fixtures/splash";

// F6 (#507): the exact lengths, the skip, the day boundary and the colours of
// the splash, with the page clock stopped before the app starts
// (`openWithStoppedClock`): CA-3, CA-4, CA-5, CA-14, CA-16, F6-5, F6-6, and the
// touch that skips the splash not reaching the page.

// 18/11/2026, 15:00 in Rome (CET, UTC+1)
const AFTERNOON = new Date("2026-11-18T14:00:00Z");
const TODAY: LocalState = {
  lastLongDay: "2026-11-18",
  lastVersion: APP_VERSION,
  lastHiddenAt: "2026-11-18T13:50:00Z",
};
const PHONE = { width: 390, height: 844 };

test.use({ locale: "it-IT", timezoneId: "Europe/Rome" });

test.beforeEach(({}, info) => {
  test.skip(
    info.project.name !== "desktop",
    "ogni test imposta la sua finestra",
  );
});

async function gone(page: Page) {
  await expect(splash(page)).toHaveCount(0);
}

const topAtCentre = (page: Page, x: number, y: number) =>
  page.evaluate(
    ([px, py]) =>
      document
        .elementFromPoint(px!, py!)
        ?.closest("[data-testid]")
        ?.getAttribute("data-testid") ?? "",
    [x, y],
  );

test.describe("lunghezze esatte", () => {
  test("CA-3: la breve c'è a 1399 ms e a 1400 ms non c'è più", async ({
    page,
  }) => {
    await page.setViewportSize(PHONE);
    await installApp(page, TODAY);
    await openWithStoppedClock(page, "/accesso", AFTERNOON);
    await expect(splash(page)).toHaveAttribute("data-splash", "breve");
    await page.clock.runFor(1399);
    await expect(splash(page)).toHaveCount(1);
    await page.clock.runFor(1);
    await gone(page);
    expect(await topAtCentre(page, 195, 422)).not.toBe("splash");
  });

  test("CA-4: la lunga c'è a 2899 ms e a 2900 ms non c'è più; poi giorno e versione", async ({
    page,
  }) => {
    await page.setViewportSize(PHONE);
    await installApp(page);
    await openWithStoppedClock(page, "/accesso", AFTERNOON);
    await expect(splash(page)).toHaveAttribute("data-splash", "lunga");
    await page.clock.runFor(2899);
    await expect(splash(page)).toHaveCount(1);
    await page.clock.runFor(1);
    await gone(page);
    const saved = await page.evaluate(
      (key) => JSON.parse(localStorage.getItem(key) ?? "{}") as LocalState,
      STATE_KEY,
    );
    expect(saved.lastLongDay).toBe("2026-11-18");
    expect(saved.lastVersion).toBe(APP_VERSION);
  });

  test("CA-16: con il movimento ridotto la breve finisce a 1080 ms", async ({
    page,
  }) => {
    await page.emulateMedia({ reducedMotion: "reduce" });
    await page.setViewportSize(PHONE);
    await installApp(page, TODAY);
    await openWithStoppedClock(page, "/accesso", AFTERNOON);
    await expect(splash(page)).toHaveAttribute("data-splash", "breve");
    await page.clock.runFor(50);
    // The mark and the name: the product of the opacities up to the splash
    const seen = await splash(page).evaluate((root) =>
      [".marchio__segno", ".marchio__tetto", ".marchio__nome"].map(
        (selector) => {
          let node: Element | null = root.querySelector(selector);
          let opacity = 1;
          while (node && node !== root) {
            opacity *= Number(getComputedStyle(node).opacity);
            node = node.parentElement;
          }
          return opacity;
        },
      ),
    );
    expect(seen).toEqual([1, 1, 1]);
    await page.clock.runFor(1029);
    await expect(splash(page)).toHaveCount(1);
    await page.clock.runFor(1);
    await gone(page);
  });

  test("CA-16: con il movimento ridotto la lunga finisce a 1750 ms", async ({
    page,
  }) => {
    await page.emulateMedia({ reducedMotion: "reduce" });
    await page.setViewportSize(PHONE);
    await installApp(page);
    await openWithStoppedClock(page, "/accesso", AFTERNOON);
    await expect(splash(page)).toHaveAttribute("data-splash", "lunga");
    await page.clock.runFor(1749);
    await expect(splash(page)).toHaveCount(1);
    await page.clock.runFor(1);
    await gone(page);
  });
});

test.describe("buio e deposito chiuso", () => {
  for (const [kind, state, length] of [
    ["breve", TODAY, 1400],
    ["lunga", undefined, 2900],
  ] as const) {
    test(`F6-4: al buio la ${kind} dura ${length} ms, come in chiaro`, async ({
      page,
    }) => {
      await page.emulateMedia({ colorScheme: "dark" });
      await page.setViewportSize(PHONE);
      await installApp(page, state);
      await openWithStoppedClock(page, "/accesso", AFTERNOON);
      await expect(splash(page)).toHaveAttribute("data-splash", kind);
      await page.clock.runFor(length - 1);
      await expect(splash(page)).toHaveCount(1);
      await page.clock.runFor(1);
      await gone(page);
    });
  }

  test("CA-12: con il deposito chiuso lo splash non c'è più a 1400 ms, senza errori", async ({
    page,
  }) => {
    const errors: string[] = [];
    page.on("pageerror", (error) => errors.push(error.message));
    await page.setViewportSize(PHONE);
    await installApp(page);
    await page.addInitScript(() => {
      const original = Storage.prototype.getItem;
      Storage.prototype.getItem = function (key: string) {
        if (this === window.localStorage) throw new Error("storage shut");
        return original.call(this, key);
      };
    });
    await openWithStoppedClock(page, "/accesso", AFTERNOON);
    await expect(splash(page)).toHaveAttribute("data-splash", "breve");
    await page.clock.runFor(1400);
    await gone(page);
    expect(await topAtCentre(page, 195, 422)).not.toBe("splash");
    await expect(page.getByRole("heading", { level: 1 }).first()).toBeVisible();
    expect(errors).toEqual([]);
  });
});

test.describe("salto", () => {
  test("CA-14: un tocco a 500 ms salta la lunga: c'è a 149 ms, a 150 ms no, indirizzo uguale", async ({
    page,
  }) => {
    await page.setViewportSize(PHONE);
    await installApp(page);
    await openWithStoppedClock(page, "/accesso", AFTERNOON);
    await expect(splash(page)).toHaveAttribute("data-splash", "lunga");
    const url = page.url();
    await page.clock.runFor(500);
    await page.mouse.click(195, 422);
    // The fade and its timer start together, in the same effect
    await expect
      .poll(() =>
        splash(page).evaluate((el) =>
          el.getAnimations().some((a) => !(a instanceof CSSAnimation)),
        ),
      )
      .toBe(true);
    await page.clock.runFor(149);
    await expect(splash(page)).toHaveCount(1);
    await page.clock.runFor(1);
    await gone(page);
    expect(page.url()).toBe(url);
  });

  test("CA-15: Spazio a 300 ms salta la breve dopo 150 ms", async ({
    page,
  }) => {
    await page.setViewportSize(PHONE);
    await installApp(page, TODAY);
    await openWithStoppedClock(page, "/accesso", AFTERNOON);
    await page.clock.runFor(300);
    await page.keyboard.press("Space");
    await expect
      .poll(() =>
        splash(page).evaluate((el) =>
          el.getAnimations().some((a) => !(a instanceof CSSAnimation)),
        ),
      )
      .toBe(true);
    await page.clock.runFor(150);
    await gone(page);
  });

  test("il tocco tenuto 300 ms sopra un controllo non lo attiva", async ({
    page,
  }) => {
    await page.setViewportSize(PHONE);
    await installApp(page, TODAY);
    await openWithStoppedClock(page, "/accesso", AFTERNOON);
    await expect(splash(page)).toHaveAttribute("data-splash", "breve");
    // A real button of the page, right under the finger
    await page.evaluate(() => {
      const probe = document.createElement("button");
      probe.id = "probe";
      probe.textContent = "Prova";
      probe.style.cssText =
        "position:fixed;left:120px;top:400px;width:150px;height:44px;z-index:1";
      (window as unknown as { probeClicks: number }).probeClicks = 0;
      probe.addEventListener("click", () => {
        (window as unknown as { probeClicks: number }).probeClicks += 1;
      });
      document.body.appendChild(probe);
    });
    const url = page.url();
    await page.mouse.move(195, 422);
    await page.mouse.down();
    await expect
      .poll(() =>
        splash(page).evaluate((el) =>
          el.getAnimations().some((a) => !(a instanceof CSSAnimation)),
        ),
      )
      .toBe(true);
    await page.clock.runFor(300);
    await gone(page);
    // The click that the browser would send to the control under the finger
    // while it is still down (a touch sends it to the element at the point)
    await page.evaluate(() => document.getElementById("probe")?.click());
    await page.mouse.up();
    const clicks = () =>
      page.evaluate(
        () => (window as unknown as { probeClicks: number }).probeClicks,
      );
    expect(await clicks()).toBe(0);
    expect(page.url()).toBe(url);
    expect(
      await page.evaluate(() => document.activeElement?.id ?? ""),
    ).not.toBe("probe");
    // Counter-proof: once the finger is up, the same button answers again
    await page.clock.runFor(400);
    await page.locator("#probe").click();
    expect(await clicks()).toBe(1);
  });
});

test.describe("giorno dello splash e colori", () => {
  const SAVED: LocalState = {
    lastLongDay: "2026-11-17",
    lastVersion: APP_VERSION,
    lastHiddenAt: "2026-11-18T02:49:00Z",
  };

  test("CA-5: alle 03:59 di Roma è breve", async ({ page }) => {
    await page.setViewportSize(PHONE);
    await installApp(page, SAVED);
    await openWithStoppedClock(
      page,
      "/accesso",
      new Date("2026-11-18T02:59:00Z"),
    );
    await expect(splash(page)).toHaveAttribute("data-splash", "breve");
  });

  test("CA-5: alle 04:00 di Roma è lunga", async ({ page }) => {
    await page.setViewportSize(PHONE);
    await installApp(page, SAVED);
    await openWithStoppedClock(
      page,
      "/accesso",
      new Date("2026-11-18T03:00:00Z"),
    );
    await expect(splash(page)).toHaveAttribute("data-splash", "lunga");
  });

  for (const scheme of ["light", "dark"] as const) {
    test(`F6-5: il logo dello splash usa i colori di notte (${scheme})`, async ({
      page,
    }) => {
      await page.emulateMedia({ colorScheme: scheme });
      await page.setViewportSize(PHONE);
      await page.clock.setFixedTime(SPLASH_NOW);
      await installApp(page);
      await page.goto("/accesso");
      await expect(splash(page)).toHaveAttribute("data-splash", "lunga");
      const strokes = await splash(page).evaluate((el) => ({
        roof: getComputedStyle(el.querySelector(".marchio__tetto")!).stroke,
        second: getComputedStyle(el.querySelector(".marchio__secondo")!).stroke,
        expectedA: (() => {
          const probe = document.createElement("span");
          probe.style.color = "var(--color-logo-a-notte)";
          el.appendChild(probe);
          const value = getComputedStyle(probe).color;
          probe.remove();
          return value;
        })(),
        expectedB: (() => {
          const probe = document.createElement("span");
          probe.style.color = "var(--color-logo-b-notte)";
          el.appendChild(probe);
          const value = getComputedStyle(probe).color;
          probe.remove();
          return value;
        })(),
      }));
      expect(strokes.roof).toBe(strokes.expectedA);
      expect(strokes.second).toBe(strokes.expectedB);
      expect(strokes.roof).toBe("rgb(242, 246, 243)");
      expect(strokes.second).toBe("rgb(143, 208, 203)");
    });
  }

  test("F6-6: tablet in verticale al buio: lo splash finisce e l'accesso si vede", async ({
    page,
  }) => {
    await page.emulateMedia({ colorScheme: "dark" });
    await page.setViewportSize({ width: 768, height: 1024 });
    await page.clock.setFixedTime(SPLASH_NOW);
    await installApp(page, { ...todayState(), hiddenAgoMs: 600_000 });
    await page.goto("/accesso");
    await expect(splash(page)).toHaveAttribute("data-splash", "breve");
    await expect(splash(page)).toHaveCount(0, { timeout: 5_000 });
    await expect(page.getByRole("heading", { level: 1 }).first()).toBeVisible();
    expect(await topAtCentre(page, 384, 512)).not.toBe("splash");
  });
});
