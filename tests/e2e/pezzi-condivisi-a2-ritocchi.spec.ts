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
  await waitHydrated(page.getByTestId("ds-scelte-visibilita"));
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

test("gli errori sotto i controlli hanno il triangolo, non il cerchio", async ({
  page,
}) => {
  // Every control of the gallery with an error: Field, FieldShell,
  // PasswordField, ChoiceGroup, WeekdayPicker, PersonPicker, PhotoField,
  // TurnPeople.
  await page.goto("/design-system?pezzi-pagine=1&campo-password=1");
  await waitHydrated(page.getByTestId("ds-scelte-schede-errore"));
  const errors = page.locator("p.campo__errore");
  await expect(errors.first()).toBeAttached();
  const count = await errors.count();
  expect(count).toBeGreaterThanOrEqual(8);
  for (let index = 0; index < count; index += 1) {
    await expect(errors.nth(index).locator("use")).toHaveAttribute(
      "href",
      "#i-triangle-alert",
    );
  }
  for (const text of [
    "Scegli almeno un giorno.",
    "Scegli chi fa il turno.",
    "Scegli una risposta.",
    "La password è troppo corta: servono almeno 8 caratteri.",
  ]) {
    await expect(
      page.locator("p.campo__errore", { hasText: text }).first(),
    ).toBeAttached();
  }
});

test("l'etichetta di un campo in errore è rossa, anche con un valore", async ({
  page,
}) => {
  const input = page.getByTestId("ds-segnaposto-errore");
  const label = labelOf(input);
  expect(await css(label, "color")).toBe(
    await resolve(label, "var(--color-allerta)"),
  );
  await input.fill("Minibasket");
  await expect.poll(async () => px(await css(label, "font-size"))).toBe(12);
  expect(await css(label, "color")).toBe(
    await resolve(label, "var(--color-allerta)"),
  );
});

test("campo con segnaposto: vuoto, il valore è allineato all'etichetta", async ({
  page,
}) => {
  const input = page.getByTestId("ds-segnaposto");
  await input.scrollIntoViewIfNeeded();
  const empty = px(await css(input, "padding-top"));
  const expected = (56 - 22) / 2;
  expect(empty).toBeCloseTo(expected, 0);
  await input.fill("Minibasket");
  await expect
    .poll(async () => px(await css(input, "padding-top")))
    .toBeCloseTo(24, 0);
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

test("pastiglie dei sottofogli: 13 px ai lati (12 più il filo)", async ({
  page,
}) => {
  const chip = page
    .getByTestId("ds-sottofoglio")
    .getByRole("radio", { name: "Mai" });
  expect(px(await css(chip, "padding-left"))).toBe(13);
  expect(px(await css(chip, "padding-right"))).toBe(13);
});

test.describe("disposizione dei sottofogli", () => {
  test("gruppi a 24 px, etichetta a 8 px dal controllo", async ({ page }) => {
    const sub = page.getByTestId("ds-sottofoglio");
    const groups = sub.locator(".sottofoglio__gruppo");
    await expect(groups).toHaveCount(3);
    for (const index of [0, 1]) {
      const above = await box(groups.nth(index));
      const below = await box(groups.nth(index + 1));
      expect(below.y - (above.y + above.height)).toBeCloseTo(24, 0);
    }
    // The first group («Mai» … «Ogni anno») has no label.
    await expect(groups.nth(0).locator(".sottofoglio__etichetta")).toHaveCount(
      0,
    );
    // «Fino a» and «In quali giorni»: label 14/20, 600, secondary ink, 8 px.
    const labels = [
      sub.locator(".sottofoglio__etichetta"),
      sub.locator(".sottofoglio__gruppo > .campo__etichetta"),
    ];
    for (const label of labels) {
      await expect(label).toHaveCount(1);
      expect(px(await css(label, "font-size"))).toBe(14);
      expect(px(await css(label, "line-height"))).toBe(20);
      expect(await css(label, "font-weight")).toBe("600");
      expect(await css(label, "color")).toBe(
        await resolve(label, "var(--color-inchiostro-2)"),
      );
    }
    const fino = await box(labels[0]!);
    const finoControl = await box(sub.getByRole("radio", { name: "Sempre" }));
    expect(finoControl.y - (fino.y + fino.height)).toBeCloseTo(8, 0);
    const dayLabel = await box(labels[1]!);
    const circles = await box(sub.locator(".scelta-giorni"));
    expect(circles.y - (dayLabel.y + dayLabel.height)).toBeCloseTo(8, 0);
  });

  test("«Chi porta e chi riprende»: gruppi a 24 px, riga a 4 px, sotto-testo e nota da 14 px", async ({
    page,
  }) => {
    const sub = page.getByTestId("ds-sottofoglio-persone");
    const groups = sub.locator(".sottofoglio__gruppo");
    await expect(groups).toHaveCount(2);
    const one = await box(groups.nth(0));
    const two = await box(groups.nth(1));
    expect(two.y - (one.y + one.height)).toBeCloseTo(24, 0);
    const list = await box(sub.locator("ul.lista"));
    expect(list.y - (two.y + two.height)).toBeCloseTo(4, 0);
    const note = sub.locator(".sottofoglio__nota");
    const noteBox = await box(note);
    expect(noteBox.y - (list.y + list.height)).toBeCloseTo(4, 0);
    expect(px(await css(note, "font-size"))).toBe(14);
    expect(px(await css(note, "line-height"))).toBe(20);
    expect(await css(note, "color")).toBe(
      await resolve(note, "var(--color-inchiostro-2)"),
    );
    expect(
      px(await css(sub.locator(".riga-lista__info").first(), "font-size")),
    ).toBe(14);
    expect(
      px(await css(sub.locator(".riga-lista__titolo").first(), "font-size")),
    ).toBe(16);
    await expect(
      groups.nth(0).getByRole("radio", { name: "Marco", exact: true }),
    ).toHaveAttribute("aria-checked", "true");
    await expect(
      groups.nth(1).getByRole("radio", { name: "Laura", exact: true }),
    ).toHaveAttribute("aria-checked", "true");
  });
});

test("il filo c'è solo tra due righe dedotte, non tra riga-dato e riga-dedotta", async ({
  page,
}) => {
  const list = page.getByTestId("ds-dato-dedotta");
  const deduced = list.locator(".riga-dedotta");
  // First deduced row follows the given row: no line (#841).
  expect(px(await css(deduced.nth(0), "border-top-width"))).toBe(0);
  // The second follows a deduced row: the line is there.
  expect(px(await css(deduced.nth(1), "border-top-width"))).toBe(1);
  expect(await css(deduced.nth(1), "border-top-color")).toBe(
    await resolve(deduced.nth(1), "var(--color-filo)", "border-top-color"),
  );
  expect(px(await css(list.locator(".riga-dato"), "border-top-width"))).toBe(0);
});

test("foglio dei sovrapposti: frase 14/20, 8 px dalla scheda, 12 px dai pulsanti", async ({
  page,
}) => {
  const sheet = page.getByTestId("ds-sovrapposti-foglio");
  const card = await box(sheet.locator(".scheda-sovrapposta"));
  // A real event row inside (board mn1-21): about 65 px, never squashed.
  expect(card.height).toBeGreaterThanOrEqual(60);
  const phraseLocator = sheet.locator(".sovrapposti-frase");
  const phrase = await box(phraseLocator);
  const actions = await box(sheet.locator(".sovrapposti-azioni"));
  expect(phrase.y - (card.y + card.height)).toBeCloseTo(8, 0);
  expect(actions.y - (phrase.y + phrase.height)).toBeCloseTo(12, 0);
  expect(px(await css(phraseLocator, "font-size"))).toBe(14);
  expect(px(await css(phraseLocator, "line-height"))).toBe(20);
  expect(await css(phraseLocator, "color")).toBe(
    await resolve(phraseLocator, "var(--color-inchiostro-2)"),
  );
});

test.describe("scheda scelta", () => {
  test("scelta: bordo 2 px d'inchiostro e fondo carta-2; le altre restano a 1 px", async ({
    page,
  }) => {
    await page.mouse.move(0, 0);
    const radios = page.getByTestId("ds-scelte-visibilita").getByRole("radio");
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

  test("è il predefinito: un altro gruppo ha lo stesso aspetto, e col mouse sopra il fondo è scelta-tenue", async ({
    page,
  }) => {
    await page.mouse.move(0, 0);
    const chosen = page
      .getByTestId("ds-scelte-schede")
      .getByRole("radio")
      .nth(1);
    expect(px(await css(chosen, "border-top-width"))).toBe(2);
    expect(await css(chosen, "background-color")).toBe(
      await resolve(chosen, "var(--color-carta-2)", "background-color"),
    );
    await chosen.hover();
    await expect
      .poll(() => css(chosen, "background-color"))
      .toBe(
        await resolve(chosen, "var(--color-scelta-tenue)", "background-color"),
      );
    expect(px(await css(chosen, "border-top-width"))).toBe(2);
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
      .getByTestId("ds-scelte-visibilita")
      .getByRole("radio", { name: /Solo alcune persone/ })
      .locator("use"),
  ).toHaveAttribute("href", "#i-users-group");
});
