import { expect, type Page } from "@playwright/test";

// Helpers of tests/e2e/accesso-entrata-1254.spec.ts: what the entrance of
// /accesso does, frame by frame, recorded from before the page loads.

export const ENTRANCE_KEY = "fn-accesso-entrata";
export const SHEET = ".entrata__foglio";

/**
 * For the specs that are not about the entrance: it counts as already seen, so
 * axe never reads the page while it fades in (#1304). Call before `goto`.
 */
export async function skipEntrance(page: Page) {
  await page.addInitScript((key) => {
    // Not every document has a storage (about:blank).
    try {
      localStorage.setItem(key, "1");
    } catch {}
  }, ENTRANCE_KEY);
}

export type Frame = {
  t: number;
  /** Top of the sheet in the window, and how far it is from its place */
  top: number;
  shift: number;
  sheetOpacity: number;
  /** The two lines of the phrase: opacity and vertical shift */
  lines: { opacity: number; y: number }[];
  brandOpacity: number;
  /** Part of the two strokes of the mark still to be drawn */
  dashes: number[];
};

/** The keyframes of the entrance (the folding of the head is another thing). */
export const ENTRANCE_ANIMATION =
  /^accesso-(tetto|secondo|scritta|sale|foglio|dissolvenza)$/;

type Recording = {
  frames: Frame[];
  /** Every value written in `data-entrata` (`null`: removed) */
  attributes: (string | null)[];
  /** One entry for each animation of the entrance that started */
  starts: string[];
  /** Times of the presses, of the lifts and of the keys */
  inputs: number[];
  /** Times at which `data-entrata` was taken away */
  removals: number[];
  /** Controls that received a click */
  clicked: string[];
};

declare global {
  interface Window {
    __entrance: Recording;
  }
}

export async function recordEntrance(page: Page) {
  await page.addInitScript((source) => {
    const entrance = new RegExp(source);
    const record: Recording = {
      frames: [],
      attributes: [],
      starts: [],
      inputs: [],
      removals: [],
      clicked: [],
    };
    window.__entrance = record;

    new MutationObserver((mutations) => {
      for (const mutation of mutations) {
        if (mutation.target !== document.documentElement) continue;
        const value = document.documentElement.getAttribute("data-entrata");
        record.attributes.push(value);
        if (value === null) record.removals.push(performance.now());
      }
    }).observe(document, {
      attributes: true,
      subtree: true,
      attributeFilter: ["data-entrata"],
    });

    // Registered before the listeners of the page: it hears everything first.
    for (const name of ["pointerdown", "pointerup", "keydown"]) {
      window.addEventListener(
        name,
        () => record.inputs.push(performance.now()),
        true,
      );
    }
    window.addEventListener(
      "click",
      (event) => {
        const control = (event.target as Element).closest(
          "a, button, input, label, select, textarea",
        );
        if (control) record.clicked.push(control.outerHTML.slice(0, 80));
      },
      true,
    );
    window.addEventListener(
      "animationstart",
      (event) => {
        const name = (event as AnimationEvent).animationName;
        if (!entrance.test(name)) return;
        const node = event.target as Element;
        const index = [...node.parentElement!.children].indexOf(node);
        record.starts.push(`${name} ${node.tagName} ${index}`);
      },
      true,
    );

    const shiftOf = (transform: string) =>
      transform === "none" ? 0 : new DOMMatrix(transform).m42;
    const sample = () => {
      const sheet = document.querySelector(".entrata__foglio");
      const brand = document.querySelector(".entrata__marchio");
      // Not the copy that React still keeps hidden before showing it.
      if (sheet && brand && sheet.getClientRects().length > 0) {
        const style = getComputedStyle(sheet);
        record.frames.push({
          t: performance.now(),
          top: sheet.getBoundingClientRect().top,
          shift: shiftOf(style.transform),
          sheetOpacity: Number(style.opacity),
          lines: [...document.querySelectorAll(".entrata__frase > span")].map(
            (line) => {
              const own = getComputedStyle(line);
              return {
                opacity: Number(own.opacity),
                y: shiftOf(own.transform),
              };
            },
          ),
          brandOpacity: Number(getComputedStyle(brand).opacity),
          dashes: [
            ...brand.querySelectorAll(".marchio__tetto, .marchio__secondo"),
          ].map((stroke) =>
            parseFloat(getComputedStyle(stroke).strokeDashoffset),
          ),
        });
      }
      requestAnimationFrame(sample);
    };
    requestAnimationFrame(sample);
  }, ENTRANCE_ANIMATION.source);
}

export const entranceAnimations = (page: Page) =>
  page.evaluate(
    (source) =>
      document
        .getAnimations()
        .filter((a) =>
          new RegExp(source).test((a as CSSAnimation).animationName),
        ).length,
    ENTRANCE_ANIMATION.source,
  );

/** Holds back the files of the app; returns what lets them go. */
export async function holdScripts(page: Page) {
  let release: () => void = () => {};
  const gate = new Promise<void>((resolve) => {
    release = resolve;
  });
  await page.route("**/_next/static/**/*.js", async (route) => {
    await gate;
    await route.continue().catch(() => undefined);
  });
  return release;
}

export const waitFrames = (page: Page, count: number) =>
  page.evaluate(
    (total) =>
      new Promise<void>((resolve) => {
        let done = 0;
        const step = () => {
          done += 1;
          if (done >= total) resolve();
          else requestAnimationFrame(step);
        };
        requestAnimationFrame(step);
      }),
    count,
  );

/** The entrance is over (or never started): everything is in its place. */
export async function atRest(page: Page) {
  await expect(page.locator("html[data-entrata]")).toHaveCount(0, {
    timeout: 10_000,
  });
  // «none» or, after an animation that holds its end, the identity matrix.
  await expect(page.locator(SHEET)).toHaveCSS(
    "transform",
    /^(none|matrix\(1, 0, 0, 1, 0, 0\))$/,
  );
  await expect(page.locator(SHEET)).toHaveCSS("opacity", "1");
  for (const line of await page.locator(".entrata__frase > span").all()) {
    await expect(line).toHaveCSS("transform", "none");
    await expect(line).toHaveCSS("opacity", "1");
  }
}

export const firstFrames = (page: Page) =>
  page.evaluate(() => window.__entrance.frames);

export const attributeValues = (page: Page) =>
  page.evaluate(() => window.__entrance.attributes);

/** Where the top of the sheet is when nothing shifts it. */
export const restTop = (page: Page) =>
  page.locator(SHEET).evaluate((sheet) => {
    const { transform } = getComputedStyle(sheet);
    const shift = transform === "none" ? 0 : new DOMMatrix(transform).m42;
    return sheet.getBoundingClientRect().top - shift;
  });

/**
 * Milliseconds from the last lift or key to the moment the page takes the sign
 * of the entrance away: its rules go with it, all is in place at the next
 * frame. Not measured on the frames, whose pace depends on the machine.
 */
export async function settleAfter(page: Page) {
  const handle = await page.waitForFunction(() => {
    const { inputs, removals } = window.__entrance;
    const from = inputs.at(-1);
    if (from === undefined) return false;
    const removed = removals.find((time) => time >= from);
    // Wrapped: a delay of 0 ms must not read as «not yet».
    return removed === undefined ? false : { delay: removed - from };
  });
  return ((await handle.jsonValue()) as { delay: number }).delay;
}

/**
 * The page is still from its first frame: no entrance, no animation, the
 * sheet inside the window and never moved.
 */
export async function expectNeverEntered(page: Page) {
  await page.waitForFunction(() => window.__entrance?.frames.length > 0);
  await waitFrames(page, 10);
  const { frames, attributes, starts } = await page.evaluate(
    () => window.__entrance,
  );
  expect(attributes).toEqual([]);
  expect(starts).toEqual([]);
  for (const frame of frames) {
    expect(frame.shift).toBe(0);
    expect(frame.top).toBeLessThan(page.viewportSize()!.height);
    expect(frame.sheetOpacity).toBe(1);
    expect(frame.brandOpacity).toBe(1);
    expect(frame.lines).toEqual([
      { opacity: 1, y: 0 },
      { opacity: 1, y: 0 },
    ]);
  }
}
