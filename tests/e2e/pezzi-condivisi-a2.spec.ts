import { expect, test, type Locator, type Page } from "@playwright/test";
import { ICON_PATHS } from "../../src/components/ui/Icon/icon-paths";
import { waitForAnimationsToEnd } from "../fixtures/animations";
import { waitHydrated } from "../fixtures/esplora";

// Shared pieces for A2 · Aggiungi (#741): the optional props of Toast, Sheet,
// Chip and PersonPicker, and the «sticky-note» icon. All additive: what the
// other pages show does not change.

test.use({ locale: "it-IT", timezoneId: "Europe/Rome" });

test.beforeEach(async ({ page }) => {
  await page.goto("/design-system");
  await expect(page.locator("#scelte-persone")).toBeVisible();
});

test("Chip radio: role radio e aria-checked dentro un radiogroup, senza aria-pressed", async ({
  page,
}) => {
  const group = page.getByRole("radiogroup", { name: "Si ripete" });
  await expect(group).toBeVisible();
  const radios = group.getByRole("radio");
  await expect(radios).toHaveCount(3);
  await expect(radios.first()).toHaveAttribute("aria-checked", "true");
  await expect(radios.first()).not.toHaveAttribute("aria-pressed", /.*/);
  await radios.nth(1).click();
  await expect(radios.nth(1)).toHaveAttribute("aria-checked", "true");
  await expect(radios.first()).toHaveAttribute("aria-checked", "false");

  // The chosen radio looks like a pressed chip, the others like unpressed ones.
  const fill = (index: number) =>
    radios.nth(index).evaluate((el) => getComputedStyle(el).backgroundColor);
  // The pointer is away: the hover fill would be another colour.
  await page.mouse.move(0, 0);
  const pressedChip = page
    .getByTestId("ds-pastiglie")
    .getByRole("button", { pressed: true })
    .first();
  const pressedFill = await pressedChip.evaluate(
    (el) => getComputedStyle(el).backgroundColor,
  );
  await expect.poll(() => fill(1)).toBe(pressedFill);
  expect(await fill(0)).not.toBe(pressedFill);
});

test("Chip senza radio: resta un pulsante con aria-pressed", async ({
  page,
}) => {
  const chip = page
    .getByTestId("ds-pastiglie")
    .getByRole("button", { name: "Altro" });
  await expect(chip).toHaveAttribute("aria-pressed", "false");
  await expect(chip).not.toHaveAttribute("role", /.*/);
  await expect(chip).not.toHaveAttribute("aria-checked", /.*/);
});

test("PersonPicker piccolo: pallini da 28 px con area di tocco da 44, descrizione sul gruppo", async ({
  page,
}) => {
  const small = page.getByTestId("ds-per-chi-piccola");
  await expect(small).toHaveAttribute(
    "aria-describedby",
    "ds-per-chi-piccola-nota",
  );
  const dots = small.getByRole("button");
  const first = (await dots.first().boundingBox())!;
  expect(Math.round(first.width)).toBe(28);
  expect(Math.round(first.height)).toBe(28);
  // The touch area (::before) covers 44 px around the circle.
  const area = await dots.first().evaluate((el) => {
    const cs = getComputedStyle(el, "::before");
    return { width: parseFloat(cs.width), height: parseFloat(cs.height) };
  });
  expect(area).toEqual({ width: 44, height: 44 });
  // Neighbours: touch areas do not overlap.
  const second = (await dots.nth(1).boundingBox())!;
  expect(second.x - first.x).toBeGreaterThanOrEqual(44 - 0.5);

  // The normal size is untouched.
  const normal = (await page
    .getByTestId("ds-per-chi")
    .getByRole("button")
    .first()
    .boundingBox())!;
  expect(Math.round(normal.width)).toBe(36);
  await expect(page.getByTestId("ds-per-chi")).not.toHaveAttribute(
    "aria-describedby",
    /.*/,
  );
});

test("Toast duration: 6 secondi invece di 5, il predefinito resta 5", async ({
  page,
}) => {
  await page.clock.install({ time: new Date("2026-10-20T10:00:00Z") });
  await page.goto("/design-system");
  await page.clock.pauseAt(new Date("2026-10-20T10:01:00Z"));
  const toast = page.locator(".toast");

  await page.getByTestId("toast-mostra-lungo").click();
  await expect(toast).toContainText("Aggiunto.");
  await page.mouse.move(0, 0);
  await page.clock.runFor(5100);
  await expect(toast).toBeVisible();
  await page.clock.runFor(900);
  await expect(toast).toHaveCount(0);

  await page.getByTestId("toast-mostra-altro").click();
  await expect(toast).toBeVisible();
  await page.clock.runFor(4900);
  await expect(toast).toBeVisible();
  await page.clock.runFor(200);
  await expect(toast).toHaveCount(0);
});

test("SheetAction muted: «Salva» spento ma toccabile, senza disabled né aria-disabled", async ({
  page,
}) => {
  await page.setViewportSize({ width: 390, height: 844 });
  const wrapper = page.getByTestId("ds-foglio-azione-spenta");
  await wrapper.getByRole("button", { name: "Apri azione spenta" }).click();
  const dialog = page.getByRole("dialog", { name: "Nuovo impegno" });
  await expect(dialog).toBeVisible();
  await waitForAnimationsToEnd(page);
  const save = dialog.getByRole("button", { name: "Salva", exact: true });
  await expect(save).toHaveClass(/btn-link--secondario/);
  await expect(save).not.toHaveAttribute("aria-disabled", /.*/);
  await expect(save).toBeEnabled();
  // The colour is exactly the secondary ink (5,86:1), not the body ink.
  const colors = await save.evaluate((el) => {
    const probe = document.createElement("span");
    probe.style.color = "var(--color-inchiostro-2)";
    document.body.append(probe);
    const secondary = getComputedStyle(probe).color;
    probe.remove();
    return {
      action: getComputedStyle(el).color,
      secondary,
      ink: getComputedStyle(document.body).color,
    };
  });
  expect(colors.action).toBe(colors.secondary);
  expect(colors.action).not.toBe(colors.ink);
  await save.click();
  await expect(dialog).toHaveCount(0);
});

const box = async (locator: Locator) => (await locator.boundingBox())!;
const overlap = (a: Box, b: Box) =>
  Math.min(a.x + a.width, b.x + b.width) - Math.max(a.x, b.x) > 1 &&
  Math.min(a.y + a.height, b.y + b.height) - Math.max(a.y, b.y) > 1;
type Box = { x: number; y: number; width: number; height: number };

// The browser font size (32 px = 200%), as a person sets it: it also moves the
// `rem` of the container queries, which an inline `font-size` on the root does
// not. The session is never detached (detaching resets the size). It applies
// to the next navigation, so the page is opened again.
async function setTextScale(page: Page, percent: number) {
  const cdp = await page.context().newCDPSession(page);
  await cdp.send("Page.setFontSizes", {
    fontSizes: { standard: (16 * percent) / 100 },
  });
  await page.goto("/design-system");
  await waitHydrated(page.getByTestId("ds-per-chi-piccola"));
}

for (const width of [360, 390]) {
  test(`testata del foglio al 200% a ${width} px: titolo e «Salva» non si sovrappongono`, async ({
    page,
  }) => {
    await page.setViewportSize({ width, height: 800 });
    await setTextScale(page, 200);
    await page
      .getByTestId("ds-foglio-azione")
      .getByRole("button", { name: "Apri Nuovo impegno" })
      .click();
    const dialog = page.getByRole("dialog", { name: "Nuovo impegno" });
    await expect(dialog).toBeVisible();
    await waitForAnimationsToEnd(page);
    const title = await box(dialog.locator(".foglio__titolo"));
    const save = await box(dialog.locator(".foglio__azione"));
    const close = await box(dialog.locator(".foglio__chiudi"));
    expect(overlap(title, save)).toBe(false);
    expect(overlap(title, close)).toBe(false);
    // The sheet itself does not scroll sideways (the gallery page does, with
    // its wide examples).
    expect(await dialog.evaluate((el) => el.scrollWidth - el.clientWidth)).toBe(
      0,
    );
  });

  test(`riga a due livelli al 200% a ${width} px: il valore sta sotto il titolo`, async ({
    page,
  }) => {
    await page.setViewportSize({ width, height: 800 });
    await setTextScale(page, 200);
    const row = page.getByTestId("ds-riga-valore").locator(".riga-lista");
    await row.scrollIntoViewIfNeeded();
    const title = await box(row.locator(".riga-lista__titolo"));
    const value = await box(row.locator(".riga-lista__valore"));
    const arrow = await box(row.locator(".riga-lista__freccia"));
    expect(overlap(title, value)).toBe(false);
    expect(value.y).toBeGreaterThanOrEqual(title.y + title.height - 1);
    // Under the text, not under the icon.
    expect(value.x).toBeGreaterThanOrEqual(title.x - 1);
    // The arrow stays at the top right, level with the title.
    const rowBox = await box(row);
    expect(arrow.x + arrow.width).toBeGreaterThan(rowBox.x + rowBox.width - 40);
    expect(arrow.y).toBeLessThan(value.y);
    expect(overlap(arrow, value)).toBe(false);
  });
}

test("riga a due livelli al 100%: titolo e valore restano sulla stessa riga", async ({
  page,
}) => {
  await page.setViewportSize({ width: 390, height: 800 });
  const row = page.getByTestId("ds-riga-valore").locator(".riga-lista");
  const title = await box(row.locator(".riga-lista__titolo"));
  const value = await box(row.locator(".riga-lista__valore"));
  expect(value.y).toBeLessThan(title.y + title.height);
  expect(value.x).toBeGreaterThan(title.x + title.width);
});

test("finestra del foglio a 1280 px: dopo lo scorrimento si vedono ancora testata e «Salva»", async ({
  page,
}) => {
  await page.setViewportSize({ width: 1280, height: 800 });
  await page
    .getByTestId("ds-foglio-finestra")
    .getByRole("button", { name: "Apri finestra lunga" })
    .click();
  const dialog = page.getByRole("dialog", { name: "Nuovo impegno" });
  await expect(dialog).toBeVisible();
  await waitForAnimationsToEnd(page);
  await expect(dialog).toHaveClass(/modale--impegno/);
  const save = dialog.getByRole("button", { name: "Salva", exact: true });
  const before = await box(save);
  await dialog.evaluate((el) => {
    el.scrollTop = el.scrollHeight;
  });
  expect(await dialog.evaluate((el) => el.scrollTop)).toBeGreaterThan(100);
  const dialogBox = await box(dialog);
  const after = await box(save);
  expect(after.y).toBeGreaterThanOrEqual(dialogBox.y - 1);
  expect(after.y + after.height).toBeLessThanOrEqual(
    dialogBox.y + dialogBox.height,
  );
  // Fixed: it did not move while the body scrolled.
  expect(Math.abs(after.y - dialogBox.y)).toBeLessThan(
    Math.abs(before.y - dialogBox.y) + 1,
  );
  const head = await box(dialog.locator(".foglio__testa"));
  expect(head.y).toBeGreaterThanOrEqual(dialogBox.y - 1);
  expect(head.y).toBeLessThan(dialogBox.y + 2);
  await expect(dialog.getByRole("button", { name: "Chiudi" })).toBeInViewport();
});

for (const [name, viewport] of [
  ["390 px", { width: 390, height: 844 }],
  ["1280 px", { width: 1280, height: 800 }],
] as const) {
  test(`testata senza azione al 100% a ${name}: titolo lungo centrato, con 44 px liberi per lato`, async ({
    page,
  }) => {
    await page.setViewportSize(viewport);
    await page
      .getByTestId("ds-foglio-titolo-lungo")
      .getByRole("button", { name: "Apri titolo lungo" })
      .click();
    const dialog = page.getByRole("dialog");
    await expect(dialog).toBeVisible();
    await waitForAnimationsToEnd(page);
    const head = dialog.locator(".foglio__testa");
    const headBox = await box(head);
    const title = await box(dialog.locator(".foglio__titolo"));
    const padding = await head.evaluate((el) => {
      const cs = getComputedStyle(el);
      return {
        left: parseFloat(cs.paddingLeft),
        right: parseFloat(cs.paddingRight),
      };
    });
    const inner = headBox.width - padding.left - padding.right;
    // Never wider than the line minus a touch area on each side; when the
    // title wraps (a phone) it takes exactly that.
    expect(title.width).toBeLessThanOrEqual(inner - 88 + 1);
    if (viewport.width < 1024) {
      expect(Math.abs(title.width - (inner - 88))).toBeLessThan(1);
    }
    // Centred in the head.
    const left = title.x - (headBox.x + padding.left);
    const right =
      headBox.x + headBox.width - padding.right - (title.x + title.width);
    expect(Math.abs(left - right)).toBeLessThan(1);
    expect(left).toBeGreaterThanOrEqual(43);
  });
}

test("icona sticky-note nello sprite e nei percorsi", async ({ page }) => {
  expect(ICON_PATHS).toHaveProperty("sticky-note");
  await expect(page.locator("svg.sprite-icone #i-sticky-note")).toHaveCount(1);
  await expect(page.locator("svg.sprite-icone symbol")).toHaveCount(
    Object.keys(ICON_PATHS).length,
  );
});
