import { expect, test } from "@playwright/test";
import { statusMessages } from "../fixtures/status";

// CA-48: the gallery at 390 and 1280 px matches the approved reference and
// has no horizontal scroll at 390 px. Runs on both projects (mobile, desktop).

test.use({
  locale: "it-IT",
  timezoneId: "Europe/Rome",
  reducedMotion: "reduce",
});

const FIXED_NOW = new Date("2026-10-20T15:00:00+02:00");

test.beforeEach(async ({ page }) => {
  await page.clock.setFixedTime(FIXED_NOW);
  await page.goto("/design-system");
  await page.evaluate(() => document.fonts.ready);
  await expect(page.locator("h1")).toHaveText("Design system");
  // Photos settle after the first paint: the sample ones decode, the broken
  // one is dropped for its initial (F4b #504). Wait until every <img> left is
  // a loaded one, so no screenshot sees the page between the two states.
  await page.waitForFunction(() =>
    Array.from(document.images).every(
      (img) => img.complete && img.naturalWidth > 0,
    ),
  );
});

test("CA-48: galleria intera, senza scorrimento orizzontale", async ({
  page,
}) => {
  const overflow = await page.evaluate(
    () =>
      document.documentElement.scrollWidth -
      document.documentElement.clientWidth,
  );
  expect(overflow).toBeLessThanOrEqual(0);
  await expect(page).toHaveScreenshot("galleria.png", { fullPage: true });
});

test("CA-48: foglio o modale aperto", async ({ page }) => {
  await page.getByRole("button", { name: "Apri foglio" }).click();
  await expect(page.getByRole("dialog")).toBeVisible();
  await expect(page).toHaveScreenshot("foglio-aperto.png");
});

test("CA-48: dialogo di conferma aperto", async ({ page }) => {
  await page.getByTestId("dialogo-apri").click();
  await expect(page.getByRole("alertdialog")).toBeVisible();
  await expect(page).toHaveScreenshot("dialogo-aperto.png");
});

test("CA-48: toast con Annulla", async ({ page }) => {
  await page.getByTestId("toast-mostra").click();
  await expect(
    statusMessages(page).filter({ hasText: "Annulla" }),
  ).toBeVisible();
  await expect(page).toHaveScreenshot("toast.png");
});

// #63 / PR #71: shared Casa components, one reference per state.
for (const id of ["tondo-spunta", "campo-rapido", "strappo"]) {
  test(`#63: sezione ${id}`, async ({ page }) => {
    await expect(page.locator(`#${id}`)).toHaveScreenshot(`sezione-${id}.png`);
  });
}

test("#63: selettore con voci-link", async ({ page }) => {
  await expect(page.getByTestId("selettore-link")).toHaveScreenshot(
    "selettore-link.png",
  );
});

test("#63: campo rapido con il fuoco", async ({ page }) => {
  await page.getByTestId("campo-rapido-normale").getByRole("textbox").focus();
  await expect(page.getByTestId("campo-rapido-normale")).toHaveScreenshot(
    "campo-rapido-fuoco.png",
  );
});

test("#63: toast con grassetto all'inizio e icona", async ({ page }) => {
  await page.getByTestId("toast-mostra-inizio").click();
  await expect(
    statusMessages(page).filter({ hasText: "3 cose" }),
  ).toBeVisible();
  await expect(page).toHaveScreenshot("toast-inizio.png");
});

test("#63: toast senza icona", async ({ page }) => {
  await page.getByTestId("toast-mostra-senza-icona").click();
  await expect(statusMessages(page).filter({ hasText: "Latte" })).toBeVisible();
  await expect(page).toHaveScreenshot("toast-senza-icona.png");
});

// #74 / #80 (PR #91): ten member colours, two-row colour choice, alert icon.
for (const id of [
  "avatar-dieci-colori",
  "scelta-colore-dieci",
  "avviso-icona-personalizzata",
]) {
  test(`#74/#80: esempio ${id}`, async ({ page }) => {
    await expect(page.getByTestId(id)).toHaveScreenshot(`esempio-${id}.png`);
  });
}

// #133: clickable rows inside a card. The fill of the hover state stays inside
// the border and follows the corners of the card (first, last and only row).
// The extra cards are shown only with ?righe-scheda=1.
for (const [name, card, row] of [
  ["prima-riga", "scheda-righe", "scheda-righe-marco"],
  ["riga-in-mezzo", "scheda-righe", "scheda-righe-laura"],
  ["ultima-riga", "scheda-righe", "scheda-righe-sofia"],
  ["riga-unica", "scheda-riga-unica", "scheda-riga-unica-riga"],
] as const) {
  test(`#133: scheda con il mouse sopra: ${name}`, async ({ page }) => {
    await page.goto("/design-system?righe-scheda=1");
    await page.evaluate(() => document.fonts.ready);
    await expect(page.locator("h1")).toHaveText("Design system");
    const cardLocator = page.getByTestId(card);
    await cardLocator.scrollIntoViewIfNeeded();
    await page.getByTestId(row).hover();
    await expect(cardLocator).toHaveScreenshot(`scheda-righe-${name}.png`);
  });
}

// #133: the profile head in loading state shows title and short text skeletons
// (they used to collapse to zero width).
test("#133: testa del profilo in caricamento", async ({ page }) => {
  await page.goto("/design-system?righe-scheda=1");
  await page.evaluate(() => document.fonts.ready);
  const group = page.getByTestId("profilo-testa-skeleton");
  await group.scrollIntoViewIfNeeded();
  for (const shape of ["titolo", "testo-corto"]) {
    const box = await group.locator(`.skeleton--${shape}`).boundingBox();
    expect(box?.width ?? 0).toBeGreaterThan(0);
  }
  await expect(group).toHaveScreenshot("profilo-testa-skeleton.png");
});
