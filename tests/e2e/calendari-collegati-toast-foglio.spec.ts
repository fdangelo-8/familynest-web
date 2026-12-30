import type { Page } from "@playwright/test";
import { waitForAnimationsToEnd } from "../fixtures/animations";
import {
  GOOGLE,
  PATH,
  accountLinks,
  addSheet,
  answer,
  beforeSheet,
  button,
  expect,
  isMobile,
  linkFromPage,
  needsFake,
  openCalendars,
  startLink,
  test,
  withLinker,
  type Linker,
} from "../fixtures/calendari-collegati";
import { pauseClock } from "../fixtures/casa";

// «Calendari collegati» on the phone (#1267): the toast of the linking must not
// cover the sheet of the «+» opened right after. The clock is stopped as soon
// as the toast is on screen, so it cannot leave by itself: if it goes, the
// sheet closed it. The fake provider and a throwaway Nest for each test.

test.use({ locale: "it-IT", timezoneId: "Europe/Rome" });
test.describe.configure({ timeout: 90_000 });

const LINKED = "Google collegato. Scegli quali calendari portare qui.";
const ALREADY = `${GOOGLE.email} è già collegato.`;

const toast = (page: Page) => page.getByTestId("toast");
const plus = (page: Page) => button(page, "Collega un altro calendario");
const onlyPhone = () => test.skip(!isMobile(), "Criterio a 390 x 844");

/** Links Google and goes back to the list with the toast still on screen. */
async function listWithLinkedToast(page: Page, u: Linker) {
  await page.clock.install();
  await u.prepare(GOOGLE);
  await u.signIn(page);
  await linkFromPage(page, "google");
  await expect(toast(page)).toHaveText(LINKED);
  await pauseClock(page);
  // Same document: the toast lives in the root layout.
  await page.getByRole("link", { name: "Indietro", exact: true }).click();
  await expect(page).toHaveURL(new RegExp(`${PATH}$`));
  await expect(accountLinks(page)).toHaveCount(1);
  await expect(plus(page)).toBeVisible();
  await expect(toast(page)).toHaveText(LINKED);
}

async function openAdd(page: Page) {
  await plus(page).click();
  await expect(addSheet(page)).toBeVisible();
  await page.clock.runFor(300);
  await waitForAnimationsToEnd(page);
}

const outlookRow = (page: Page) =>
  addSheet(page)
    .getByRole("listitem")
    .filter({
      has: page.getByRole("button", { name: "Collega Outlook", exact: true }),
    });

test.describe("Calendari collegati · il toast e il foglio del «+»", () => {
  test("CA-1: toccato il «+» il foglio si apre e non c'è nessun toast", async ({
    page,
    baseURL,
  }) => {
    onlyPhone();
    needsFake();
    await withLinker(baseURL, async (u) => {
      await listWithLinkedToast(page, u);
      await openAdd(page);
      await expect(toast(page)).toHaveCount(0);
    });
  });

  test("CA-2: toccata al centro la riga «Outlook» si apre «Collega Outlook»", async ({
    page,
    baseURL,
  }) => {
    onlyPhone();
    needsFake();
    await withLinker(baseURL, async (u) => {
      await listWithLinkedToast(page, u);
      const covered = await toast(page).boundingBox();
      await openAdd(page);
      const row = await outlookRow(page).boundingBox();
      expect(covered).not.toBeNull();
      expect(row).not.toBeNull();
      // The case is real: the toast stood over a part of this row.
      expect(covered!.y).toBeLessThan(row!.y + row!.height);
      expect(covered!.y + covered!.height).toBeGreaterThan(row!.y);
      // A tap on the point, whatever is there (no wait for it to be free).
      await page.mouse.click(row!.x + row!.width / 2, row!.y + row!.height / 2);
      await page.clock.runFor(500);
      await expect(beforeSheet(page, "outlook")).toBeVisible();
    });
  });

  test("CA-3: il toast «… è già collegato.» si chiude quando si apre il «+»", async ({
    page,
    baseURL,
  }) => {
    onlyPhone();
    needsFake();
    await withLinker(baseURL, async (u) => {
      await page.clock.install();
      await u.prepare(GOOGLE);
      await u.signIn(page);
      await linkFromPage(page, "google");
      await u.prepare(GOOGLE);
      await openCalendars(page);
      await startLink(page, "google", "altro");
      await answer(page, "Consenti");
      await expect(toast(page)).toHaveText(ALREADY);
      await pauseClock(page);
      await expect(page).toHaveURL(new RegExp(`${PATH}$`));
      await openAdd(page);
      await expect(toast(page)).toHaveCount(0);
    });
  });

  test("CA-4: chiuso il foglio con la X entro 5 secondi il toast non ricompare", async ({
    page,
    baseURL,
  }) => {
    onlyPhone();
    needsFake();
    await withLinker(baseURL, async (u) => {
      await listWithLinkedToast(page, u);
      await openAdd(page);
      await addSheet(page)
        .getByRole("button", { name: "Chiudi", exact: true })
        .click();
      // With the 2 seconds of `pauseClock` and the 0,3 of the opening, the toast
      // would still have time left here: it was closed, not expired.
      await page.clock.runFor(500);
      await expect(addSheet(page)).toHaveCount(0);
      await expect(plus(page)).toBeVisible();
      await expect(toast(page)).toHaveCount(0);
      await page.clock.runFor(10_000);
      await expect(toast(page)).toHaveCount(0);
    });
  });

  test("CA-7: sul computer la finestra del «+» lascia il toast", async ({
    page,
    baseURL,
  }) => {
    test.skip(isMobile(), "Criterio a 1280 x 800");
    needsFake();
    await withLinker(baseURL, async (u) => {
      await page.clock.install();
      await u.prepare(GOOGLE);
      await u.signIn(page);
      await linkFromPage(page, "google");
      await expect(toast(page)).toHaveText(LINKED);
      await pauseClock(page);
      // On the computer the list is reached from the menu of the settings.
      await page
        .getByRole("navigation", { name: "Impostazioni", exact: true })
        .getByRole("link", { name: "Calendari collegati", exact: true })
        .or(page.getByRole("link", { name: "Indietro", exact: true }))
        .filter({ visible: true })
        .first()
        .click();
      await expect(page).toHaveURL(new RegExp(`${PATH}$`));
      await expect(toast(page)).toHaveText(LINKED);
      await openAdd(page);
      await expect(addSheet(page)).toHaveClass(/\bmodale\b/);
      await expect(toast(page)).toHaveText(LINKED);
    });
  });
});
