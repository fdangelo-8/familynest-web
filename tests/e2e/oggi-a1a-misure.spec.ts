import type { Locator, Page } from "@playwright/test";
import {
  at,
  ev,
  expect,
  failReads,
  holdReads,
  open,
  READ_EVENTS,
  T,
  test,
} from "../fixtures/oggi";

// Oggi A1a (#534): the measures and the places the visual tester found wrong
// on 20/12 (plates og1-09/11/12/13 at 390 px, computer/oggi/02 and 06 at
// 1280 px; the plates are 780 px wide: measures divided by 2). Each test
// reads the boxes of the page; a pixel of tolerance covers the rounding.

test.use({ locale: "it-IT", timezoneId: "Europe/Rome" });

const phoneOnly = (name: string) =>
  test.skip(name !== "mobile", "misura del telefono");
const computerOnly = (name: string) =>
  test.skip(name === "mobile", "misura del computer");

async function box(locator: Locator) {
  const found = await locator.boundingBox();
  if (!found) throw new Error("elemento senza riquadro");
  return found;
}

const counts = (page: Page) =>
  page.getByRole("list", { name: "Conti di oggi" });

test.describe("telefono: conti e distanze (og1-09)", () => {
  test("i conti sono alti 70 px (filo compreso), con il numero a 22 px e l'etichetta a 13,5/18", async ({
    page,
    baseURL,
    casa,
  }, testInfo) => {
    phoneOnly(testInfo.project.name);
    await ev(casa, "Marco", { title: "Yoga", from: "18:00", to: "19:00" });
    await open(page, baseURL, casa, "Marco", { lens: "io" });
    const list = counts(page);
    const listBox = await box(list);
    expect(listBox.height).toBeGreaterThanOrEqual(69);
    expect(listBox.height).toBeLessThanOrEqual(71);
    const number = list.locator(".conti__numero").first();
    const label = list.locator(".conti__etichetta").first();
    expect(
      await number.evaluate((node) => getComputedStyle(node).fontSize),
    ).toBe("22px");
    expect(
      await label.evaluate((node) => getComputedStyle(node).fontSize),
    ).toBe("13.5px");
    expect(
      await label.evaluate((node) => getComputedStyle(node).lineHeight),
    ).toBe("18px");
  });

  test("tra i conti e «La giornata» ci sono 28 px, e il «+» sporge di 4 px oltre il filo dei conti", async ({
    page,
    baseURL,
    casa,
  }, testInfo) => {
    phoneOnly(testInfo.project.name);
    await ev(casa, "Marco", { title: "Yoga", from: "18:00", to: "19:00" });
    await open(page, baseURL, casa, "Marco", { lens: "io" });
    const listBox = await box(counts(page));
    const plus = page.getByRole("link", { name: "Nuovo impegno" }).first();
    const plusBox = await box(plus);
    expect(plusBox.y - (listBox.y + listBox.height)).toBeGreaterThanOrEqual(27);
    expect(plusBox.y - (listBox.y + listBox.height)).toBeLessThanOrEqual(29);
    const overhang = plusBox.x + plusBox.width - (listBox.x + listBox.width);
    expect(overhang).toBeGreaterThanOrEqual(3);
    expect(overhang).toBeLessThanOrEqual(5);
  });

  test("tra la data e il saluto da una parte e i conti dall'altra ci sono 18 px", async ({
    page,
    baseURL,
    casa,
  }, testInfo) => {
    phoneOnly(testInfo.project.name);
    await ev(casa, "Marco", { title: "Yoga", from: "18:00", to: "19:00" });
    await open(page, baseURL, casa, "Marco", { lens: "io" });
    const greeting = await box(page.getByRole("heading", { level: 1 }));
    const listBox = await box(counts(page));
    const gap = listBox.y - (greeting.y + greeting.height);
    expect(gap).toBeGreaterThanOrEqual(17);
    expect(gap).toBeLessThanOrEqual(19);
  });

  test("con la spesa a zero il conto dice «Spesa vuota»", async ({
    page,
    baseURL,
    casa,
  }, testInfo) => {
    phoneOnly(testInfo.project.name);
    await open(page, baseURL, casa, "Marco", { lens: "io" });
    await expect(
      counts(page).getByRole("link", { name: "Spesa vuota", exact: true }),
    ).toBeVisible();
  });
});

test.describe("telefono: giornata libera (og1-11)", () => {
  test("il riquadro ha il sole sopra il titolo, tocca la testa della giornata e «Guarda domani» è il pulsante a filo", async ({
    page,
    baseURL,
    casa,
  }, testInfo) => {
    phoneOnly(testInfo.project.name);
    await open(page, baseURL, casa, "Marco", {
      lens: "io",
      now: at(T, "10:00"),
    });
    const empty = page.locator(".giornata-vuota");
    await expect(empty).toBeVisible();
    const sun = empty.locator("svg use[href='#i-sun']");
    await expect(sun).toHaveCount(1);
    const sunBox = await box(empty.locator("svg").first());
    const titleBox = await box(empty.locator(".giornata-vuota__titolo"));
    expect(sunBox.y + sunBox.height).toBeLessThanOrEqual(titleBox.y);
    const action = empty.getByRole("link", { name: "Guarda domani" });
    await expect(action).toHaveClass(/btn-secondary/);
    await expect(action).not.toHaveClass(/btn-quieto|btn-tenue/);
    const plusBox = await box(
      page.getByRole("link", { name: "Nuovo impegno" }).first(),
    );
    const emptyBox = await box(empty);
    expect(Math.abs(emptyBox.y - (plusBox.y + plusBox.height))).toBeLessThan(2);
  });
});

test.describe("telefono: aggiornamento non riuscito (og1-13)", () => {
  test("«Riprova» sta nella frase, dopo il testo, e l'avviso non va su tre righe", async ({
    page,
    baseURL,
    casa,
  }, testInfo) => {
    phoneOnly(testInfo.project.name);
    await ev(casa, "Marco", { title: "Yoga", from: "18:00", to: "19:00" });
    await open(page, baseURL, casa, "Marco", { lens: "io", pause: false });
    await failReads(page, [READ_EVENTS]);
    await page.evaluate(() =>
      document.dispatchEvent(new Event("visibilitychange")),
    );
    const alert = page.getByRole("alert").filter({
      hasText: "Non riusciamo ad aggiornare",
    });
    await expect(alert).toBeVisible({ timeout: 20_000 });
    const retry = alert.getByRole("button", { name: "Riprova" });
    // Inside the sentence, not in a column beside it
    await expect(
      alert.locator(".avviso__testo").getByRole("button"),
    ).toHaveCount(1);
    const alertBox = await box(alert);
    const retryBox = await box(retry);
    const textBox = await box(alert.locator(".avviso__testo"));
    expect(retryBox.x + retryBox.width).toBeLessThanOrEqual(
      textBox.x + textBox.width + 1,
    );
    // Two lines of 22 px and 12 px over and under
    expect(alertBox.height).toBeLessThanOrEqual(70);
  });
});

test.describe("telefono: caricamento (og1-12)", () => {
  test("data e saluto ci sono subito; i conti sono tre blocchi alti 30 e la giornata ha la barra e quattro righe", async ({
    page,
    baseURL,
    casa,
  }, testInfo) => {
    phoneOnly(testInfo.project.name);
    const hold = await holdReads(page);
    await open(page, baseURL, casa, "Marco", {
      lens: "io",
      pause: false,
      settle: false,
    });
    const group = page
      .getByRole("main")
      .locator('[aria-busy="true"]')
      .locator("visible=true");
    await expect(group.first()).toBeVisible();
    await expect(page.locator(".cima-oggi__data")).toBeVisible();
    await expect(page.getByRole("heading", { level: 1 })).toContainText(
      "Marco",
    );
    const blocks = group.first().locator(".skeleton");
    // 3 counts + the bar of the title + 4 rows of circle and two bars
    await expect(blocks).toHaveCount(3 + 1 + 4 * 3);
    for (let i = 0; i < 3; i++) {
      const found = await box(blocks.nth(i));
      expect(Math.round(found.height)).toBe(30);
    }
    hold.release();
    await expect(page.locator('[aria-busy="true"]')).toHaveCount(0, {
      timeout: 20_000,
    });
  });
});

test.describe("computer (computer/oggi/02, 06)", () => {
  test("i conti hanno il numero sopra l'etichetta", async ({
    page,
    baseURL,
    casa,
  }, testInfo) => {
    computerOnly(testInfo.project.name);
    await ev(casa, "Marco", { title: "Yoga", from: "18:00", to: "19:00" });
    await open(page, baseURL, casa, "Marco", { lens: "io" });
    const first = counts(page).locator("li").first();
    const number = await box(first.locator(".conti__numero"));
    const label = await box(first.locator(".conti__etichetta"));
    expect(number.y + number.height).toBeLessThanOrEqual(label.y + 1);
    expect(label.x).toBeLessThanOrEqual(number.x + 1);
  });

  test("«La giornata» e «I prossimi giorni» partono alla stessa altezza", async ({
    page,
    baseURL,
    casa,
  }, testInfo) => {
    computerOnly(testInfo.project.name);
    await ev(casa, "Marco", { title: "Yoga", from: "18:00", to: "19:00" });
    await open(page, baseURL, casa, "Marco", { lens: "io" });
    const day = await box(
      page.getByRole("heading", { name: "La giornata", exact: true }),
    );
    const upcoming = await box(
      page.getByRole("heading", { name: /^I prossimi giorni/ }),
    );
    // Titles of the same size sit on the same line of the two heads
    expect(
      Math.abs(day.y + day.height / 2 - (upcoming.y + upcoming.height / 2)),
    ).toBeLessThanOrEqual(2);
  });

  test("durante il caricamento ci sono data, saluto, i conti con il trattino e le due colonne con le righe", async ({
    page,
    baseURL,
    casa,
  }, testInfo) => {
    computerOnly(testInfo.project.name);
    const hold = await holdReads(page);
    await open(page, baseURL, casa, "Marco", {
      lens: "io",
      pause: false,
      settle: false,
    });
    await expect(page.locator(".cima-oggi__data")).toBeVisible();
    await expect(page.locator('[aria-busy="true"]').first()).toBeVisible();
    await expect(
      page.getByRole("heading", { name: "La giornata", exact: true }),
    ).toBeVisible();
    await expect(
      page.getByRole("heading", { name: /^I prossimi giorni/ }),
    ).toBeVisible();
    await expect(page.locator(".conti__numero").first()).toHaveText("–");
    hold.release();
    await expect(page.locator('[aria-busy="true"]')).toHaveCount(0, {
      timeout: 20_000,
    });
  });
});
