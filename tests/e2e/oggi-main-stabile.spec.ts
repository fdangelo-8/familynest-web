import type { Page } from "@playwright/test";
import {
  busy,
  expect,
  failReads,
  h1,
  READ_EVENTS,
  test,
} from "../fixtures/oggi";
import { asInstalledApp, scene } from "../fixtures/oggi-a1c";

// Oggi has one `main` for all its life (#1174): what the server sends, the
// skeleton, the page and the error are all drawn inside it, so who used «Vai
// al contenuto» while it was loading keeps the focus. Both projects (390 and
// 1280 px).

test.use({ locale: "it-IT", timezoneId: "Europe/Rome" });

type Held = Window & { firstMain?: Element | null };

/**
 * Opens Oggi with the scripts of the app held back: on screen there is what
 * the server sends, not yet taken over by React. The `main` of that moment is
 * kept in the window.
 */
async function openHeld(page: Page) {
  let release: () => void = () => {};
  const gate = new Promise<void>((resolve) => {
    release = resolve;
  });
  await page.route(/\/_next\/static\/.*\.js/, async (route) => {
    await gate;
    await route.continue().catch(() => {});
  });
  await page.goto("/oggi", { waitUntil: "commit" });
  await expect(
    page.locator("main:visible .oggi-pagina__cima-segnaposto"),
  ).toBeAttached();
  // With React streaming a second, hidden <main> may exist for a moment.
  await expect(page.locator("main")).toHaveCount(1);
  // All the HTML read and painted: before that a key press can get lost.
  await expect
    .poll(() => page.evaluate(() => document.readyState))
    .not.toBe("loading");
  await page.evaluate(async () => {
    await new Promise(requestAnimationFrame);
    await new Promise(requestAnimationFrame);
    (window as Held).firstMain = document.querySelector("main");
  });
  return () => release();
}

const sameMain = (page: Page) =>
  page.evaluate(
    () => (window as Held).firstMain === document.querySelector("main"),
  );

async function skipToContent(page: Page) {
  const skip = page.getByRole("link", { name: "Vai al contenuto" });
  await page.keyboard.press("Tab");
  await expect(skip).toBeFocused();
  await page.keyboard.press("Enter");
  await expect(page.locator("main")).toBeFocused();
}

test("#1174: «Vai al contenuto» durante il caricamento, il fuoco resta nel main quando arrivano i dati", async ({
  page,
  baseURL,
  casa,
}) => {
  await casa.signIn(page, baseURL, "Marco");
  const release = await openHeld(page);
  await skipToContent(page);

  release();
  await expect(h1(page)).toBeVisible();
  await expect(page.getByRole("list", { name: "Conti di oggi" })).toBeVisible();
  await expect(busy(page)).toHaveCount(0);
  await expect(page.locator("main")).toBeFocused();
  expect(await sameMain(page)).toBe(true);
});

test("#1174: il main resta lo stesso, con il fuoco, anche se arriva l'errore", async ({
  page,
  baseURL,
  casa,
}) => {
  await casa.signIn(page, baseURL, "Marco");
  await failReads(page, [READ_EVENTS]);
  const release = await openHeld(page);
  await skipToContent(page);

  release();
  await expect(
    page.getByText("Non riusciamo a caricare la giornata").first(),
  ).toBeVisible({ timeout: 20_000 });
  await expect(page.locator("main")).toBeFocused();
  expect(await sameMain(page)).toBe(true);
});

test("#1174: nell'app installata la scena entra nel main che c'è già", async ({
  page,
  baseURL,
  casa,
}, info) => {
  test.skip(info.project.name !== "mobile", "la scena è del telefono");
  await asInstalledApp(page, new Date());
  await casa.signIn(page, baseURL, "Marco");
  const release = await openHeld(page);

  release();
  await expect(scene(page)).toBeVisible({ timeout: 20_000 });
  await expect(busy(page)).toHaveCount(0);
  expect(await sameMain(page)).toBe(true);
});
