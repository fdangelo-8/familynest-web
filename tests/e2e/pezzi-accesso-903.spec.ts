import { readFileSync } from "node:fs";
import { join } from "node:path";
import { expect, test, type Locator, type Page } from "@playwright/test";
import { waitHydrated } from "../fixtures/esplora";

// #903: the scene of the access pages (`TodayScene shape="accesso"`) and the
// mark that draws itself in the phone entrance, on the gallery of
// `/design-system` (section `accesso-pezzi`). Criteria CA-1 … CA-15 of the
// issue; CA-15 (axe) is in `tests/a11y/pezzi-accesso-903.spec.ts`.

const FRAME = "ds-accesso-cornice-entrata";

const frameOf = (page: Page) =>
  page.getByTestId(FRAME).locator(".accesso-cornice");
const sceneOf = (page: Page) =>
  frameOf(page).locator(".accesso-cornice__scena");
// The picture itself: the mark in the text of the scene has its own svg.
const svgOf = (page: Page) => sceneOf(page).locator(".scena--accesso > svg");

async function open(
  page: Page,
  size: { width: number; height: number },
  aspetto: "chiaro" | "scuro" | "sistema" = "chiaro",
) {
  await page.setViewportSize(size);
  await page.goto("/design-system");
  await page.evaluate(
    (value) => document.documentElement.setAttribute("data-aspetto", value),
    aspetto,
  );
  await waitHydrated(page.getByTestId("ds-consensi"));
  await frameOf(page).evaluate((el) => el.scrollIntoView());
}

/** Fill colours, in drawing order, of the group of the theme that is visible */
async function visibleFills(page: Page, theme: "chiaro" | "scuro") {
  const group = svgOf(page).locator(
    theme === "chiaro" ? "g.solo-chiaro" : "g.solo-scuro",
  );
  await expect(group).toBeVisible();
  return group.evaluate((g) =>
    Array.from(g.querySelectorAll("[fill]")).map((el) => ({
      tag: el.tagName.toLowerCase(),
      fill: (el.getAttribute("fill") ?? "").toUpperCase(),
      r: el.getAttribute("r"),
      opacity: el.getAttribute("opacity"),
    })),
  );
}

const stopsOf = (svg: Locator, suffix: string) =>
  svg.evaluate(
    (el, wanted) =>
      Array.from(el.querySelectorAll("linearGradient"))
        .filter((g) => g.id.endsWith(wanted))
        .flatMap((g) =>
          Array.from(g.querySelectorAll("stop")).map((s) =>
            (s.getAttribute("stop-color") ?? "").toUpperCase(),
          ),
        ),
    suffix,
  );

test.describe("scena dell'accesso", () => {
  test.beforeEach(({}, info) => {
    test.skip(
      info.project.name !== "desktop",
      "la scena c'è solo dal computer (CA-7 prova il telefono a parte)",
    );
  });

  test("CA-1: un solo svg 720 × 800, aria-hidden, niente che prenda il fuoco", async ({
    page,
  }) => {
    await open(page, { width: 1280, height: 800 });
    await expect(sceneOf(page)).toHaveAttribute("aria-hidden", "true");
    await expect(sceneOf(page).locator(".scena--accesso svg")).toHaveCount(1);
    const svg = svgOf(page);
    await expect(svg).toHaveAttribute("viewBox", "0 0 720 800");
    await expect(svg).toHaveAttribute("preserveAspectRatio", "xMidYMax slice");
    const focusable = await sceneOf(page).evaluate(
      (el) =>
        el.querySelectorAll(
          "a, button, input, select, textarea, [tabindex], [contenteditable]",
        ).length,
    );
    expect(focusable).toBe(0);
  });

  test("CA-2: tema chiaro, sera con il sole, senza luna né stelle", async ({
    page,
  }) => {
    await open(page, { width: 1280, height: 800 }, "chiaro");
    expect(await stopsOf(svgOf(page), "-cielo-chiaro")).toEqual([
      "#3F4A86",
      "#765981",
      "#965F71",
      "#81595E",
    ]);
    const fills = await visibleFills(page, "chiaro");
    const color = (fill: string) => fills.filter((f) => f.fill === fill);
    const sun = fills.find((f) => f.fill === "#B7A583" && f.r === "74");
    const halo = fills.find((f) => f.fill === "#B7A583" && f.r === "122");
    expect(sun).toBeTruthy();
    expect(halo?.opacity).toBe("0.35");
    for (const fill of [
      "#31515E", // back hill
      "#0D363D", // roof
      "#869191", // house
      "#89856D", // window
      "#1B3C47", // front hill
    ]) {
      expect(color(fill), fill).toHaveLength(1);
    }
    expect(color("#EEF2F7")).toHaveLength(0);
    expect(color("#E8EEF6")).toHaveLength(0);
    await expect(svgOf(page).locator("g.solo-scuro")).toBeHidden();
  });

  for (const how of ["scuro", "sistema"] as const) {
    test(`CA-3: tema scuro (${how}), notte con luna e 14 stelle, senza sole`, async ({
      page,
    }) => {
      if (how === "sistema") {
        await page.emulateMedia({ colorScheme: "dark" });
      }
      await open(page, { width: 1280, height: 800 }, how);
      expect(await stopsOf(svgOf(page), "-cielo-scuro")).toEqual([
        "#091C35",
        "#122D43",
      ]);
      const fills = await visibleFills(page, "scuro");
      const color = (fill: string) => fills.filter((f) => f.fill === fill);
      expect(
        fills.find((f) => f.fill === "#EEF2F7" && f.r === "56"),
      ).toBeTruthy();
      expect(color("#E8EEF6")).toHaveLength(14);
      for (const fill of ["#14333F", "#0E2C35", "#778A8F", "#86856D"]) {
        expect(color(fill), fill).toHaveLength(1);
      }
      expect(color("#B7A583")).toHaveLength(0);
      await expect(svgOf(page).locator("g.solo-chiaro")).toBeHidden();
    });
  }

  test("CA-4: la scena è la stessa alle 08:00 e alle 23:00", async ({
    page,
  }) => {
    const markup: string[] = [];
    for (const when of [
      "2026-10-20T08:00:00+02:00",
      "2026-10-20T23:00:00+02:00",
    ]) {
      await page.clock.setFixedTime(new Date(when));
      await open(page, { width: 1280, height: 800 }, "chiaro");
      await expect(svgOf(page).locator("g.solo-chiaro")).toBeVisible();
      // The ids of the gradients come from `useId`: leave them out.
      markup.push(
        (
          await svgOf(page)
            .locator("g.solo-chiaro")
            .evaluate((el) => el.outerHTML)
        )
          .replace(/ id="[^"]*"/g, "")
          .replace(/url\(#[^)]*\)/g, "url()"),
      );
    }
    expect(markup[0]).toBe(markup[1]);
    expect(markup[0]).not.toContain("E8EEF6");
  });

  for (const width of [900, 1100, 1279]) {
    test(`CA-5: a ${width} px la casa sta al centro e il fondo è quello della finestra`, async ({
      page,
    }) => {
      await open(page, { width, height: 800 });
      const scene = sceneOf(page);
      await expect(scene).toBeVisible();
      const geometry = await page.evaluate(() => {
        const sceneEl = document.querySelector(
          '[data-testid="ds-accesso-cornice-entrata"] .accesso-cornice__scena',
        )!;
        const house = sceneEl.querySelector(
          'g.solo-chiaro rect[x="309"][y="554"]',
        )!;
        const s = sceneEl.getBoundingClientRect();
        const h = house.getBoundingClientRect();
        return {
          sceneCenter: s.left + s.width / 2,
          houseCenter: h.left + h.width / 2,
          sceneBottom: s.bottom,
          innerHeight: window.innerHeight,
          overflow:
            document.documentElement.scrollWidth -
            document.documentElement.clientWidth,
        };
      });
      expect(
        Math.abs(geometry.houseCenter - geometry.sceneCenter),
      ).toBeLessThanOrEqual(4);
      expect(
        Math.abs(geometry.sceneBottom - geometry.innerHeight),
      ).toBeLessThanOrEqual(1);
      expect(geometry.overflow).toBeLessThanOrEqual(0);
    });
  }

  test("CA-6: se la metà destra scorre, la scena resta ferma e non anima", async ({
    page,
  }) => {
    await open(page, { width: 1280, height: 600 });
    // A group taller than the window: the right half scrolls.
    await frameOf(page)
      .locator(".accesso-cornice__gruppo")
      .evaluate((el) => {
        const filler = document.createElement("div");
        filler.style.height = "1400px";
        el.appendChild(filler);
      });
    await frameOf(page).evaluate((el) => el.scrollIntoView());
    const before = await sceneOf(page).evaluate(
      (el) => el.getBoundingClientRect().top,
    );
    await page.mouse.wheel(0, 300);
    await expect
      .poll(() => page.evaluate(() => Math.round(window.scrollY)))
      .toBeGreaterThan(0);
    const after = await sceneOf(page).evaluate((el) => ({
      top: el.getBoundingClientRect().top,
      animations: el.getAnimations({ subtree: true }).length,
    }));
    expect(before).toBeCloseTo(0, 0);
    expect(after.top).toBeCloseTo(0, 0);
    expect(after.animations).toBe(0);
  });

  test("CA-8: niente testo, immagini o indirizzi esterni, nessuna richiesta fuori sede", async ({
    page,
  }) => {
    const urls: string[] = [];
    page.on("request", (request) => urls.push(request.url()));
    await open(page, { width: 1280, height: 800 });
    const origin = new URL(page.url()).origin;
    const foreign = urls.filter(
      (url) => url.startsWith("http") && new URL(url).origin !== origin,
    );
    const found = await svgOf(page).evaluate(
      (el) =>
        el.querySelectorAll("text, image, [href], [*|href], foreignObject")
          .length,
    );
    expect(found).toBe(0);
    expect(foreign).toEqual([]);
  });
});

test.describe("la scena non si vede sul telefono", () => {
  for (const size of [
    { width: 390, height: 844 },
    { width: 1280, height: 599 },
  ]) {
    test(`CA-7: a ${size.width}×${size.height} la scena non si vede e non chiama nulla`, async ({
      page,
    }, info) => {
      test.skip(info.project.name !== "desktop", "una volta sola");
      const requests: string[] = [];
      page.on("request", (request) => requests.push(request.url()));
      await open(page, size);
      await expect(sceneOf(page)).toBeHidden();
      await expect(svgOf(page)).toBeHidden();
      const images = requests.filter((url) =>
        /\.(png|jpe?g|webp|avif|gif|svg)(\?|$)/.test(url),
      );
      // Same pictures as before: the scene is inline, it adds no file.
      expect(images.filter((url) => /scena|accesso/i.test(url))).toEqual([]);
    });
  }
});

test.describe("il marchio si disegna nell'entrata del telefono", () => {
  test.beforeEach(({}, info) => {
    test.skip(
      info.project.name !== "mobile",
      "l'entrata c'è solo sul telefono",
    );
  });

  const mark = (page: Page) => frameOf(page).locator(".entrata__marchio");

  async function replay(page: Page) {
    await page.getByTestId("ds-rivedi-entrata").click();
    await expect(frameOf(page)).toHaveClass(/accesso-cornice--animata/);
  }

  /** Pause every animation of the frame and put it at `ms` */
  async function seek(page: Page, ms: number) {
    await frameOf(page).evaluate((el, time) => {
      for (const animation of el.getAnimations({ subtree: true })) {
        animation.pause();
        animation.currentTime = time;
      }
    }, ms);
  }

  const state = (page: Page) =>
    mark(page).evaluate((el) => {
      const offset = (selector: string) =>
        parseFloat(
          getComputedStyle(el.querySelector(selector)!).strokeDashoffset,
        );
      const lettering = Array.from(
        el.querySelectorAll(".marchio__lettere"),
      ).map((path) => parseFloat(getComputedStyle(path).opacity));
      return {
        roof: offset(".marchio__tetto"),
        second: offset(".marchio__secondo"),
        lettering,
      };
    });

  test("CA-9: tratti con pathLength 101; a 0 ms nascosti, a 1100 ms interi e scritta visibile", async ({
    page,
  }) => {
    await open(page, { width: 390, height: 844 });
    await replay(page);
    for (const selector of [".marchio__tetto", ".marchio__secondo"]) {
      await expect(
        mark(page).locator(`.marchio__intero ${selector}`),
      ).toHaveAttribute("pathLength", "101");
    }
    await expect
      .poll(() =>
        frameOf(page).evaluate(
          (el) => el.getAnimations({ subtree: true }).length,
        ),
      )
      .toBeGreaterThan(0);
    await seek(page, 0);
    expect(await state(page)).toMatchObject({ roof: 101, second: 101 });
    await seek(page, 1100);
    const end = await state(page);
    expect(end.roof).toBe(0);
    expect(end.second).toBe(0);
    expect(end.lettering).toEqual([1, 1]);
  });

  test("CA-10: a 350 ms il tetto è a metà e il secondo tratto no; a 650 ms la scritta non c'è", async ({
    page,
  }) => {
    await open(page, { width: 390, height: 844 });
    await replay(page);
    await expect
      .poll(() =>
        frameOf(page).evaluate(
          (el) => el.getAnimations({ subtree: true }).length,
        ),
      )
      .toBeGreaterThan(0);
    await seek(page, 350);
    const early = await state(page);
    expect(early.roof).toBeLessThan(101);
    expect(early.second).toBe(101);
    await seek(page, 650);
    expect((await state(page)).lettering).toEqual([0, 0]);
  });

  test("CA-11: con il movimento ridotto nessuna animazione cambia il tratto", async ({
    page,
  }) => {
    await page.emulateMedia({ reducedMotion: "reduce" });
    await open(page, { width: 390, height: 844 });
    await replay(page);
    const names = await mark(page).evaluate((el) =>
      el
        .getAnimations({ subtree: true })
        .map((animation) => (animation as CSSAnimation).animationName),
    );
    expect(names.filter((name) => /tetto|secondo|scritta/.test(name))).toEqual(
      [],
    );
    const dashes = await mark(page).evaluate((el) =>
      Array.from(
        el.querySelectorAll(
          ".marchio__intero .marchio__tetto, .marchio__intero .marchio__secondo",
        ),
      ).map((path) => {
        const style = getComputedStyle(path);
        return [style.strokeDasharray, parseFloat(style.strokeDashoffset)];
      }),
    );
    expect(dashes).toEqual([
      ["none", 0],
      ["none", 0],
    ]);
    // The mark still comes in, with the short fade of the entrance.
    const fade = await mark(page).evaluate((el) => {
      const style = getComputedStyle(el);
      return [style.animationName, style.animationDuration];
    });
    expect(fade).toEqual(["accesso-dissolvenza", "0.2s"]);
  });

  test("CA-12: senza la classe dell'entrata il marchio è intero e la scritta visibile", async ({
    page,
  }) => {
    await open(page, { width: 390, height: 844 });
    await expect(frameOf(page)).not.toHaveClass(/accesso-cornice--animata/);
    await expect(mark(page)).toBeVisible();
    expect(await state(page)).toEqual({
      roof: 0,
      second: 0,
      lettering: [1, 1],
    });
  });

  test("CA-13: fuori dall'entrata i tratti sono interi e senza animazione", async ({
    page,
  }) => {
    await open(page, { width: 390, height: 844 });
    await replay(page);
    const others = await page.evaluate(() =>
      Array.from(
        document.querySelectorAll(".marchio__tetto, .marchio__secondo"),
      )
        .filter((el) => !el.closest(".accesso-cornice--animata"))
        .map((el) => ({
          dash: getComputedStyle(el).strokeDasharray,
          offset: parseFloat(getComputedStyle(el).strokeDashoffset),
          animations: el.getAnimations().length,
          pathLength: el.getAttribute("pathLength"),
        })),
    );
    expect(others.length).toBeGreaterThan(0);
    for (const item of others) {
      expect(item).toEqual({
        dash: "none",
        offset: 0,
        animations: 0,
        // Only the mark of the entrance has the length (`Brand draw`).
        pathLength: null,
      });
    }
  });
});

test("CA-14: la specifica 553 dice 16rem e non ha più 30rem", () => {
  const text = readFileSync(
    join(process.cwd(), "docs/specifiche/553-accesso-grafica.md"),
    "utf8",
  );
  expect(text).not.toContain("30rem");
  expect(text).toContain("16rem");
});
