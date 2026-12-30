import { expect, test, type Page } from "@playwright/test";
import {
  nameField,
  openSignUp,
  passwordField,
  submitButton,
  tickRequired,
} from "../fixtures/accesso-password";

// Public screens of the sign-in (#11): one screenshot per state, at 390 and
// 1280 px (the two projects). Clock fixed, motion reduced so the stickers are
// already in place, the seconds countdown of "Controlla la posta" frozen.

const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;
const MAIL = "marco.dangelo@example.com";
const START = new Date("2026-10-23T10:00:00+02:00");

test.use({
  locale: "it-IT",
  timezoneId: "Europe/Rome",
  reducedMotion: "reduce",
});

async function settle(page: Page) {
  await page.evaluate(() => document.fonts.ready);
  // Take the pointer and the focus ring out of the picture.
  await page.mouse.move(0, 0);
}

test.describe("accesso e pagine pubbliche", () => {
  test.beforeEach(async ({ page }) => {
    await page.clock.install({ time: START });
  });

  test("accesso: stato normale", async ({ page }) => {
    await page.goto("/accesso");
    await expect(page.locator("h1:visible")).toHaveCount(1);
    await expect(
      page.getByRole("button", { name: "Continua con Google" }).first(),
    ).toBeVisible();
    await settle(page);
    await expect(page).toHaveScreenshot("accesso.png", { fullPage: true });
  });

  test("accesso: errore del fornitore", async ({ page }) => {
    await page.goto("/accesso?errore=google");
    await expect(page.locator(".avviso--errore:visible")).toContainText(
      "Accesso con Google non riuscito. Controlla la connessione e riprova.",
    );
    // On arrival the alert takes the focus (spec): wait for it, so the ring is
    // always in the picture.
    await expect(page.locator(".avviso--errore:visible")).toBeFocused();
    await settle(page);
    await expect(page).toHaveScreenshot("accesso-errore.png", {
      fullPage: true,
    });
  });

  test("accesso con la mail: inserimento", async ({ page }) => {
    await page.goto("/accesso");
    // On the phone the h1 is the phrase of the entrance (#553).
    await expect(page.locator("h1:visible")).toHaveText(
      /^(Entra|La casa,\s*in un posto solo\.)$/,
    );
    // From 1024 px the page puts the focus on the mail field once it is
    // hydrated: wait for it, or the shot may be taken before the ring.
    if ((page.viewportSize()?.width ?? 0) >= 1024) {
      await expect(page.getByLabel("La tua mail")).toBeFocused();
    }
    await settle(page);
    await expect(page).toHaveScreenshot("mail-inserimento.png", {
      fullPage: true,
    });
  });

  test("accesso con la mail: controlla la posta", async ({ page }) => {
    test.skip(!supabaseUrl, "NEXT_PUBLIC_SUPABASE_URL non impostato");
    await page.route("**/auth/v1/signup**", (route) =>
      route.fulfill({
        status: 200,
        contentType: "application/json",
        body: "{}",
      }),
    );
    const heading = page.getByRole("heading", {
      level: 1,
      name: "Conferma la tua mail",
    });
    await openSignUp(page);
    // The countdown runs on the clock of the page: stopped before the submit,
    // so what it reads does not depend on how long the sign-up takes (#1278).
    await page.clock.pauseAt(new Date(START.getTime() + 60_000));
    // The page may not be hydrated yet: retry the submit until it goes through.
    await expect(async () => {
      await nameField(page).fill("Marco", { timeout: 2000 });
      await page.getByLabel("La tua mail").fill(MAIL, { timeout: 2000 });
      await passwordField(page).fill("una-password-di-prova", {
        timeout: 2000,
      });
      await tickRequired(page);
      await submitButton(page).click({ timeout: 2000, noWaitAfter: true });
      await expect(heading).toBeVisible({ timeout: 2000 });
    }).toPass({ timeout: 15_000 });
    // The view takes the focus once its countdown is running: one second on.
    await expect(heading).toBeFocused();
    await page.clock.runFor(1000);
    await expect(
      page
        .getByText("Puoi chiederla tra 39 secondi", { exact: true })
        .filter({ visible: true }),
    ).toBeVisible();
    await expect(
      page.locator("main").getByText(MAIL).filter({ visible: true }),
    ).toBeVisible();
    await settle(page);
    await expect(page).toHaveScreenshot("mail-controlla-la-posta.png", {
      fullPage: true,
    });
  });

  test("link scaduto", async ({ page }) => {
    await page.goto("/accesso/link-scaduto");
    await expect(page.locator("h1:visible")).toHaveCount(1);
    await settle(page);
    await expect(page).toHaveScreenshot("link-scaduto.png", { fullPage: true });
  });

  test("termini d'uso", async ({ page }) => {
    await page.goto("/termini");
    await expect(
      page.getByRole("heading", { level: 1, name: "Termini d'uso" }),
    ).toBeVisible();
    await settle(page);
    await expect(page).toHaveScreenshot("termini.png", { fullPage: true });
  });

  test("informativa sulla privacy", async ({ page }) => {
    await page.goto("/privacy");
    await expect(
      page.getByRole("heading", {
        level: 1,
        name: "Informativa sulla privacy",
      }),
    ).toBeVisible();
    await settle(page);
    await expect(page).toHaveScreenshot("privacy.png", { fullPage: true });
  });

  // The dark theme follows the device setting (#147, CA-19).
  for (const [route, title, file] of [
    ["/termini", "Termini d'uso", "termini-scuro.png"],
    ["/privacy", "Informativa sulla privacy", "privacy-scuro.png"],
  ] as const) {
    test(`${route}: tema scuro`, async ({ page }) => {
      await page.emulateMedia({ colorScheme: "dark" });
      await page.goto(route);
      await expect(
        page.getByRole("heading", { level: 1, name: title }),
      ).toBeVisible();
      await settle(page);
      await expect(page).toHaveScreenshot(file, { fullPage: true });
    });
  }
});

// Entrance of /accesso on the phone (#1254): how it ends must be the still page
// of «accesso: stato normale», so these tests share its reference. No fake
// clock here: the positions are read frame by frame.
type Frame = {
  running: boolean;
  sheet: number;
  brand: number;
  lines: string;
  opacity: string;
};

/** Records every drawn frame of the entrance, from before the first paint. */
async function recordFrames(page: Page) {
  await page.addInitScript(() => {
    const frames: Frame[] = [];
    (window as unknown as { frames_: Frame[] }).frames_ = frames;
    const top = (el: Element) =>
      Math.round(el.getBoundingClientRect().top * 10) / 10;
    const tick = () => {
      const sheet = document.querySelector(".entrata__foglio");
      const brand = document.querySelector(".entrata__marchio");
      // The page streams in a hidden box first: skip what is not drawn.
      if (sheet && brand && sheet.getClientRects().length > 0) {
        const lines = [...document.querySelectorAll(".entrata__frase > span")];
        frames.push({
          running: document.documentElement.hasAttribute("data-entrata"),
          sheet: top(sheet),
          brand: top(brand),
          lines: lines.map(top).join(" "),
          opacity: [brand, ...lines, sheet]
            .map((el) => getComputedStyle(el).opacity)
            .join(" "),
        });
      }
      requestAnimationFrame(tick);
    };
    requestAnimationFrame(tick);
  });
}

/** Opens /accesso for the first time and waits for the end of the entrance. */
async function playEntrance(page: Page) {
  await recordFrames(page);
  await page.goto("/accesso");
  await expect(page.locator("h1:visible")).toHaveCount(1);
  const html = page.locator("html");
  await expect(html).not.toHaveAttribute("data-entrata", /.*/, {
    timeout: 10_000,
  });
  // A few frames after the end, to catch a late jump.
  const read = () =>
    page.evaluate(() => (window as unknown as { frames_: Frame[] }).frames_);
  await expect
    .poll(async () => (await read()).filter((f) => !f.running).length)
    .toBeGreaterThan(5);
  return read();
}

async function expectStillPage(page: Page) {
  await settle(page);
  await expect(page).toHaveScreenshot("accesso.png", { fullPage: true });
}

test.describe("accesso: entrata dal telefono (#1254)", () => {
  test.beforeEach(({}, info) => {
    test.skip(info.project.name !== "mobile", "l'entrata è del telefono");
  });

  test.describe("movimento normale", () => {
    test.use({ reducedMotion: "no-preference" });

    test("CA-1: il foglio parte sotto lo schermo, sale senza salti e finisce come la pagina ferma", async ({
      page,
    }) => {
      const frames = await playEntrance(page);
      const height = page.viewportSize()!.height;
      expect(frames[0]!.running).toBe(true);
      expect(frames[0]!.sheet).toBeGreaterThanOrEqual(height);
      for (let i = 1; i < frames.length; i += 1) {
        expect(
          frames[i]!.sheet,
          `il foglio scende al fotogramma ${i}`,
        ).toBeLessThanOrEqual(frames[i - 1]!.sheet + 0.5);
      }
      const after = frames.findIndex((f) => !f.running);
      const last = frames[after - 1]!;
      for (const frame of frames.slice(after)) {
        expect(Math.abs(frame.sheet - last.sheet)).toBeLessThanOrEqual(1);
        expect(Math.abs(frame.brand - last.brand)).toBeLessThanOrEqual(1);
      }
      await expectStillPage(page);
    });
  });

  test("CA-7: con il movimento ridotto niente si sposta e la fine è la pagina ferma", async ({
    page,
  }) => {
    const frames = await playEntrance(page);
    const end = frames.at(-1)!;
    for (const frame of frames) {
      expect([frame.sheet, frame.brand, frame.lines]).toEqual([
        end.sheet,
        end.brand,
        end.lines,
      ]);
    }
    expect(end.opacity).toBe("1 1 1 1");
    await expectStillPage(page);
  });
});
