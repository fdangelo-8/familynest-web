import { expect, test, type Page } from "@playwright/test";
import {
  NOTIFICHE_NOW,
  openNotifiche,
  type NotificheFakeOptions,
} from "../fixtures/notifiche-visuale";
import { hasTestUser } from "../fixtures/visual-login";
import { signInAsCached } from "../fixtures/visual-login-cached";
import { statusMessages } from "../fixtures/status";

// Notifiche (#543): one screenshot per state, at 390 and 1280 px (projects).
// The notifications, the reads of the summary and the writes are served by a
// fake of their endpoints (fixtures/notifiche-visuale.ts): nothing is written
// to the database and the shots do not depend on what other suites do in the
// same Nest. Sign-in, the Nest and its members are real: test user A is
// needed. The page clock is fixed (Tuesday 20 October 2026, 15:52). The
// references are generated in the CI container (workflow visual-baseline).

test.use({
  locale: "it-IT",
  timezoneId: "Europe/Rome",
  reducedMotion: "reduce",
});

test.beforeEach(async ({ context, baseURL }) => {
  test.skip(!hasTestUser("A"), "TEST_USER_A_* non impostati");
  const signedIn = await signInAsCached(context, baseURL!, "A");
  test.skip(!signedIn, "utente di test A non ancora creato (#55)");
});

/** Stops the page clock: the toast and the timers wait. */
async function freeze(page: Page) {
  await page.clock.pauseAt(new Date(NOTIFICHE_NOW.getTime() + 60_000));
}

/** The window as tall as the page, like the frames of the design. */
async function fit(page: Page) {
  const base = page.viewportSize()!;
  for (let i = 0; i < 2; i++) {
    const height = await page.evaluate(
      () => document.documentElement.scrollHeight,
    );
    await page.setViewportSize({
      width: base.width,
      height: Math.max(base.height, height),
    });
  }
}

/** The pointer away from everything: the shot shows the resting state. */
async function shoot(page: Page, name: string) {
  await page.mouse.move(0, 0);
  await fit(page);
  await expect(page).toHaveScreenshot(name);
}

async function open(
  page: Page,
  options: NotificheFakeOptions = {},
  ready = true,
) {
  return openNotifiche(page, options, ready);
}

test("normale", async ({ page }) => {
  await open(page);
  await freeze(page);
  await shoot(page, "normale.png");
});

test("vuoto", async ({ page }) => {
  await open(page, { scenario: "vuoto", summary: "off" });
  await freeze(page);
  await shoot(page, "vuoto.png");
});

test("caricamento", async ({ page }) => {
  await open(page, { list: "slow" }, false);
  // Wait until a skeleton is really painted, or a cold run shoots a blank
  // page (#590, same as casa #196).
  await expect(
    page
      .locator('[aria-busy="true"] .skeleton')
      .filter({ visible: true })
      .first(),
  ).toBeVisible();
  await expect(page.locator('[aria-busy="true"]').first()).toContainText(
    "Caricamento in corso",
  );
  // Spec §4: the block of the summary is as wide as the column.
  const widths = await page
    .locator(".notifiche__scheletro-riepilogo")
    .filter({ visible: true })
    .first()
    .evaluate((el) => [
      el.getBoundingClientRect().width,
      el.closest(".notifiche")!.getBoundingClientRect().width,
    ]);
  expect(widths[0]).toBe(widths[1]);
  await shoot(page, "caricamento.png");
});

// The rows of the design (docs/design/telefono/notifiche/), light and dark.
for (const scheme of ["light", "dark"] as const) {
  test(`come la tavola (${scheme})`, async ({ page }) => {
    await page.emulateMedia({ colorScheme: scheme, reducedMotion: "reduce" });
    await open(page, { scenario: "tavola" });
    await freeze(page);
    await shoot(page, `tavola-${scheme}.png`);
  });
}

test("vuoto al buio", async ({ page }) => {
  await page.emulateMedia({ colorScheme: "dark", reducedMotion: "reduce" });
  await open(page, { scenario: "vuoto", summary: "off" });
  await freeze(page);
  await shoot(page, "vuoto-dark.png");
});

test("errore di pagina", async ({ page }) => {
  await open(page, { list: "error" }, false);
  await expect(
    page.getByRole("heading", { name: "Questa pagina non si è caricata" }),
  ).toBeVisible();
  await shoot(page, "errore-pagina.png");
});

test("errore del solo riepilogo", async ({ page }) => {
  await open(page, { summary: "error" });
  await expect(
    page.getByText("Non riusciamo a caricare il riepilogo di oggi"),
  ).toBeVisible();
  await freeze(page);
  await shoot(page, "errore-riepilogo.png");
});

test("offline", async ({ page, context }) => {
  await open(page);
  await context.setOffline(true);
  await expect(page.getByTestId("avviso-offline")).toContainText(
    "Vedi le notifiche arrivate fino alle",
  );
  await freeze(page);
  await shoot(page, "offline.png");
});

test("«Fatto» con toast", async ({ page }) => {
  await open(page);
  // The clock stops before the tap: the toast closes by itself after a few seconds.
  await freeze(page);
  await page.getByRole("button", { name: "Fatto" }).click();
  const toast = statusMessages(page).filter({ hasText: "Fatto:" });
  await expect(toast.getByRole("button", { name: "Annulla" })).toBeVisible();
  await shoot(page, "fatto-toast.png");
});

test("«Fatto», ma il da fare non c'è più", async ({ page }) => {
  await open(page, { todo: "gone" });
  await page.getByRole("button", { name: "Fatto" }).click();
  await expect(page.getByText("Questa cosa da fare non c'è più")).toBeVisible();
  await freeze(page);
  await shoot(page, "fatto-sparito.png");
});

test("«Segna tutte come lette» (desktop)", async ({ page }, testInfo) => {
  test.skip(testInfo.project.name !== "desktop", "sul telefono non c'è");
  await open(page);
  const button = page.getByRole("button", { name: "Segna tutte come lette" });
  await button.click();
  await expect(button).toHaveAttribute("aria-disabled", "true");
  await expect(page.locator(".notifica__punto")).toHaveCount(0);
  await freeze(page);
  await shoot(page, "segna-tutte.png");
});

test("«Segna tutte come lette» non riuscito (desktop)", async ({
  page,
}, testInfo) => {
  test.skip(testInfo.project.name !== "desktop", "solo desktop");
  const fake = await open(page);
  fake.failMarking();
  await page.getByRole("button", { name: "Segna tutte come lette" }).click();
  await expect(
    page.getByText("Non siamo riusciti a segnare le notifiche come lette"),
  ).toBeVisible();
  await freeze(page);
  await shoot(page, "segna-tutte-errore.png");
});

test("compleanni e ricorrenze", async ({ page }) => {
  await open(page, { scenario: "compleanni", summary: "off" });
  await expect(page.getByRole("button", { name: "Dopo" })).toHaveCount(1);
  await expect(
    page.getByRole("link", { name: "Prepara la lista" }),
  ).toHaveCount(2);
  await freeze(page);
  await shoot(page, "compleanni.png");
});

test("«Dopo» in corso", async ({ page }) => {
  await open(page, { scenario: "compleanni", summary: "off", snooze: "slow" });
  await freeze(page);
  const after = page.getByRole("button", { name: "Dopo" });
  await after.click();
  await expect(after).toHaveAttribute("aria-busy", "true");
  await shoot(page, "dopo-in-corso.png");
});

test("«Dopo» riuscito con toast", async ({ page }) => {
  await open(page, { scenario: "compleanni", summary: "off" });
  await freeze(page);
  await page.getByRole("button", { name: "Dopo" }).click();
  await expect(
    statusMessages(page).filter({
      hasText: "Te lo ricordiamo tra una settimana.",
    }),
  ).toBeVisible();
  await shoot(page, "dopo-riuscito.png");
});

test("«Dopo» non più possibile", async ({ page }) => {
  await open(page, { scenario: "compleanni", summary: "off", snooze: "gone" });
  await page.getByRole("button", { name: "Dopo" }).click();
  await expect(
    page.getByText("Questo avviso non si può più rimandare."),
  ).toBeVisible();
  await freeze(page);
  await shoot(page, "dopo-non-possibile.png");
});

test("«Dopo» non riuscito per la rete", async ({ page }) => {
  await open(page, {
    scenario: "compleanni",
    summary: "off",
    snooze: "network",
  });
  await page.getByRole("button", { name: "Dopo" }).click();
  await expect(
    page.getByText("Non siamo riusciti a rimandare l'avviso."),
  ).toBeVisible();
  await freeze(page);
  await shoot(page, "dopo-errore-rete.png");
});
