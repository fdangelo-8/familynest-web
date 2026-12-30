import { expect, test, type Locator, type Page } from "@playwright/test";
import { waitForAnimationsToEnd } from "../fixtures/animations";
import {
  GOOGLE,
  addSheet,
  button,
  linkAs,
  needsFake,
  openCalendars,
  withLinker,
} from "../fixtures/calendari-collegati";
import { LAURA, openStep, signIn, withCreator } from "../fixtures/primo-avvio";
import { setAspetto } from "../fixtures/tema";

// Keyboard focus ring of the «Collega» rows (#1311), on the real pages with
// throwaway users: it stays clear of sign and pill (CA-1), it is still drawn
// while the row is busy (CA-3) and it has the colour of the focus (CA-4).

test.use({
  locale: "it-IT",
  timezoneId: "Europe/Rome",
  reducedMotion: "reduce",
});

test.describe.configure({ timeout: 120_000 });

const THEMES = ["chiaro", "scuro"] as const;

/** Geometry and style of the ring of a focused pill, read in the page. */
function readRing(pill: Locator) {
  return pill.evaluate((el) => {
    const row = el.closest("li")!;
    const resolve = (token: string) => {
      const probe = document.createElement("i");
      probe.style.color = `var(${token})`;
      row.append(probe);
      const color = getComputedStyle(probe).color;
      probe.remove();
      return color;
    };
    const px = (value: string) => parseFloat(value) || 0;
    const rect = (node: Element) => {
      const { left, right, top, bottom } = node.getBoundingClientRect();
      return { left, right, top, bottom };
    };
    const busy = el.getAttribute("aria-busy") === "true";
    const before = getComputedStyle(el, "::before");
    const style = busy ? getComputedStyle(el) : before;
    // The box the ring is drawn around: the pill itself while busy, otherwise
    // the ::before, placed on the row (`position: relative`, no border).
    const own = rect(el);
    const line = rect(row);
    const box = busy
      ? own
      : {
          left: line.left + px(before.left),
          right: line.right - px(before.right),
          top: line.top + px(before.top),
          bottom: line.bottom - px(before.bottom),
        };
    const grow = (by: number) => ({
      left: box.left - by,
      right: box.right + by,
      top: box.top - by,
      bottom: box.bottom + by,
    });
    const offset = px(style.outlineOffset);
    const outer = grow(offset + px(style.outlineWidth));
    // Boxes that would cut the ring: every ancestor that does not show its
    // overflow (the body of the sheet scrolls).
    const cut: string[] = [];
    for (let node = row.parentElement; node; node = node.parentElement) {
      if (node === document.body || node === document.documentElement) break;
      const { overflowX, overflowY } = getComputedStyle(node);
      if (overflowX === "visible" && overflowY === "visible") continue;
      const around = rect(node);
      if (outer.left < around.left - 0.5 || outer.right > around.right + 0.5) {
        cut.push(node.className);
      }
    }
    return {
      focusVisible: el.matches(":focus-visible"),
      busy,
      beforeDisplay: before.display,
      beforeSides: [before.left, before.right, before.top, before.bottom],
      outlineStyle: style.outlineStyle,
      outlineWidth: style.outlineWidth,
      outlineOffset: style.outlineOffset,
      outlineColor: style.outlineColor,
      focusColor: resolve("--color-fuoco"),
      inner: grow(offset),
      outer,
      icon: rect(row.querySelector(":scope > svg")!),
      pill: own,
      cut,
      viewport: document.documentElement.clientWidth,
      scrollWidth: document.documentElement.scrollWidth,
    };
  });
}

/** CA-1 and CA-4 on a focused pill, in the current theme. */
async function expectClearRing(pill: Locator, where: string) {
  await expect(pill, where).toBeFocused();
  const ring = await readRing(pill);
  expect(ring.busy, where).toBe(false);
  expect(ring.focusVisible, where).toBe(true);
  expect(ring.beforeSides, where).toEqual(["-4px", "-4px", "0px", "0px"]);
  expect(
    [ring.outlineStyle, ring.outlineWidth, ring.outlineOffset],
    where,
  ).toEqual(["solid", "2px", "-2px"]);
  expect(ring.outlineColor, where).toBe(ring.focusColor);
  // 2 px between the inside of the ring and sign and pill.
  expect(ring.icon.left - ring.inner.left, `${where}: segno`).toBeCloseTo(2, 0);
  expect(ring.inner.right - ring.pill.right, `${where}: pillola`).toBeCloseTo(
    2,
    0,
  );
  for (const [name, node] of [
    ["segno", ring.icon],
    ["pillola", ring.pill],
  ] as const) {
    expect(node.top, `${where}: ${name} sopra`).toBeGreaterThan(ring.inner.top);
    expect(node.bottom, `${where}: ${name} sotto`).toBeLessThan(
      ring.inner.bottom,
    );
  }
  expect(ring.cut, `${where}: anello tagliato`).toEqual([]);
  expect(ring.outer.left, where).toBeGreaterThanOrEqual(0);
  expect(ring.outer.right, where).toBeLessThanOrEqual(ring.viewport);
  expect(ring.scrollWidth, where).toBeLessThanOrEqual(ring.viewport);
}

/**
 * Reaches every pill with the keyboard, forwards and backwards, and checks its
 * ring in both themes.
 */
async function expectRings(page: Page, scope: Locator) {
  const pills = scope.locator(".pillola-collega");
  await expect(pills).toHaveCount(3);
  // Away and back, so that the first pill has a keyboard focus.
  await pills.first().focus();
  await page.keyboard.press("Shift+Tab");
  await page.keyboard.press("Tab");
  const order = [
    { index: 0, key: null },
    { index: 1, key: "Tab" },
    { index: 2, key: "Tab" },
    { index: 1, key: "Shift+Tab" },
    { index: 0, key: "Shift+Tab" },
  ];
  for (const { index, key } of order) {
    if (key) await page.keyboard.press(key);
    for (const theme of THEMES) {
      await setAspetto(page, theme);
      await expectClearRing(pills.nth(index), `riga ${index + 1}, ${theme}`);
    }
    await setAspetto(page, null);
  }
}

test("CA-1, CA-4: nel foglio del «+» l'anello non tocca segno né pillola", async ({
  page,
  baseURL,
}) => {
  needsFake();
  await withLinker(baseURL, async (u) => {
    await linkAs(u, page, GOOGLE);
    await openCalendars(page);
    await button(page, "Collega un altro calendario").click();
    const sheet = addSheet(page);
    await expect(sheet.locator(".riga-collega")).toHaveCount(3);
    await waitForAnimationsToEnd(page);
    await expectRings(page, sheet);
  });
});

test("CA-1, CA-4: nello stato vuoto l'anello non tocca segno né pillola", async ({
  page,
  baseURL,
}) => {
  needsFake();
  await withLinker(baseURL, async (u) => {
    await u.signIn(page);
    await openCalendars(page);
    await expect(page.locator(".riga-collega")).toHaveCount(3);
    await waitForAnimationsToEnd(page);
    await expectRings(page, page.locator(".elenco-collega:visible"));
  });
});

// The sheet of the «+» is never busy (a tap closes it). The step of the first
// start is: the pill stays busy until the page of the provider arrives, so the
// request of that page is held.
test("CA-3: mentre collega, la pillola con il fuoco mostra l'anello", async ({
  page,
  baseURL,
}) => {
  needsFake();
  await withCreator("couple", [LAURA], async (creator) => {
    await signIn(page, creator.user, baseURL);
    await openStep(
      page,
      "/onboarding/calendario",
      "Porta qui il tuo calendario",
    );
    await waitForAnimationsToEnd(page);
    let release = () => {};
    const gate = new Promise<void>((resolve) => (release = resolve));
    await page.route("**/calendari-collegati/collega/google", async (route) => {
      await gate;
      await route.abort("aborted").catch(() => undefined);
    });
    try {
      const pill = page.getByRole("button", {
        name: "Collega Google Calendar",
        exact: true,
      });
      await expectRings(
        page,
        page.getByRole("list", { name: "Calendari da collegare" }),
      );
      await expect(pill).toBeFocused();
      await expect(async () => {
        if ((await pill.getAttribute("aria-busy")) !== "true") {
          await page.keyboard.press("Enter");
        }
        await expect(pill).toHaveAttribute("aria-busy", "true", {
          timeout: 2000,
        });
      }).toPass({ timeout: 15_000 });
      await expect(pill).toBeFocused();
      for (const theme of THEMES) {
        await setAspetto(page, theme);
        const ring = await readRing(pill);
        expect(ring.focusVisible, theme).toBe(true);
        expect(ring.beforeDisplay, theme).toBe("none");
        expect(
          [ring.outlineStyle, ring.outlineWidth, ring.outlineOffset],
          theme,
        ).toEqual(["solid", "2px", "2px"]);
        expect(ring.outlineColor, theme).toBe(ring.focusColor);
        expect(ring.cut, theme).toEqual([]);
        expect(ring.outer.right, theme).toBeLessThanOrEqual(ring.viewport);
      }
    } finally {
      release();
    }
  });
});
