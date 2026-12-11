import { expect, test, type Locator, type Page } from "@playwright/test";
import { ICON_PATHS } from "../../src/components/ui/Icon/icon-paths";
import { waitHydrated } from "../fixtures/esplora";

// Shared pieces for A2 · Aggiungi, touch-ups after the visual test (#755):
// the placeholder field, the triangle in the field errors, the 44 px weekday
// circles, the sub-sheet layout, the thread between `riga-dato` and
// `riga-dedotta`, the overlap sheet spacing, the sharp choice card and the
// «users-group» icon. Everything is additive: the pages that do not use the new
// classes show what they showed before.

test.use({ locale: "it-IT", timezoneId: "Europe/Rome" });

const px = (value: string) => Number.parseFloat(value);

const css = (locator: Locator, property: string) =>
  locator.evaluate(
    (el, name) => getComputedStyle(el).getPropertyValue(name),
    property,
  );

/** The colour a token resolves to, as the browser writes it. */
const resolve = (locator: Locator, token: string, property = "color") =>
  locator.evaluate(
    (el, [value, prop]) => {
      const probe = document.createElement("span");
      probe.style.setProperty(prop!, value!);
      el.appendChild(probe);
      const out = getComputedStyle(probe).getPropertyValue(prop!);
      probe.remove();
      return out;
    },
    [token, property],
  );

const box = async (locator: Locator) => {
  const found = await locator.boundingBox();
  if (!found) throw new Error("elemento senza riquadro");
  return found;
};

const labelOf = (input: Locator) => input.locator("~ .campo__etichetta");

async function openGallery(page: Page) {
  await page.goto("/design-system?ritocchi-a2=1");
  await expect(page.locator("#ritocchi-a2")).toBeVisible();
  await waitHydrated(page.getByTestId("ds-scelte-nitide"));
}

test.beforeEach(async ({ page }) => {
  await openGallery(page);
});

test.describe("campo con segnaposto", () => {
  test("vuoto e a fuoco l'etichetta resta da 16 px al centro; con un valore sale", async ({
    page,
  }) => {
    const input = page.getByTestId("ds-segnaposto");
    const label = labelOf(input);
    await input.scrollIntoViewIfNeeded();
    expect(px(await css(label, "font-size"))).toBe(16);
    await input.focus();
    await expect(input).toBeFocused();
    expect(px(await css(label, "font-size"))).toBe(16);
    const field = await box(input);
    const text = await box(label);
    // Centred in the 56 px field, not stuck at the top edge.
    expect(
      Math.abs(text.y + text.height / 2 - (field.y + field.height / 2)),
    ).toBeLessThanOrEqual(2);
    await input.fill("Minibasket");
    await expect.poll(async () => px(await css(label, "font-size"))).toBe(12);
    await input.fill("");
    await expect.poll(async () => px(await css(label, "font-size"))).toBe(16);
  });

  test("senza il modificatore l'etichetta sale al fuoco, come prima", async ({
    page,
  }) => {
    const input = page.getByTestId("ds-segnaposto-normale");
    const label = labelOf(input);
    await input.scrollIntoViewIfNeeded();
    expect(px(await css(label, "font-size"))).toBe(16);
    await input.focus();
    await expect.poll(async () => px(await css(label, "font-size"))).toBe(12);
  });

  test("in errore il segnaposto è rosso da 16 px, con il triangolo", async ({
    page,
  }) => {
    const input = page.getByTestId("ds-segnaposto-errore");
    const label = labelOf(input);
    expect(px(await css(label, "font-size"))).toBe(16);
    await input.focus();
    expect(px(await css(label, "font-size"))).toBe(16);
    expect(await css(label, "color")).toBe(
      await resolve(label, "var(--color-allerta)"),
    );
    const error = page.getByText("Scrivi un titolo per continuare.");
    await expect(error.locator("use")).toHaveAttribute(
      "href",
      "#i-triangle-alert",
    );
  });

  test("con un valore l'etichetta è piccola", async ({ page }) => {
    const label = labelOf(page.getByTestId("ds-segnaposto-pieno"));
    expect(px(await css(label, "font-size"))).toBe(12);
  });
});

test("gli errori dei controlli hanno il triangolo, non il cerchio", async ({
  page,
}) => {
  const choice = page.getByTestId("ds-scelte-schede-errore");
  const error = choice.locator("xpath=following-sibling::p");
  await expect(error.locator("use")).toHaveAttribute(
    "href",
    "#i-triangle-alert",
  );
});

test("scelta dei giorni: tondi da 44 px", async ({ page }) => {
  const chips = page
    .getByTestId("ds-sottofoglio")
    .locator(".scelta-giorni .chip");
  await expect(chips).toHaveCount(7);
  for (let index = 0; index < 7; index += 1) {
    const found = await box(chips.nth(index));
    expect(found.width).toBeGreaterThanOrEqual(43.9);
    expect(found.height).toBeGreaterThanOrEqual(43.9);
    expect(found.width).toBeLessThan(45);
  }
});

test.describe("disposizione dei sottofogli", () => {
  test("gruppi a 24 px, etichetta a 8 px dal controllo", async ({ page }) => {
    const sub = page.getByTestId("ds-sottofoglio");
    const first = await box(sub.locator(".campo").first());
    const second = await box(sub.locator(".sottofoglio__gruppo"));
    expect(second.y - (first.y + first.height)).toBeCloseTo(24, 0);
    const label = await box(sub.locator(".sottofoglio__etichetta"));
    const control = await box(sub.getByRole("radio").first());
    expect(control.y - (label.y + label.height)).toBeCloseTo(8, 0);
    // «In quali giorni» has the same 8 px above the weekday circles.
    const dayLabel = await box(sub.locator(".campo__etichetta").first());
    const circles = await box(sub.locator(".scelta-giorni"));
    expect(circles.y - (dayLabel.y + dayLabel.height)).toBeCloseTo(8, 0);
    expect(
      px(await css(sub.locator(".sottofoglio__etichetta"), "font-size")),
    ).toBe(12);
  });

  test("file «Lo porta» e «Lo riprende» a 32 px; sotto-testo da 14 px, titolo da 16", async ({
    page,
  }) => {
    const sub = page.getByTestId("ds-sottofoglio-ampio");
    const groups = sub.locator(".sottofoglio__gruppo");
    const one = await box(groups.nth(0));
    const two = await box(groups.nth(1));
    expect(two.y - (one.y + one.height)).toBeCloseTo(32, 0);
    expect(
      px(await css(sub.locator(".riga-lista__info").first(), "font-size")),
    ).toBe(14);
    expect(
      px(await css(sub.locator(".riga-lista__titolo").first(), "font-size")),
    ).toBe(16);
  });
});

test("riga-dato e riga-dedotta hanno il filo in mezzo", async ({ page }) => {
  const list = page.getByTestId("ds-dato-dedotta");
  const deduced = list.locator(".riga-dedotta");
  expect(px(await css(deduced, "border-top-width"))).toBe(1);
  expect(await css(deduced, "border-top-color")).toBe(
    await resolve(deduced, "var(--color-filo)", "border-top-color"),
  );
  // Two deduced rows still have it, one given row alone has none.
  expect(px(await css(list.locator(".riga-dato"), "border-top-width"))).toBe(0);
});

test("foglio dei sovrapposti: 16 px sopra la frase, 12 px sopra i pulsanti", async ({
  page,
}) => {
  const sheet = page.getByTestId("ds-sovrapposti-foglio");
  const card = await box(sheet.locator(".scheda-sovrapposta"));
  const phrase = await box(sheet.locator(".sovrapposti-frase"));
  const actions = await box(sheet.locator(".sovrapposti-azioni"));
  expect(phrase.y - (card.y + card.height)).toBeCloseTo(16, 0);
  expect(actions.y - (phrase.y + phrase.height)).toBeCloseTo(12, 0);
});

test.describe("scheda scelta nitida", () => {
  test("scelta: bordo 2 px d'inchiostro e fondo carta-2; le altre restano a 1 px", async ({
    page,
  }) => {
    await page.mouse.move(0, 0);
    const radios = page.getByTestId("ds-scelte-nitide").getByRole("radio");
    const chosen = radios.nth(0);
    const other = radios.nth(1);
    expect(px(await css(chosen, "border-top-width"))).toBe(2);
    expect(await css(chosen, "border-top-color")).toBe(
      await resolve(chosen, "var(--color-inchiostro)"),
    );
    expect(await css(chosen, "background-color")).toBe(
      await resolve(chosen, "var(--color-carta-2)", "background-color"),
    );
    expect(px(await css(other, "border-top-width"))).toBe(1);
    // The card does not move when the choice changes (padding makes up).
    const before = await box(radios.nth(1));
    await radios.nth(1).click();
    await page.mouse.move(0, 0);
    await expect(radios.nth(1)).toHaveAttribute("aria-checked", "true");
    const after = await box(radios.nth(1));
    expect(after.height).toBeCloseTo(before.height, 0);
    expect(px(await css(radios.nth(1), "border-top-width"))).toBe(2);
    expect(px(await css(radios.nth(0), "border-top-width"))).toBe(1);
  });

  test("la scheda di scelta senza il modificatore non cambia", async ({
    page,
  }) => {
    await page.mouse.move(0, 0);
    const chosen = page
      .getByTestId("ds-scelte-schede")
      .getByRole("radio")
      .nth(1);
    expect(await css(chosen, "background-color")).toBe(
      await resolve(chosen, "var(--color-scelta-tenue)", "background-color"),
    );
  });
});

test("icona users-group: nei percorsi, nello sprite, e disegnata", async ({
  page,
}) => {
  expect(ICON_PATHS).toHaveProperty("users-group");
  await expect(page.locator("svg.sprite-icone #i-users-group")).toHaveCount(1);
  const icon = page.getByTestId("ds-icona-gruppo").locator("svg");
  await expect(icon).toHaveCount(3);
  await expect(icon.first().locator("use")).toHaveAttribute(
    "href",
    "#i-users-group",
  );
  // Three heads and three shoulder arcs.
  await expect(
    page.locator("svg.sprite-icone #i-users-group circle"),
  ).toHaveCount(3);
  await expect(
    page.locator("svg.sprite-icone #i-users-group path"),
  ).toHaveCount(3);
  // The choice card shows it.
  await expect(
    page
      .getByTestId("ds-scelte-nitide")
      .getByRole("radio", { name: /Solo alcune persone/ })
      .locator("use"),
  ).toHaveAttribute("href", "#i-users-group");
});
