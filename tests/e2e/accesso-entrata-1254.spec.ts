import {
  expect,
  test,
  type CDPSession,
  type Locator,
  type Page,
} from "@playwright/test";
import { COMPUTER, PHONE } from "../fixtures/accesso-a20";
import { installApp, splashShown, watchSplash } from "../fixtures/splash";
import {
  ENTRANCE_ANIMATION,
  ENTRANCE_KEY,
  SHEET,
  entranceAnimations,
  atRest,
  attributeValues,
  expectNeverEntered,
  firstFrames,
  holdScripts,
  recordEntrance,
  restTop,
  settleAfter,
  waitFrames,
  type Frame,
} from "../fixtures/entrata-accesso";

// #1254: the entrance of /accesso starts with the first paint. The positions
// are recorded frame by frame from before the load (`recordEntrance`); «script
// trattenuti» = the files of `/_next/static/**/*.js` are held back, the inline
// script of the first frame runs anyway. Each test sets its own window.
// No data of a Nest is shown on this page, so there is no isolation test
// between Nests (requirement of #1254).

const sheet = (page: Page) => page.locator(SHEET);
const running = (page: Page) => page.locator("html[data-entrata]");
const mail = (page: Page) => page.getByLabel("La tua mail");
const google = (page: Page) =>
  page.getByRole("button", { name: "Continua con Google" });
const createLink = (page: Page) =>
  page
    .getByRole("link", { name: "Crea un account", exact: true })
    .filter({ visible: true });

/** The scripts have taken over the form. */
const hydrated = (page: Page) =>
  expect(page.locator("#accesso-mail-modulo")).not.toHaveAttribute(
    "data-attesa",
  );

const entranceKey = (page: Page) =>
  page.evaluate((key) => localStorage.getItem(key), ENTRANCE_KEY);

/** Nothing goes back: the sheet only rises, the phrase only appears. */
function expectOnlyForward(frames: Frame[]) {
  for (let i = 1; i < frames.length; i += 1) {
    const before = frames[i - 1]!;
    const now = frames[i]!;
    expect(now.top, `sheet, frame ${i}`).toBeLessThanOrEqual(before.top + 0.5);
    now.lines.forEach((line, n) => {
      expect(line.opacity, `line ${n}, frame ${i}`).toBeGreaterThanOrEqual(
        before.lines[n]!.opacity - 0.01,
      );
      expect(line.y, `line ${n}, frame ${i}`).toBeLessThanOrEqual(
        before.lines[n]!.y + 0.5,
      );
    });
    now.dashes.forEach((dash, n) => {
      // Once the entrance is over the dashes are gone (offset 0).
      expect(dash, `mark ${n}, frame ${i}`).toBeLessThanOrEqual(
        before.dashes[n]! + 0.5,
      );
    });
    expect(now.brandOpacity).toBeGreaterThanOrEqual(before.brandOpacity - 0.01);
  }
}

/** Every animation of the entrance started once. */
async function expectNoRestart(page: Page) {
  const starts = await page.evaluate(() => window.__entrance.starts);
  expect(starts.length).toBeGreaterThan(0);
  expect(starts.length).toBe(new Set(starts).size);
}

/** Slow motion of the CSS animations: they stay driven by the stylesheet. */
async function slowMotion(page: Page, rate: number): Promise<CDPSession> {
  const session = await page.context().newCDPSession(page);
  await session.send("Animation.enable");
  await session.send("Animation.setPlaybackRate", { playbackRate: rate });
  return session;
}

/** Moves the entrance to `time` ms, without taking it from the stylesheet. */
const seek = (page: Page, time: number) =>
  page.evaluate((to) => {
    for (const animation of document.getAnimations()) {
      animation.currentTime = to;
    }
  }, time);

const sheetTop = (page: Page) =>
  sheet(page).evaluate((node) => node.getBoundingClientRect().top);

test.describe("entrata di /accesso (#1254)", () => {
  test.beforeEach(async ({ page }) => {
    await page.setViewportSize(PHONE);
    await recordEntrance(page);
  });

  test.afterEach(async ({ page }) => {
    await page.unrouteAll({ behavior: "ignoreErrors" });
  });

  test("#1254 CA-1: con gli script trattenuti il foglio parte sotto la finestra e sale soltanto", async ({
    page,
  }) => {
    await holdScripts(page);
    await page.goto("/accesso", { waitUntil: "commit" });
    await atRest(page);
    const frames = await firstFrames(page);
    expect(frames[0]!.top).toBeGreaterThanOrEqual(PHONE.height);
    expectOnlyForward(frames);
    // It ends in its place, the one without any shift.
    expect(frames.at(-1)!.top).toBeCloseTo(await restTop(page), 0);
  });

  for (const arrival of [1500, 4000]) {
    test(`#1254 CA-2: script arrivati a ${arrival} ms, niente torna indietro e nessuna animazione riparte`, async ({
      page,
    }) => {
      const release = await holdScripts(page);
      await page.goto("/accesso", { waitUntil: "commit" });
      await page.waitForFunction((after) => {
        const first = window.__entrance.frames[0];
        return !!first && performance.now() - first.t >= after;
      }, arrival);
      release();
      await hydrated(page);
      await atRest(page);
      await waitFrames(page, 10);
      const frames = await firstFrames(page);
      expect(frames[0]!.top).toBeGreaterThanOrEqual(PHONE.height);
      expectOnlyForward(frames);
      await expectNoRestart(page);
      // Not cut short by the arrival of the scripts: the sheet takes its 3 s.
      const arrived = frames.find(
        (frame) => frame.top <= frames.at(-1)!.top + 0.5,
      )!;
      expect(arrived.t - frames[0]!.t).toBeGreaterThanOrEqual(2000);
    });
  }

  test("#1254 CA-3: durate e ritardi come nelle regole, a 3000 ms tutto è al suo posto", async ({
    page,
  }) => {
    await holdScripts(page);
    await slowMotion(page, 0.01);
    await page.goto("/accesso", { waitUntil: "commit" });
    await page.waitForFunction(() => window.__entrance.frames.length > 0);
    const timings = await page.evaluate(
      (source) =>
        document
          .getAnimations()
          .filter((animation) =>
            new RegExp(source).test((animation as CSSAnimation).animationName),
          )
          .map((animation) => {
            const effect = animation.effect as KeyframeEffect;
            const { duration, delay } = effect.getTiming();
            const name = (animation as CSSAnimation).animationName;
            return `${name} ${String(duration)} ${delay}`;
          })
          .sort(),
      ENTRANCE_ANIMATION.source,
    );
    // The writing of the mark is made of two parts, drawn together.
    expect(timings).toEqual([
      "accesso-foglio 1000 2000",
      "accesso-sale 900 1100",
      "accesso-sale 900 1550",
      "accesso-scritta 1100 0",
      "accesso-scritta 1100 0",
      "accesso-secondo 1100 0",
      "accesso-tetto 1100 0",
    ]);

    await seek(page, 3000);
    const rest = await restTop(page);
    expect(await sheetTop(page)).toBeCloseTo(rest, 0);
    await atRest(page);
  });

  test("#1254 CA-3: da sola, l'entrata finisce e toglie il segno", async ({
    page,
  }) => {
    await holdScripts(page);
    await page.goto("/accesso", { waitUntil: "commit" });
    await expect(running(page)).toHaveCount(1);
    await expect(running(page)).toHaveCount(0, { timeout: 8_000 });
    await atRest(page);
    expect(await entranceAnimations(page)).toBe(0);
  });

  test("#1254 CA-4: con la chiave già presente tutto è fermo dal primo fotogramma, anche ricaricando", async ({
    page,
  }) => {
    await page.addInitScript(
      (key) => localStorage.setItem(key, "1"),
      ENTRANCE_KEY,
    );
    await holdScripts(page);
    await page.goto("/accesso", { waitUntil: "commit" });
    await expectNeverEntered(page);
    await page.reload({ waitUntil: "commit" });
    await expectNeverEntered(page);
  });

  for (const scripts of ["trattenuti", "arrivati"] as const) {
    for (const key of ["Space", "Enter", "Tab"]) {
      test(`#1254 CA-5: il tasto ${key} chiude l'entrata entro 100 ms (script ${scripts})`, async ({
        page,
      }) => {
        if (scripts === "trattenuti") await holdScripts(page);
        await page.goto("/accesso", { waitUntil: "commit" });
        await expect(running(page)).toHaveCount(1);
        if (scripts === "arrivati") await hydrated(page);
        await page.keyboard.press(key);
        expect(await settleAfter(page)).toBeLessThanOrEqual(100);
        await atRest(page);
        expect(await entranceAnimations(page)).toBe(0);
        await expect(running(page)).toHaveCount(0);
        await expect(page).toHaveURL(/\/accesso$/);
        const clicked = await page.evaluate(() => window.__entrance.clicked);
        expect(clicked).toEqual([]);
      });
    }

    test(`#1254 CA-5: un clic a vuoto chiude l'entrata e non attiva niente (script ${scripts})`, async ({
      page,
    }) => {
      // Where «Continua con Google» is once the sheet is in place.
      await page.addInitScript(
        (key) => localStorage.setItem(key, "1"),
        ENTRANCE_KEY,
      );
      await page.goto("/accesso");
      await hydrated(page);
      const box = (await google(page).boundingBox())!;
      const x = box.x + box.width / 2;
      const y = box.y + box.height / 2;

      const fresh = await page
        .context()
        .browser()!
        .newContext({
          viewport: PHONE,
          baseURL: new URL(page.url()).origin,
        });
      try {
        const next = await fresh.newPage();
        await recordEntrance(next);
        if (scripts === "trattenuti") await holdScripts(next);
        await next.goto("/accesso", { waitUntil: "commit" });
        await expect(running(next)).toHaveCount(1);
        if (scripts === "arrivati") await hydrated(next);
        // The sheet is still under the window: here there is no control.
        await next.mouse.click(x, y);
        expect(await settleAfter(next)).toBeLessThanOrEqual(100);
        await atRest(next);
        expect(await entranceAnimations(next)).toBe(0);
        await expect(running(next)).toHaveCount(0);
        await expect(next).toHaveURL(/\/accesso$/);
        expect(await next.evaluate(() => window.__entrance.clicked)).toEqual(
          [],
        );
        await next.unrouteAll({ behavior: "ignoreErrors" });
      } finally {
        await fresh.close();
      }
    });
  }

  type Control = {
    name: string;
    target: (page: Page) => Locator;
    done: (page: Page) => Promise<unknown>;
  };
  const CONTROLS: Control[] = [
    {
      name: "campo mail",
      target: mail,
      done: (page) => expect(mail(page)).toBeFocused(),
    },
    {
      name: "«Crea un account»",
      target: createLink,
      done: (page) => expect(page).toHaveURL(/\/accesso\/crea-account$/),
    },
    {
      name: "«Continua con Google»",
      target: google,
      // The click itself is checked with the request to the provider.
      done: async () => {},
    },
  ];

  /** The sheet is rising: presses `control`, holds, checks, lifts. */
  async function tapWhileRising(
    page: Page,
    control: Control,
    finger: "mouse" | "tocco",
    still: boolean,
  ) {
    const target = control.target(page);
    await page.waitForFunction(() => window.__entrance.frames.length > 0);
    const session = await slowMotion(page, 0.1);
    await seek(page, 2450);
    const from = await sheetTop(page);
    await waitFrames(page, 6);
    // Counter-proof: it was really moving.
    expect(await sheetTop(page)).toBeLessThan(from - 0.5);

    const box = (await target.boundingBox())!;
    const x = box.x + box.width / 2;
    const y = box.y + box.height / 2;
    expect(y).toBeLessThan(PHONE.height);
    if (finger === "mouse") {
      await page.mouse.move(x, y);
      await page.mouse.down();
    } else {
      await session.send("Input.dispatchTouchEvent", {
        type: "touchStart",
        touchPoints: [{ x, y }],
      });
    }
    await expect(page.locator("html")).toHaveAttribute("data-entrata", "fermo");
    // Still on its way: stopped, not finished.
    await expect(running(page)).toHaveCount(1);
    if (still) {
      await waitFrames(page, 2);
      const held = await sheetTop(page);
      await waitFrames(page, 12);
      expect(await sheetTop(page)).toBeCloseTo(held, 1);
      expect(
        await target.evaluate(
          (node, point) =>
            node.contains(document.elementFromPoint(point.x, point.y)),
          { x, y },
        ),
      ).toBe(true);
    }
    if (finger === "mouse") await page.mouse.up();
    else {
      await session.send("Input.dispatchTouchEvent", {
        type: "touchEnd",
        touchPoints: [],
      });
    }
  }

  for (const finger of ["mouse", "tocco"] as const) {
    for (const scripts of ["trattenuti", "arrivati"] as const) {
      for (const control of CONTROLS) {
        // Google needs the scripts.
        if (control.target === google && scripts === "trattenuti") continue;
        test(`#1254 CA-6: un ${finger === "mouse" ? "clic" : "tocco"} su ${control.name} mentre il foglio sale (script ${scripts})`, async ({
          page,
        }) => {
          const asked: string[] = [];
          await page.route("**/auth/v1/authorize*", (route) => {
            asked.push(route.request().url());
            return route.fulfill({ status: 204 });
          });
          if (scripts === "trattenuti") await holdScripts(page);
          await page.goto("/accesso", { waitUntil: "commit" });
          await expect(running(page)).toHaveCount(1);
          if (scripts === "arrivati") await hydrated(page);
          // With a mouse the field takes the focus at the press, and the head
          // folds (specification 553 §3.1, as on the still page): the sheet
          // moves for that, not for the entrance. A finger focuses only when
          // lifted, and that is checked.
          const folds =
            control.target === mail &&
            finger === "mouse" &&
            scripts === "arrivati";
          await tapWhileRising(page, control, finger, !folds);
          await control.done(page);
          // Read in the page: a locator waits for the navigation to the
          // provider, which never ends.
          await expect
            .poll(() =>
              page.evaluate(() =>
                document.documentElement.hasAttribute("data-entrata"),
              ),
            )
            .toBe(false);
          if (control.target === google) {
            await expect.poll(() => asked.length).toBe(1);
            expect(asked[0]).toContain("provider=google");
          } else {
            expect(asked).toEqual([]);
          }
        });
      }
    }
  }

  test("#1254 CA-6: un tocco interrotto (scorrimento) chiude l'entrata", async ({
    page,
  }) => {
    await holdScripts(page);
    await page.goto("/accesso", { waitUntil: "commit" });
    await expect(running(page)).toHaveCount(1);
    const session = await page.context().newCDPSession(page);
    await session.send("Input.dispatchTouchEvent", {
      type: "touchStart",
      touchPoints: [{ x: 200, y: 600 }],
    });
    await session.send("Input.dispatchTouchEvent", {
      type: "touchCancel",
      touchPoints: [],
    });
    await expect(running(page)).toHaveCount(0);
    await atRest(page);
  });

  for (const scripts of ["trattenuti", "arrivati"] as const) {
    test(`#1254 CA-7: con il movimento ridotto c'è solo una dissolvenza di 200 ms (script ${scripts})`, async ({
      page,
    }) => {
      await page.emulateMedia({ reducedMotion: "reduce" });
      if (scripts === "trattenuti") await holdScripts(page);
      await slowMotion(page, 0.01);
      await page.goto("/accesso", { waitUntil: "commit" });
      await page.waitForFunction(() => window.__entrance.frames.length > 0);
      if (scripts === "arrivati") await hydrated(page);
      const animations = await page.evaluate(
        (source) =>
          document
            .getAnimations()
            .filter((animation) =>
              new RegExp(source).test(
                (animation as CSSAnimation).animationName,
              ),
            )
            .map((animation) => {
              const effect = animation.effect as KeyframeEffect;
              const { duration, delay } = effect.getTiming();
              const moves = effect
                .getKeyframes()
                .some((frame) => "transform" in frame || "translate" in frame);
              return `${(animation as CSSAnimation).animationName} ${String(duration)} ${delay} ${moves}`;
            }),
        ENTRANCE_ANIMATION.source,
      );
      // Mark, both lines of the phrase (also the second) and sheet.
      expect(animations).toEqual(
        Array(4).fill("accesso-dissolvenza 200 0 false"),
      );
      const rest = await restTop(page);
      const early = (await page.evaluate(() => window.__entrance.frames[0]))!;
      expect(early.top).toBeCloseTo(rest, 0);
      expect(early.sheetOpacity).toBeLessThan(1);
      for (const line of early.lines) expect(line.y).toBe(0);

      await seek(page, 300);
      const state = await page.evaluate(() =>
        [
          ".entrata__marchio",
          ".entrata__frase > span:nth-child(1)",
          ".entrata__frase > span:nth-child(2)",
          ".entrata__foglio",
        ].map((selector) => {
          const style = getComputedStyle(document.querySelector(selector)!);
          return `${style.opacity} ${style.transform}`;
        }),
      );
      expect(state).toEqual(Array(4).fill("1 none"));
      const frames = await page.evaluate(() => window.__entrance.frames);
      for (const frame of frames) expect(frame.top).toBeCloseTo(rest, 0);
    });
  }

  test("#1254 CA-8: con un cambio pagina interno l'entrata parte dal primo fotogramma", async ({
    page,
  }) => {
    await page.goto("/accesso/crea-account");
    const back = page.getByRole("link", { name: "Indietro", exact: true });
    await expect(back).toBeVisible();
    await page.evaluate(() => {
      (window as unknown as { sameDocument: boolean }).sameDocument = true;
    });
    expect(await entranceKey(page)).toBeNull();
    await waitForScripts(page);
    await back.click();
    await expect(page).toHaveURL(/\/accesso$/);
    await atRest(page);
    // A change of page inside the app, not a load.
    expect(
      await page.evaluate(
        () => (window as unknown as { sameDocument?: boolean }).sameDocument,
      ),
    ).toBe(true);
    const frames = await firstFrames(page);
    expect(frames[0]!.top).toBeGreaterThanOrEqual(PHONE.height);
    expectOnlyForward(frames);
    await expectNoRestart(page);
    expect(await entranceKey(page)).toBe("1");
  });

  for (const moment of ["mentre è in corso", "dopo la fine"]) {
    test(`#1254 CA-9: lasciando la pagina ${moment} e tornando, l'entrata non si ripete`, async ({
      page,
    }) => {
      // Long enough not to end by itself before the page is left.
      const session = await slowMotion(
        page,
        moment === "mentre è in corso" ? 0.01 : 1,
      );
      await page.goto("/accesso");
      await hydrated(page);
      await expect(running(page)).toHaveCount(
        moment === "mentre è in corso" ? 1 : 0,
        { timeout: 8_000 },
      );
      // No tap and no key: only the change of page.
      await page.evaluate(() =>
        (
          window as unknown as { next: { router: { push(to: string): void } } }
        ).next.router.push("/accesso/crea-account"),
      );
      await expect(page).toHaveURL(/\/accesso\/crea-account$/);
      await expect(running(page)).toHaveCount(0);
      await session.send("Animation.setPlaybackRate", { playbackRate: 1 });
      const marks = (await attributeValues(page)).length;
      await page.evaluate(() => {
        window.__entrance.frames.length = 0;
      });
      await page.getByRole("link", { name: "Indietro", exact: true }).click();
      await expect(page).toHaveURL(/\/accesso$/);
      await waitFrames(page, 20);
      expect((await attributeValues(page)).length).toBe(marks);
      const frames = await page.evaluate(() => window.__entrance.frames);
      const visible = frames.filter((frame) => frame.lines.length > 0);
      expect(visible.length).toBeGreaterThan(0);
      for (const frame of visible) {
        expect(frame.top).toBeCloseTo(visible.at(-1)!.top, 0);
        expect(frame.top).toBeLessThan(PHONE.height);
      }
    });
  }

  const NOTICES = [
    [
      "?errore=google",
      "Accesso con Google non riuscito. Controlla la connessione e riprova.",
    ],
    ["?account=eliminato", "Il tuo account è stato eliminato."],
  ] as const;

  for (const [query, text] of NOTICES) {
    test(`#1254 CA-10: con ${query} avviso e foglio sono fermi dal primo fotogramma`, async ({
      page,
    }) => {
      const release = await holdScripts(page);
      await page.goto(`/accesso${query}`, { waitUntil: "commit" });
      await expect(page.getByText(text)).toBeVisible();
      await expectNeverEntered(page);
      expect(await entranceKey(page)).toBe("1");
      release();
      await hydrated(page);
      await expectNeverEntered(page);
      // It counts as seen: not at the next opening without the notice.
      await page.goto("/accesso", { waitUntil: "commit" });
      await expectNeverEntered(page);
    });
  }

  for (const mode of ["getter", "lettura", "scrittura", "tutto"] as const) {
    test(`#1254 CA-11: memoria bloccata (${mode}), pagina ferma e usabile senza errori`, async ({
      page,
    }) => {
      const errors: string[] = [];
      page.on("pageerror", (error) => errors.push(error.message));
      page.on("console", (message) => {
        if (message.type() === "error") errors.push(message.text());
      });
      await page.addInitScript((how) => {
        const blocked = () => {
          throw new DOMException("blocked", "SecurityError");
        };
        if (how === "getter") {
          for (const name of ["localStorage", "sessionStorage"]) {
            Object.defineProperty(window, name, {
              configurable: true,
              get: blocked,
            });
          }
          return;
        }
        const methods = {
          lettura: ["getItem"],
          scrittura: ["setItem"],
          tutto: ["getItem", "setItem", "removeItem", "clear", "key"],
        }[how];
        for (const method of methods) {
          Object.defineProperty(Storage.prototype, method, {
            configurable: true,
            value: blocked,
          });
        }
      }, mode);
      const release = await holdScripts(page);
      await page.goto("/accesso", { waitUntil: "commit" });
      await expectNeverEntered(page);
      release();
      await hydrated(page);
      await mail(page).click();
      await mail(page).fill("marco@esempio.test");
      await expect(mail(page)).toHaveValue("marco@esempio.test");
      // Now the head folds for the focus: only the entrance must stay away.
      expect(await attributeValues(page)).toEqual([]);
      expect(await page.evaluate(() => window.__entrance.starts)).toEqual([]);
      expect(errors).toEqual([]);
    });
  }

  test("#1254 CA-13: al computer niente entrata e nessuna chiave, anche dopo gli script", async ({
    page,
  }) => {
    for (const size of [COMPUTER, { width: 900, height: 600 }]) {
      await page.setViewportSize(size);
      await page.goto("/accesso");
      await hydrated(page);
      await waitFrames(page, 10);
      expect(await attributeValues(page)).toEqual([]);
      expect(await entranceAnimations(page)).toBe(0);
      expect(await entranceKey(page)).toBeNull();
    }
  });

  test("#1254 CA-14: app installata, la prima volta entrata senza splash; la seconda splash e accesso fermo", async ({
    page,
    context,
  }) => {
    await installApp(page, undefined, { entranceSeen: false });
    await watchSplash(page);
    await page.goto("/accesso");
    await atRest(page);
    expect((await firstFrames(page))[0]!.top).toBeGreaterThanOrEqual(
      PHONE.height,
    );
    expect(await splashShown(page)).toBe(false);

    // Another launch of the app: a new page, without the mark of the launch.
    const next = await context.newPage();
    await next.setViewportSize(PHONE);
    await recordEntrance(next);
    await next.goto("/accesso");
    await expect.poll(() => splashShown(next)).toBe(true);
    await hydrated(next);
    await expectNeverEntered(next);
  });
});

/** The app has started: the links change page without loading it. */
async function waitForScripts(page: Page) {
  await page.waitForFunction(() =>
    Object.keys(document.querySelector("form") ?? {}).some((key) =>
      key.startsWith("__reactFiber$"),
    ),
  );
}

test.describe("entrata di /accesso senza JavaScript (#1254)", () => {
  test.use({ javaScriptEnabled: false, viewport: PHONE });

  test("#1254 CA-12: foglio e frase sono al loro posto e la pagina non si muove", async ({
    page,
  }) => {
    await page.goto("/accesso");
    await expect(running(page)).toHaveCount(0);
    await expect(
      page.getByRole("heading", {
        level: 1,
        name: /La casa,\s*in un posto solo\./,
      }),
    ).toBeVisible();
    await expect(mail(page)).toBeInViewport();
    await expect(google(page)).toBeInViewport();
    const state = await page.evaluate(() => ({
      animations: document.getAnimations().length,
      opacity: [
        ...document.querySelectorAll(
          ".entrata__frase > span, .entrata__foglio",
        ),
      ].map((node) => getComputedStyle(node).opacity),
      transform: getComputedStyle(document.querySelector(".entrata__foglio")!)
        .transform,
    }));
    expect(state).toEqual({
      animations: 0,
      opacity: ["1", "1", "1"],
      transform: "none",
    });
  });
});
