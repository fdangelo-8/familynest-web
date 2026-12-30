import { expect, test, type Page } from "@playwright/test";
import { COMPUTER, PHONE } from "../fixtures/accesso-a20";
import { ENTRANCE_KEY, SHEET } from "../fixtures/entrata-accesso";

// #1275: the collapsed head of /accesso. On the phone (any window that is not
// at least 900x600) with reduced motion it fades in 150 ms; on the computer
// nothing moves. The visitor has no session and the entrance has already been
// seen. No data of a Nest is shown on this page, so there is no isolation test
// between Nests (requirement of #1275).

const MOTIONS = ["no-preference", "reduce"] as const;
const MOTION_NAME = {
  "no-preference": "movimento normale",
  reduce: "movimento ridotto",
} as const;

/** Windows on the two sides of the limit of the computer shape. */
const PHONE_EDGES = [
  { width: 899, height: 900 },
  { width: 900, height: 599 },
];
const COMPUTER_EDGE = { width: 900, height: 600 };

const NOTICES = [
  [
    "?errore=google",
    "Accesso con Google non riuscito. Controlla la connessione e riprova.",
  ],
  [
    "?errore=apple",
    "Accesso con Apple non riuscito. Controlla la connessione e riprova.",
  ],
  ["?account=eliminato", "Il tuo account è stato eliminato."],
] as const;

/** The only animation of the sheet with the folded head and reduced motion. */
const FADE = {
  name: "accesso-raccolta-dissolvenza",
  duration: 150,
  delay: 0,
  fromOpacity: "0",
  moves: false,
};

const mail = (page: Page) => page.getByLabel("La tua mail");
const sheet = (page: Page) => page.locator(SHEET);
const phrase = (page: Page) =>
  page.getByRole("heading", {
    level: 1,
    name: /La casa,\s*in un posto solo\./,
  });
const enter = (page: Page) =>
  page.getByRole("button", { name: "Entra", exact: true });

/** The scripts have taken over the form. */
const hydrated = (page: Page) =>
  expect(page.locator("#accesso-mail-modulo")).not.toHaveAttribute(
    "data-attesa",
  );

async function open(page: Page, query = "") {
  await page.goto(`/accesso${query}`);
  await expect(enter(page)).toBeVisible();
  await hydrated(page);
}

/** The animations of the sheet itself (not of what it holds). */
const sheetAnimations = (page: Page) =>
  sheet(page).evaluate((node) =>
    node.getAnimations().map((animation) => {
      const effect = animation.effect as KeyframeEffect;
      const { duration, delay } = effect.getTiming();
      const frames = effect.getKeyframes();
      return {
        name: (animation as CSSAnimation).animationName,
        duration,
        delay,
        fromOpacity: String(frames[0]?.opacity),
        moves: frames.some(
          (frame) => "transform" in frame || "translate" in frame,
        ),
      };
    }),
  );

/** Every running or held animation of the page, with the class of its node. */
const pageAnimations = (page: Page) =>
  page.evaluate(() =>
    document.getAnimations().map((animation) => {
      const target = (animation.effect as KeyframeEffect).target;
      return `${(animation as CSSAnimation).animationName} ${
        target?.classList.contains("entrata__foglio") ? "foglio" : "altro"
      }`;
    }),
  );

const focusMail = async (page: Page) => {
  await mail(page).focus();
  await expect(mail(page)).toBeFocused();
};

const phraseBox = (page: Page) =>
  phrase(page).evaluate((node) => {
    const { width, height } = node.getBoundingClientRect();
    return { width, height, display: getComputedStyle(node).display };
  });

test.describe("testa raccolta di /accesso (#1275)", () => {
  test.beforeEach(async ({ page }) => {
    await page.setViewportSize(PHONE);
    await page.addInitScript(
      (key) => localStorage.setItem(key, "1"),
      ENTRANCE_KEY,
    );
  });

  test.afterEach(async ({ page }) => {
    await page.unrouteAll({ behavior: "ignoreErrors" });
  });

  test("#1275 CA-1: con il movimento ridotto il fuoco sulla mail fa solo una dissolvenza di 150 ms", async ({
    page,
  }) => {
    await page.emulateMedia({ reducedMotion: "reduce" });
    for (const size of [PHONE, ...PHONE_EDGES]) {
      await page.setViewportSize(size);
      await open(page);
      // Counter-proof: before the focus nothing is there.
      expect(await sheetAnimations(page)).toEqual([]);
      await focusMail(page);
      expect(await sheetAnimations(page), JSON.stringify(size)).toEqual([FADE]);
    }
  });

  test("#1275 CA-1: finché la pagina aspetta gli script il campo col fuoco non raccoglie la testa", async ({
    page,
  }) => {
    await page.emulateMedia({ reducedMotion: "reduce" });
    let release: () => void = () => {};
    const gate = new Promise<void>((resolve) => {
      release = resolve;
    });
    await page.route("**/_next/static/**/*.js", async (route) => {
      await gate;
      await route.continue().catch(() => undefined);
    });
    await page.goto("/accesso", { waitUntil: "commit" });
    await expect(page.locator("#accesso-mail-modulo")).toHaveAttribute(
      "data-attesa",
      "",
    );
    await focusMail(page);
    expect(await sheetAnimations(page)).toEqual([]);
    release();
    await hydrated(page);
    await focusMail(page);
    await expect.poll(() => sheetAnimations(page)).toEqual([FADE]);
  });

  for (const [query, text] of NOTICES) {
    test(`#1275 CA-2: con il movimento ridotto e ${query} l'avviso è visibile e il foglio si dissolve`, async ({
      page,
    }) => {
      await page.emulateMedia({ reducedMotion: "reduce" });
      for (const size of [PHONE, ...PHONE_EDGES]) {
        await page.setViewportSize(size);
        await open(page, query);
        await expect(page.getByText(text)).toBeVisible();
        expect(await sheetAnimations(page), JSON.stringify(size)).toEqual([
          FADE,
        ]);
      }
    });
  }

  test("#1275 CA-3: con il movimento ridotto la frase resta un titolo ma è nascosta alla vista", async ({
    page,
  }) => {
    await page.emulateMedia({ reducedMotion: "reduce" });
    for (const size of [PHONE, ...PHONE_EDGES]) {
      await page.setViewportSize(size);
      await open(page);
      // Counter-proof: at rest it is a real block of text.
      expect((await phraseBox(page)).height).toBeGreaterThan(30);
      await focusMail(page);
      await expect(phrase(page)).toHaveCount(1);
      const box = await phraseBox(page);
      expect(box.width, JSON.stringify(size)).toBe(1);
      expect(box.height).toBe(1);
      expect(box.display).not.toBe("none");
    }
  });

  test("#1275 CA-4: con il movimento normale il foglio sale in 300 ms, come prima", async ({
    page,
  }) => {
    for (const size of [PHONE, ...PHONE_EDGES]) {
      await page.setViewportSize(size);
      await open(page);
      expect(await sheetAnimations(page)).toEqual([]);
      await focusMail(page);
      const animations = await sheetAnimations(page);
      expect(animations, JSON.stringify(size)).toHaveLength(1);
      expect(animations[0]).toMatchObject({
        name: "accesso-raccogli",
        duration: 300,
        delay: 0,
        moves: true,
      });
    }
  });

  for (const motion of MOTIONS) {
    test(`#1275 CA-5: al computer, ${MOTION_NAME[motion]}, il fuoco sulla mail all'apertura non muove il foglio`, async ({
      page,
    }) => {
      await page.emulateMedia({ reducedMotion: motion });
      for (const size of [COMPUTER, COMPUTER_EDGE]) {
        await page.setViewportSize(size);
        await open(page);
        // The page puts the focus there by itself.
        await expect(mail(page)).toBeFocused();
        expect(await sheetAnimations(page), JSON.stringify(size)).toEqual([]);
      }
    });

    test(`#1275 CA-6: al computer, ${MOTION_NAME[motion]}, con un avviso il foglio non si muove`, async ({
      page,
    }) => {
      await page.emulateMedia({ reducedMotion: motion });
      for (const size of [COMPUTER, COMPUTER_EDGE]) {
        await page.setViewportSize(size);
        for (const [query, text] of NOTICES) {
          await open(page, query);
          await expect(page.getByText(text)).toBeVisible();
          const where = `${query} ${JSON.stringify(size)}`;
          expect(await sheetAnimations(page), where).toEqual([]);
          // Also with a field in use, once the page is ready.
          await focusMail(page);
          expect(await sheetAnimations(page), where).toEqual([]);
        }
      }
    });
  }

  test("#1275 CA-7: con il movimento ridotto, a riposo, il foglio è fermo e la frase si vede", async ({
    page,
  }) => {
    await page.emulateMedia({ reducedMotion: "reduce" });
    for (const size of [PHONE, ...PHONE_EDGES]) {
      await page.setViewportSize(size);
      await open(page);
      await expect(mail(page)).not.toBeFocused();
      expect(await sheetAnimations(page), JSON.stringify(size)).toEqual([]);
      await expect(phrase(page)).toBeVisible();
      await expect(phrase(page)).toBeInViewport();
      const box = await phraseBox(page);
      expect(box.width).toBeGreaterThan(100);
      expect(box.height).toBeGreaterThan(30);
    }
  });

  test("#1275 CA-8: con il movimento ridotto «Entra» non ha transizioni né animazioni e si muove solo il foglio", async ({
    page,
  }) => {
    const styles = () =>
      enter(page).evaluate((node) => {
        const style = getComputedStyle(node);
        return {
          transitionDuration: style.transitionDuration,
          animationName: style.animationName,
        };
      });
    await page.emulateMedia({ reducedMotion: "reduce" });
    await open(page);
    await focusMail(page);
    expect(await styles()).toEqual({
      transitionDuration: "0s",
      animationName: "none",
    });
    // The global rule is not loosened: nothing else moves on the page.
    expect(await pageAnimations(page)).toEqual([
      "accesso-raccolta-dissolvenza foglio",
    ]);
  });
});
