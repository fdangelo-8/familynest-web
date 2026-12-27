import { expect, test, type Locator, type Page } from "@playwright/test";

// F6 (#507): the scene of Oggi, the skeleton and the slow notice, on the
// gallery of `/design-system` (section `scena-oggi`, flag `?scena-oggi=1`).
// Criteria CA-22…CA-25, CA-27, CA-28 and F6-1…F6-3. «Momento mostrato» is the
// `data-momento` of the visible container.

const MOMENTS = ["mattina", "pomeriggio", "sera", "notte"] as const;

async function open(
  page: Page,
  scheme: "light" | "dark" = "light",
  reducedMotion: "no-preference" | "reduce" = "no-preference",
) {
  await page.emulateMedia({ colorScheme: scheme, reducedMotion });
  await page.setViewportSize({ width: 1280, height: 900 });
  await page.goto("/design-system?scena-oggi=1");
  await expect(page.getByTestId("ds-scena-mattina")).toBeVisible();
}

const visibleLayer = (scene: Locator) =>
  scene.locator(".scena__strato:visible");

test.describe("scena di Oggi", () => {
  test.beforeEach(({}, info) => {
    test.skip(
      info.project.name !== "desktop",
      "la galleria ha la sua finestra",
    );
  });

  test("CA-22: nel chiaro il momento mostrato è quello dell'esempio, decorativo e senza testo", async ({
    page,
  }) => {
    await open(page);
    for (const moment of MOMENTS) {
      const scene = page.getByTestId(`ds-scena-${moment}`).getByTestId("scena");
      await expect(scene).toHaveAttribute("aria-hidden", "true");
      const layer = visibleLayer(scene);
      await expect(layer).toHaveCount(1);
      await expect(layer).toHaveAttribute("data-momento", moment);
      await expect(layer).toHaveAttribute("aria-hidden", "true");
      const inside = await scene.evaluate((el) => ({
        text: el.textContent,
        texts: el.querySelectorAll("text, image, [href]").length,
        focusable: el.querySelectorAll(
          "a, button, input, select, textarea, [tabindex]",
        ).length,
      }));
      expect(inside).toEqual({ text: "", texts: 0, focusable: 0 });
    }
  });

  test("CA-23, F6-1: con l'attributo del tema scuro, a sistema chiaro, la scena è la notte", async ({
    page,
  }) => {
    await open(page);
    await page.evaluate(() => {
      document.documentElement.setAttribute("data-aspetto", "scuro");
    });
    for (const moment of MOMENTS) {
      const scene = page.getByTestId(`ds-scena-${moment}`).getByTestId("scena");
      await expect(visibleLayer(scene)).toHaveCount(1);
      await expect(visibleLayer(scene)).toHaveAttribute(
        "data-momento",
        "notte",
      );
      await expect(scene.locator(".solo-chiaro")).toBeHidden();
    }
  });

  test("CA-23, F6-1: nel tema scuro la scena è sempre la notte", async ({
    page,
  }) => {
    // 13:00 di Roma, come in F6-1
    await page.clock.setFixedTime(new Date("2026-11-18T12:00:00Z"));
    await open(page, "dark");
    for (const moment of MOMENTS) {
      const scene = page.getByTestId(`ds-scena-${moment}`).getByTestId("scena");
      await expect(visibleLayer(scene)).toHaveAttribute(
        "data-momento",
        "notte",
      );
      await expect(scene.locator(".solo-chiaro")).toBeHidden();
    }
  });

  test("CA-24: la forma del telefono è 390 × 300, la larga 768 × 300", async ({
    page,
  }) => {
    await open(page);
    const phone = visibleLayer(
      page.getByTestId("ds-scena-sera").getByTestId("scena"),
    ).locator("svg");
    await expect(phone).toHaveAttribute("viewBox", "0 0 390 300");
    await expect(phone).toHaveAttribute(
      "preserveAspectRatio",
      "xMidYMax slice",
    );
    const wide = visibleLayer(
      page.getByTestId("ds-scena-largo").getByTestId("scena"),
    ).locator("svg");
    await expect(wide).toHaveAttribute("viewBox", "0 0 768 300");
    await expect(wide).toHaveAttribute("preserveAspectRatio", "xMidYMax slice");
  });

  test("F6-2: la notte ha i colori della tavolozza", async ({ page }) => {
    await open(page, "dark");
    const svg = visibleLayer(
      page.getByTestId("ds-scena-notte").getByTestId("scena"),
    ).locator("svg");
    const drawn = await svg.evaluate((el) => ({
      stops: Array.from(el.querySelectorAll("stop")).map((s) =>
        (s.getAttribute("stop-color") ?? "").toLowerCase(),
      ),
      fills: Array.from(el.querySelectorAll("[fill]")).map((s) => ({
        tag: s.tagName.toLowerCase(),
        fill: (s.getAttribute("fill") ?? "").toLowerCase(),
        r: s.getAttribute("r"),
        opacity: s.getAttribute("opacity"),
      })),
    }));
    await expect(svg).toHaveAttribute("viewBox", "0 0 390 300");
    await expect(svg).toHaveAttribute("preserveAspectRatio", "xMidYMax slice");
    expect(drawn.stops).toEqual(["#081a33", "#1e3a5c"]);
    const colors = drawn.fills.map((f) => f.fill);
    for (const color of [
      "#1f3f50",
      "#16303e",
      "#c9d3da",
      "#0f3d44",
      "#ffdfa8",
      "#eef2f7",
      "#0c2140",
    ]) {
      expect(colors).toContain(color);
    }
    const moon = drawn.fills.find((f) => f.fill === "#eef2f7");
    expect(moon?.r).toBe("20");
    expect(drawn.fills.find((f) => f.fill === "#0c2140")?.r).toBe("18");
    const stars = drawn.fills.filter((f) => f.fill === "#e8eef6");
    expect(stars).toHaveLength(14);
    for (const star of stars) {
      expect(Number(star.r)).toBeGreaterThanOrEqual(0.8);
      expect(Number(star.r)).toBeLessThanOrEqual(1.3);
      expect(Number(star.opacity)).toBeGreaterThanOrEqual(0.42);
      expect(Number(star.opacity)).toBeLessThanOrEqual(0.89);
    }
  });

  test("F6-3: nessun filtro né fusione di colori sulla scena, in chiaro e al buio", async ({
    page,
  }) => {
    for (const scheme of ["light", "dark"] as const) {
      await open(page, scheme);
      const flat = await page.getByTestId("ds-scena-sera").evaluate((el) =>
        Array.from(el.querySelectorAll("*")).every((node) => {
          const style = getComputedStyle(node);
          return style.filter === "none" && style.mixBlendMode === "normal";
        }),
      );
      expect(flat, scheme).toBe(true);
    }
  });

  test("F6-5: al buio il fondo dietro la scena è #1d3536", async ({ page }) => {
    await open(page, "dark");
    await expect(
      page.getByTestId("ds-scena-sera").getByTestId("scena"),
    ).toHaveCSS("background-color", "rgb(29, 53, 54)");
  });

  test("CA-25: sera → notte: la scena nuova entra con 600 ms di opacità", async ({
    page,
  }) => {
    await open(page);
    const scene = page.getByTestId("ds-scena-cambio").getByTestId("scena");
    await expect(visibleLayer(scene)).toHaveAttribute("data-momento", "sera");
    await page
      .getByTestId("ds-scena-cambio")
      .getByRole("button", { name: "Notte", exact: true })
      .click();
    await expect(visibleLayer(scene)).toHaveAttribute("data-momento", "notte");
    const durations = await visibleLayer(scene).evaluate((el) =>
      el
        .getAnimations({ subtree: true })
        .filter((a) => (a as CSSAnimation).animationName === "scena-entra")
        .map((a) => a.effect?.getTiming().duration),
    );
    expect(durations).toEqual([600]);
  });

  test("CA-25: con il movimento ridotto il cambio è netto, senza animazioni", async ({
    page,
  }) => {
    await open(page, "light", "reduce");
    const scene = page.getByTestId("ds-scena-cambio").getByTestId("scena");
    await page
      .getByTestId("ds-scena-cambio")
      .getByRole("button", { name: "Notte", exact: true })
      .click();
    await expect(visibleLayer(scene)).toHaveAttribute("data-momento", "notte");
    const animations = await scene.evaluate(
      (el) => el.getAnimations({ subtree: true }).length,
    );
    expect(animations).toBe(0);
  });
});

test.describe("scheletro di Oggi e rete lenta", () => {
  test.beforeEach(({}, info) => {
    test.skip(
      info.project.name !== "desktop",
      "la galleria ha la sua finestra",
    );
  });

  test("CA-27: tre conti alti 30, quattro righe con il cerchio 40 × 40", async ({
    page,
  }) => {
    await open(page);
    const skeleton = page.getByTestId("ds-oggi-scheletro");
    await expect(skeleton).toHaveAttribute("aria-busy", "true");
    await expect(skeleton).toContainText("Caricamento in corso");
    const counts = skeleton.locator(".scheletro-oggi__conto");
    await expect(counts).toHaveCount(3);
    for (const box of await counts.evaluateAll((els) =>
      els.map((el) => el.getBoundingClientRect().height),
    )) {
      expect(Math.round(box)).toBe(30);
    }
    const circles = skeleton.locator(".scheletro-oggi__cerchio");
    await expect(circles).toHaveCount(4);
    for (const box of await circles.evaluateAll((els) =>
      els.map((el) => {
        const rect = el.getBoundingClientRect();
        return [Math.round(rect.width), Math.round(rect.height)];
      }),
    )) {
      expect(box).toEqual([40, 40]);
    }
  });

  test("CA-27: con il movimento ridotto nessuno scheletro pulsa", async ({
    page,
  }) => {
    await open(page, "light", "reduce");
    const animated = await page
      .getByTestId("ds-oggi-scheletro")
      .evaluate(
        (el) =>
          Array.from(el.querySelectorAll(".skeleton")).filter(
            (node) => node.getAnimations().length > 0,
          ).length,
      );
    expect(animated).toBe(0);
  });

  test("CA-28: la rete lenta è uno status con l'icona che gira", async ({
    page,
  }) => {
    await open(page);
    const notice = page.getByTestId("ds-rete-lenta");
    await expect(notice).toHaveAttribute("role", "status");
    await expect(notice).toContainText("Aggiorno…");
    const names = await notice
      .locator(".icona")
      .evaluate((el) =>
        el.getAnimations().map((a) => (a as CSSAnimation).animationName),
      );
    expect(names).toEqual(["gira"]);
  });

  test("CA-28: con il movimento ridotto l'icona è ferma", async ({ page }) => {
    await open(page, "light", "reduce");
    const count = await page
      .getByTestId("ds-rete-lenta")
      .locator(".icona")
      .evaluate((el) => el.getAnimations().length);
    expect(count).toBe(0);
  });

  test("la rete lenta sparisce dal flusso dopo 150 ms", async ({ page }) => {
    await open(page);
    await page.getByRole("button", { name: "Togli", exact: true }).click();
    await expect(page.getByTestId("ds-rete-lenta")).toHaveCount(0);
  });
});
