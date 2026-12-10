import { expect, test } from "@playwright/test";
import { ICON_PATHS } from "../../src/components/ui/Icon/icon-paths";
import { waitForAnimationsToEnd } from "../fixtures/animations";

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
  await expect(save).toHaveClass(/foglio__azione--spenta/);
  await expect(save).not.toHaveAttribute("aria-disabled", /.*/);
  await expect(save).toBeEnabled();
  // Quieter than the ink of the body (secondary ink, still readable).
  const colors = await save.evaluate((el) => ({
    action: getComputedStyle(el).color,
    ink: getComputedStyle(document.body).color,
  }));
  expect(colors.action).not.toBe(colors.ink);
  await save.click();
  await expect(dialog).toHaveCount(0);
});

test("icona sticky-note nello sprite e nei percorsi", async ({ page }) => {
  expect(ICON_PATHS).toHaveProperty("sticky-note");
  await expect(page.locator("svg.sprite-icone #i-sticky-note")).toHaveCount(1);
  await expect(page.locator("svg.sprite-icone symbol")).toHaveCount(
    Object.keys(ICON_PATHS).length,
  );
});
