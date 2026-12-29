import AxeBuilder from "@axe-core/playwright";
import type { Page } from "@playwright/test";
import {
  dayArea,
  dayPath,
  desktopOnly,
  expect,
  main,
  openComputer,
  panel,
  test,
} from "../fixtures/calendario-computer";
import { buildConflictNest } from "../visual/calendario-computer-stessa-ora-helpers";

// #1190: accessibility of the red edge on each block in conflict: axe, contrast
// of the edge (WCAG 1.4.11), accessible names, keyboard focus and selection,
// text at 200%.

desktopOnly();

const EDGE = /(^| )blocco-orario--stessa-ora( |$)/;
const CARD_EDGE = /(^| )corsie__scheda--stessa-ora( |$)/;
const NAME =
  "17:00 Commercialista, Giovedì 10, alla stessa ora di «Porti Tommaso a calcio»";
const CARD_NAME =
  "Commercialista 17:00, Giovedì 10, alla stessa ora di «Porti Tommaso a calcio»";

async function expectNoViolations(page: Page, state: string) {
  const results = await new AxeBuilder({ page }).analyze();
  const found = results.violations
    .filter((v) => v.impact === "serious" || v.impact === "critical")
    .map(
      (v) => `${v.id}: ${v.nodes.map((n) => n.target.join(" ")).join(", ")}`,
    );
  expect(found, state).toEqual([]);
}

/** Contrast of the edge against the page, the tints of the blocks and «Occupato». */
const edgeContrasts = (page: Page) =>
  page.evaluate(() => {
    const canvas = document.createElement("canvas").getContext("2d")!;
    const luminance = (token: string) => {
      const probe = document.createElement("div");
      probe.style.color = `var(${token})`;
      document.body.append(probe);
      canvas.fillStyle = getComputedStyle(probe).color;
      probe.remove();
      canvas.clearRect(0, 0, 1, 1);
      canvas.fillRect(0, 0, 1, 1);
      const [r, g, b] = [...canvas.getImageData(0, 0, 1, 1).data].map((v) => {
        const s = v / 255;
        return s <= 0.04045 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4;
      });
      return 0.2126 * r! + 0.7152 * g! + 0.0722 * b!;
    };
    const edge = luminance("--color-allerta");
    const tints = ["corallo", "glicine", "menta", "blu", "ambra", "cannella"];
    return [
      "--color-carta",
      "--color-carta-2",
      "--color-membro-neutro-tinta",
      ...tints.map((name) => `--color-membro-${name}-tinta`),
    ].map((token) => {
      const [light, dark] = [edge, luminance(token)].sort((a, b) => b - a);
      return { token, ratio: (light! + 0.05) / (dark! + 0.05) };
    });
  });

async function focusByKeyboard(page: Page, name: string) {
  const target = main(page).getByRole("link", { name, exact: true });
  await target.focus();
  await page.keyboard.press("Shift+Tab");
  await page.keyboard.press("Tab");
  await expect(target).toBeFocused();
  return target;
}

const outlineOf = (node: Element) => getComputedStyle(node).outlineStyle;

for (const scheme of ["light", "dark"] as const) {
  test(`#1190: filo dei conflitti, axe, contrasto, nomi e tastiera (${scheme})`, async ({
    page,
    baseURL,
  }) => {
    test.setTimeout(180_000);
    const { nest, cleanup } = await buildConflictNest();
    try {
      await page.emulateMedia({
        colorScheme: scheme,
        reducedMotion: "reduce",
      });

      for (const [width, height] of [
        [1280, 800],
        [1440, 900],
      ] as const) {
        const size = { width, height };
        await openComputer(page, baseURL, nest, { ...size, lens: "io" });
        await expect(main(page).getByText("Telefonata").first()).toBeVisible();
        await expectNoViolations(page, `settimana ${width}`);
        await openComputer(page, baseURL, nest, { ...size, path: dayPath(10) });
        await expect(
          dayArea(page).locator(".blocco-orario--stessa-ora"),
        ).toHaveCount(6);
        await expectNoViolations(page, `giorno ${width}`);
        await openComputer(page, baseURL, nest, size);
        await expect(
          main(page).locator(".corsie__scheda--stessa-ora"),
        ).toHaveCount(6);
        await expectNoViolations(page, `corsie ${width}`);
      }

      for (const { token, ratio } of await edgeContrasts(page)) {
        expect(ratio, `filo su ${token}`).toBeGreaterThanOrEqual(3);
      }

      // Day: name, focus ring over the edge, selected block.
      await openComputer(page, baseURL, nest, { path: dayPath(10) });
      const block = await focusByKeyboard(page, NAME);
      await expect(block).toHaveClass(EDGE);
      expect(await block.evaluate(outlineOf)).toBe("solid");
      await page.keyboard.press("Enter");
      await expect(panel(page)).toBeVisible();
      await expectNoViolations(page, "giorno con il pannello");

      // Lanes: the same.
      await openComputer(page, baseURL, nest);
      const card = await focusByKeyboard(page, CARD_NAME);
      await expect(card).toHaveClass(CARD_EDGE);
      expect(await card.evaluate(outlineOf)).toBe("solid");
      await page.keyboard.press("Enter");
      await expect(panel(page)).toBeVisible();
      await expect(card).toHaveAttribute("aria-current", "true");
      await expectNoViolations(page, "corsie con il pannello");

      // Text at 200%: the day keeps the hours and the edge, the page does not
      // scroll sideways.
      await openComputer(page, baseURL, nest, { path: dayPath(10) });
      await page.evaluate(() => {
        document.documentElement.style.fontSize = "200%";
      });
      await expect(
        dayArea(page).locator(".blocco-orario--stessa-ora").first(),
      ).toBeVisible();
      await expect
        .poll(() =>
          page.evaluate(
            () =>
              document.documentElement.scrollWidth -
              document.documentElement.clientWidth,
          ),
        )
        .toBeLessThanOrEqual(0);
      await expectNoViolations(page, "giorno 200%");
    } finally {
      await cleanup();
    }
  });

  test(`#1200: axe su «altri N», fumetti e «Occupato» affiancato, 200% (${scheme})`, async ({
    page,
    baseURL,
  }) => {
    test.setTimeout(240_000);
    const { nest, cleanup } = await buildConflictNest();
    const balloon = page.getByRole("tooltip");
    const busy = () =>
      dayArea(page)
        .getByTestId("colonna-Laura")
        .locator(".blocco-orario--neutro")
        .filter({ hasText: "15:00–16:00" });
    const noSidewaysScroll = () =>
      expect
        .poll(() =>
          page.evaluate(
            () =>
              document.documentElement.scrollWidth -
              document.documentElement.clientWidth,
          ),
        )
        .toBeLessThanOrEqual(0);
    const enlarge = () =>
      page.evaluate(() => {
        document.documentElement.style.fontSize = "200%";
      });
    try {
      await page.emulateMedia({
        colorScheme: scheme,
        reducedMotion: "reduce",
      });
      for (const [width, height] of [
        [1280, 800],
        [1440, 900],
      ] as const) {
        const size = { width, height };
        await openComputer(page, baseURL, nest, size);
        await focusByKeyboard(page, CARD_NAME);
        await expect(balloon).toContainText("alla stessa ora di");
        await expectNoViolations(page, `corsie con il fumetto ${width}`);

        await openComputer(page, baseURL, nest, { ...size, path: dayPath(10) });
        await busy().hover();
        await expect(balloon).toContainText("Occupato");
        await expectNoViolations(page, `giorno fumetto Occupato ${width}`);
        // «Occupato» opens nothing: it takes no focus.
        await expect(busy()).not.toHaveAttribute("tabindex", /.*/);
        await page.mouse.move(0, 0);
      }

      // Week at 1280: «altri 2» keeps its name, takes the keyboard focus with
      // the ring over the edge, and is 44 px at least.
      await openComputer(page, baseURL, nest, { lens: "io" });
      const others = await focusByKeyboard(page, "altri 2, alla stessa ora");
      expect(await others.evaluate(outlineOf)).toBe("solid");
      const box = (await others.boundingBox())!;
      expect(box.width).toBeGreaterThanOrEqual(43.5);
      expect(box.height).toBeGreaterThanOrEqual(43.5);
      await expectNoViolations(page, "settimana con «altri 2» col fuoco");

      for (const [state, options] of [
        ["settimana", { lens: "io" as const }],
        ["corsie", {}],
      ] as const) {
        await openComputer(page, baseURL, nest, options);
        await enlarge();
        await noSidewaysScroll();
        await expectNoViolations(page, `${state} 200%`);
      }

      await openComputer(page, baseURL, nest, { path: dayPath(10) });
      await enlarge();
      await busy().hover();
      await expect(balloon).toContainText("Occupato");
      await expect
        .poll(async () => {
          const b = (await balloon.boundingBox())!;
          return (
            b.x >= 0 &&
            b.y >= 0 &&
            b.x + b.width <= 1280 &&
            b.y + b.height <= 800
          );
        })
        .toBe(true);
      await noSidewaysScroll();
      await expectNoViolations(page, "giorno 200% con il fumetto");
    } finally {
      await cleanup();
    }
  });
}
