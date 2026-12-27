import type { Page, Request } from "@playwright/test";
import {
  d,
  ev,
  expect,
  expectAccessible,
  failReads,
  holdReads,
  open,
  sec,
  T,
  test,
  type CasaNest,
} from "../fixtures/oggi";

// Oggi with the panel of an event (#1024). The clock is stopped on Tuesday
// 15:52 (Rome). Every test sets its own window: they run once, in the desktop
// project.

test.use({ locale: "it-IT", timezoneId: "Europe/Rome" });

test.beforeEach(({}, info) => {
  test.skip(info.project.name !== "desktop", "le finestre sono nei test");
});

const READ_ONE = "**/rest/v1/rpc/get_event_occurrence*";

const panel = (page: Page) => page.getByTestId("impegno-pannello");
// The only h2 of the panel is its title: the sections of the body are h3.
const title = (page: Page) => panel(page).getByRole("heading", { level: 2 });
const row = (page: Page, name: string) =>
  page.locator("#contenuto a.riga-impegno").filter({ hasText: name });
const path = (page: Page) => {
  const url = new URL(page.url());
  return url.pathname + url.search;
};
const historyLength = (page: Page) =>
  page.evaluate(() => window.history.length);
const widthOf = async (page: Page, selector: string) =>
  (await page.locator(selector).first().boundingBox())?.width ?? 0;

async function seed(casa: CasaNest) {
  const gym = await ev(casa, "Marco", {
    title: "Palestra",
    from: "13:00",
    to: "14:00",
  });
  const swim = await ev(casa, "Marco", {
    title: "Nuoto Sofia",
    from: "18:00",
    to: "19:00",
    members: ["Sofia"],
    escort: "Laura",
    place: "Piscina comunale",
  });
  const school = await ev(casa, "Marco", {
    title: "Scuola",
    day: d(1),
    from: "08:00",
    to: "13:00",
  });
  const address = (id: string, day = T) =>
    `/oggi?impegno=${id}&giorno-impegno=${day}`;
  return {
    gym: address(gym),
    swim: address(swim),
    school: address(school, d(1)),
    swimId: swim,
  };
}

test.describe("computer", () => {
  test.use({ viewport: { width: 1280, height: 800 } });

  test("CA-1, CA-2, CA-7, CA-8, CA-9 e CA-14: il pannello si apre senza rileggere Oggi, Esc lo chiude e «Avanti» lo riapre", async ({
    page,
    baseURL,
    casa,
  }) => {
    const at = await seed(casa);
    await open(page, baseURL, casa, "Marco", { lens: "nest" });
    const documentTitle = await page.title();
    const before = await historyLength(page);
    const asked: string[] = [];
    const listen = (request: Request) => {
      if (
        request.resourceType() === "document" ||
        request.url().includes("list_calendar_events")
      ) {
        asked.push(request.url());
      }
    };
    page.on("request", listen);

    await row(page, "Nuoto Sofia").click();
    await expect(title(page)).toHaveText("Nuoto Sofia");
    await expect(panel(page)).toContainText(/Oggi, martedì \d+ \S+/);
    await expect(panel(page).getByTestId("impegno-riga-porta")).toContainText(
      "Laura",
    );
    await expect(panel(page).getByTestId("impegno-riga-quando")).toContainText(
      "Dalle 18:00 alle 19:00",
    );
    await expect(panel(page).getByTestId("impegno-riga-dove")).toContainText(
      "Piscina comunale",
    );
    await expect(panel(page).getByRole("heading", { level: 1 })).toHaveCount(0);
    await expect(panel(page).getByTestId("impegno-elimina")).toHaveCount(0);
    const foot = panel(page).locator("footer").getByRole("button");
    await expect(foot).toHaveText(["Elimina", "Modifica", "Fatto"]);
    await expect(row(page, "Nuoto Sofia")).toHaveAttribute(
      "aria-current",
      "true",
    );
    expect(path(page)).toBe(at.swim);
    expect(await historyLength(page)).toBe(before + 1);
    expect(await page.title()).toBe(documentTitle);
    await expect
      .poll(() => widthOf(page, ".guscio__pannello"))
      .toBeCloseTo(420, 0);
    await expect
      .poll(() => widthOf(page, '[data-testid="barra-laterale"]'))
      .toBeCloseTo(72, 0);
    await expect(page.locator(".fascia-oggi__scena")).toBeHidden();
    const tiles = await page
      .locator(".colonne--oggi > :nth-child(2)")
      .boundingBox();
    const next = await page.locator(".prossimi-giorni").boundingBox();
    expect(next!.y).toBeGreaterThanOrEqual(tiles!.y + tiles!.height);
    expect(
      await page.evaluate(() => document.documentElement.scrollWidth),
    ).toBeLessThanOrEqual(1280);
    expect(asked, "richieste di Oggi o documento").toEqual([]);

    await page.keyboard.press("Escape");
    await expect(panel(page)).toHaveCount(0);
    expect(path(page)).toBe("/oggi");
    await expect(row(page, "Nuoto Sofia")).toBeFocused();
    await expect(row(page, "Nuoto Sofia")).not.toHaveAttribute("aria-current");
    await expect
      .poll(() => widthOf(page, '[data-testid="barra-laterale"]'))
      .toBeCloseTo(248, 0);

    await page.goForward();
    await expect(title(page)).toHaveText("Nuoto Sofia");
    await page.goBack();
    await expect(panel(page)).toHaveCount(0);
    expect(path(page)).toBe("/oggi");
    await expect(sec(page, "La giornata")).toContainText("Nuoto Sofia");
    expect(asked, "richieste di Oggi o documento").toEqual([]);
  });

  test("CA-10, CA-15, CA-16, CA-17 e CA-18: un'altra riga e le frecce sostituiscono l'indirizzo, il fuoco va sulla riga mostrata", async ({
    page,
    baseURL,
    casa,
  }) => {
    const at = await seed(casa);
    await open(page, baseURL, casa, "Marco", { lens: "nest" });
    const before = await historyLength(page);
    await row(page, "Nuoto Sofia").focus();
    await page.keyboard.press("Enter");
    await expect(title(page)).toHaveText("Nuoto Sofia");
    await expect(row(page, "Nuoto Sofia")).toBeFocused();

    await row(page, "Palestra").click();
    await expect(title(page)).toHaveText("Palestra");
    expect(path(page)).toBe(at.gym);
    expect(await historyLength(page)).toBe(before + 1);

    const close = panel(page).getByRole("button", { name: "Chiudi" });
    await close.focus();
    await page.keyboard.press("ArrowDown");
    await expect(title(page)).toHaveText("Nuoto Sofia");
    await page.keyboard.press("ArrowDown");
    await expect(title(page)).toHaveText("Scuola");
    expect(path(page)).toBe(at.school);
    await expect(close).toBeFocused();
    await page.keyboard.press("ArrowUp");
    await expect(title(page)).toHaveText("Nuoto Sofia");
    await page.keyboard.press("ArrowUp");
    await expect(title(page)).toHaveText("Palestra");
    await page.keyboard.press("ArrowUp");
    await expect(title(page)).toHaveText("Palestra");
    await page.keyboard.press("ArrowDown");
    await page.keyboard.press("ArrowDown");
    await expect(title(page)).toHaveText("Scuola");
    expect(await historyLength(page)).toBe(before + 1);

    await panel(page).getByRole("button", { name: "Modifica" }).click();
    const sheet = page.getByRole("dialog", { name: "Modifica l'impegno" });
    await sheet.getByLabel("Titolo").focus();
    await page.keyboard.press("ArrowDown");
    await page.keyboard.press("Escape");
    // The clock is stopped: the sheet leaves with a timer.
    await page.clock.runFor(1000);
    await expect(sheet).toHaveCount(0);
    await expect(title(page)).toHaveText("Scuola");

    await close.focus();
    await page.keyboard.press("Escape");
    await expect(panel(page)).toHaveCount(0);
    expect(path(page)).toBe("/oggi");
    await expect(row(page, "Scuola")).toBeFocused();
  });

  test("CA-19 e CA-20: «Modifica» aggiorna la riga, «Elimina» chiude il pannello e «Annulla» riporta l'impegno", async ({
    page,
    baseURL,
    casa,
  }) => {
    await seed(casa);
    await open(page, baseURL, casa, "Marco", { lens: "nest" });
    const before = await historyLength(page);
    await row(page, "Nuoto Sofia").click();
    await panel(page).getByRole("button", { name: "Modifica" }).click();
    const sheet = page.getByRole("dialog", { name: "Modifica l'impegno" });
    await sheet.getByLabel("Titolo").fill("Nuoto di Sofia");
    await sheet.getByRole("button", { name: "Salva" }).click();
    await expect(
      page.getByRole("status").filter({ hasText: "Modifiche salvate" }),
    ).toBeVisible();
    await expect(title(page)).toHaveText("Nuoto di Sofia");
    await expect(row(page, "Nuoto di Sofia")).toBeVisible();
    expect(path(page)).toMatch(/^\/oggi\?impegno=/);
    expect(await historyLength(page)).toBe(before + 1);

    await row(page, "Palestra").click();
    await expect(title(page)).toHaveText("Palestra");
    await panel(page).getByRole("button", { name: "Elimina" }).click();
    await page
      .getByRole("alertdialog")
      .getByRole("button", { name: "Elimina", exact: true })
      .click();
    await expect(panel(page)).toHaveCount(0);
    await expect(row(page, "Palestra")).toHaveCount(0);
    expect(path(page)).toBe("/oggi");
    await expect(page.locator("#contenuto")).toBeFocused();
    await page.getByRole("button", { name: "Annulla" }).click();
    await expect(row(page, "Palestra")).toBeVisible();
  });

  test("CA-11 e CA-25: aperto dal suo indirizzo, Esc sostituisce con /oggi; un impegno che non c'è lo dice", async ({
    page,
    baseURL,
    casa,
  }) => {
    const at = await seed(casa);
    await open(page, baseURL, casa, "Marco", { lens: "nest", path: at.swim });
    await expect(title(page)).toHaveText("Nuoto Sofia");
    const before = await historyLength(page);
    await page.keyboard.press("Escape");
    await expect(panel(page)).toHaveCount(0);
    expect(path(page)).toBe("/oggi");
    expect(await historyLength(page)).toBe(before);

    await page.clock.resume();
    await page.goto(
      `/oggi?impegno=00000000-0000-4000-8000-000000000000&giorno-impegno=${T}`,
    );
    await expect(panel(page)).toContainText("Questo impegno non c'è più");
    await expect(panel(page)).toContainText(
      "Forse l'ha eliminato chi l'aveva creato.",
    );
  });

  test("CA-22 e CA-23: scheletro con «Modifica» inattivo, poi errore con «Riprova» senza uscita", async ({
    page,
    baseURL,
    casa,
  }) => {
    await seed(casa);
    await open(page, baseURL, casa, "Marco", { lens: "nest" });
    try {
      const held = await holdReads(page, READ_ONE);
      await row(page, "Nuoto Sofia").click();
      await expect(panel(page).getByTestId("impegno-scheletro")).toBeVisible();
      await expect(
        panel(page).getByRole("button", { name: "Modifica" }),
      ).toHaveAttribute("aria-disabled", "true");
      held.release();
      await expect(panel(page).getByTestId("impegno-riga-dove")).toBeVisible();
      await page.unrouteAll({ behavior: "wait" });

      const failing = await failReads(page, [READ_ONE]);
      await page.clock.resume();
      await row(page, "Palestra").click();
      const retry = panel(page).getByRole("button", { name: "Riprova" });
      await expect(retry).toBeVisible({ timeout: 20_000 });
      await expect(panel(page).locator('a[href="/oggi"]')).toHaveCount(0);
      await expect(sec(page, "La giornata")).toBeVisible();
      failing.recover();
      await retry.click();
      await expect(
        panel(page).getByTestId("impegno-riga-quando"),
      ).toBeVisible();
    } finally {
      await page.unrouteAll({ behavior: "ignoreErrors" });
    }
  });

  test("CA-29: nessuna violazione con il pannello aperto a 1280", async ({
    page,
    baseURL,
    casa,
  }) => {
    await seed(casa);
    await open(page, baseURL, casa, "Marco", { lens: "nest" });
    await row(page, "Nuoto Sofia").click();
    await expect(panel(page).getByTestId("impegno-riga-dove")).toBeVisible();
    await expectAccessible(page, "pannello a 1280");
  });

  test("CA-3, CA-4 e CA-13: a 1440 la scena resta, a 1024 il pannello è di 380, sul telefono diventa la pagina", async ({
    page,
    baseURL,
    casa,
  }) => {
    const at = await seed(casa);
    await page.setViewportSize({ width: 1440, height: 900 });
    await open(page, baseURL, casa, "Marco", { lens: "nest" });
    await row(page, "Nuoto Sofia").click();
    await expect(title(page)).toHaveText("Nuoto Sofia");
    await expect
      .poll(() => widthOf(page, ".guscio__pannello"))
      .toBeCloseTo(420, 0);
    await expect(page.locator(".fascia-oggi__scena")).toBeVisible();
    const day = await page
      .locator(".oggi-pagina__colonna-giornata")
      .boundingBox();
    const next = await page.locator(".prossimi-giorni").boundingBox();
    expect(next!.x).toBeGreaterThanOrEqual(day!.x + day!.width);

    await page.setViewportSize({ width: 1024, height: 768 });
    await expect
      .poll(() => widthOf(page, ".guscio__pannello"))
      .toBeCloseTo(380, 0);
    await expect(title(page)).toHaveText("Nuoto Sofia");

    await page.clock.resume();
    await page.setViewportSize({ width: 390, height: 844 });
    await expect(
      page.getByRole("heading", { level: 1, name: "Nuoto Sofia" }),
    ).toBeVisible({ timeout: 20_000 });
    expect(path(page)).toBe(`/impegni/${at.swimId}?giorno=${T}`);
    await expect(panel(page)).toHaveCount(0);
  });
});

test.describe("telefono", () => {
  test.use({ viewport: { width: 390, height: 844 } });

  test("CA-5 e CA-12: il tocco e l'indirizzo del pannello portano alla pagina dell'impegno", async ({
    page,
    baseURL,
    casa,
  }) => {
    const at = await seed(casa);
    const address = `/impegni/${at.swimId}?giorno=${T}`;
    await open(page, baseURL, casa, "Marco", { lens: "nest", pause: false });
    await row(page, "Nuoto Sofia").click();
    await expect(
      page.getByRole("heading", { level: 1, name: "Nuoto Sofia" }),
    ).toBeVisible({ timeout: 20_000 });
    expect(path(page)).toBe(address);
    await expect(panel(page)).toHaveCount(0);

    await page.goto(at.swim);
    await expect(
      page.getByRole("heading", { level: 1, name: "Nuoto Sofia" }),
    ).toBeVisible({ timeout: 20_000 });
    expect(path(page)).toBe(address);
  });
});
