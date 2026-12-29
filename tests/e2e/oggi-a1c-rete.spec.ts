import type { Page } from "@playwright/test";
import {
  at,
  busy,
  ev,
  expect,
  expectAccessible,
  failReads,
  h1,
  open,
  READ_EVENTS,
  T,
  test,
} from "../fixtures/oggi";
import {
  CI,
  expectUndone,
  seedHome,
  tickTodo,
  toastOf,
  undoOf,
} from "../fixtures/oggi-a1b";
import {
  asInstalledApp,
  box,
  comeBack,
  gateReads,
  openApp,
  scene,
  scrollTo,
} from "../fixtures/oggi-a1c";
import { openWithStoppedClock, splash } from "../fixtures/splash";

// Oggi A1c (#1007): without a connection, the slow network and the skeleton
// after the splash (CA-13 … CA-18, CA-21 … CA-23, CA-25). The network is
// simulated with `context.setOffline` and with routes. Both projects run these
// tests (390 and 1280 px) unless a test says otherwise.

test.use({ locale: "it-IT", timezoneId: "Europe/Rome" });

// These pages are a browser tab, with no queue: the text of #1199 CA-5.
const OFFLINE =
  "Vedi le cose com'erano alle 15:52; per aggiungere aspetta che torni.";
const SLOW = "Aggiorno… Intanto vedi le cose com'erano alle 15:52.";
// Every read of the reading. To hold the one started by «online», the gate is
// closed while still offline: the first request after `setOffline(false)` can
// still fail in the emulation, the whole reading fails with it and «Non
// riusciamo ad aggiornare» takes the place of «Aggiorno…» (#1085).
const ALL_READS = "**/rest/v1/**";

const offline = (page: Page) =>
  page.getByRole("status").filter({ hasText: "Senza rete." });
const slow = (page: Page) =>
  page.getByRole("status").filter({ hasText: "Aggiorno…" });
const failed = (page: Page) =>
  page.getByRole("alert").filter({ hasText: "Non riusciamo ad aggiornare" });
const counts = (page: Page) =>
  page.getByRole("list", { name: "Conti di oggi" });

/** The reading happens at 15:52, then the clock stops at the next minute. */
async function openAt1552(
  page: Page,
  baseURL: string | undefined,
  casa: Parameters<typeof ev>[0],
) {
  await ev(casa, "Marco", { title: "Yoga", from: "18:00", to: "19:00" });
  await open(page, baseURL, casa, "Marco", { lens: "io", pause: false });
  await expect(counts(page)).toBeVisible();
}

test.describe("senza rete e rete lenta", () => {
  // The clock of `open` starts at 15:50 and runs: the first reading is made
  // then, and `readAt1552` reads again at 15:52.
  async function readAt1552(
    page: Page,
    baseURL: string | undefined,
    casa: Parameters<typeof ev>[0],
  ) {
    await openAt1552(page, baseURL, casa);
    await page.clock.pauseAt(at(T, "15:52"));
    const read = page.waitForResponse((response) =>
      response.url().includes("/rpc/list_calendar_events"),
    );
    await comeBack(page);
    await read;
    // The other reads of the same reading end too.
    await page.waitForLoadState("networkidle");
  }

  test("CA-13: senza rete compare l'avviso sotto i conti e sparisce da solo; nel browser senza promettere la coda (#1199 CA-5)", async ({
    page,
    baseURL,
    casa,
  }, info) => {
    await readAt1552(page, baseURL, casa);
    await page.context().setOffline(true);
    const notice = offline(page);
    await expect(notice).toContainText("Senza rete.");
    await expect(notice).toContainText(OFFLINE);
    await expect(notice).not.toContainText("parte appena torna");
    if (info.project.name === "mobile") {
      await expect(notice).toHaveClass(/avviso--bordato/);
      await expect(notice.getByRole("button")).toHaveCount(0);
      const list = await box(counts(page));
      expect((await box(notice)).y).toBeGreaterThanOrEqual(
        list.y + list.height,
      );
    } else {
      await expect(notice).not.toHaveClass(/avviso--bordato/);
      await expect(
        notice.getByRole("button", { name: "Riprova" }),
      ).toBeVisible();
      await expect(
        page.locator(".oggi-pagina__colonna-giornata > :first-child"),
      ).toContainText("Senza rete.");
    }
    await expect(page.getByText("Yoga").first()).toBeVisible();
    await expect(counts(page)).toBeVisible();
    // Boards rt1-23 and computer/oggi/07: 14/20, no bold lead, two lines.
    await expect(notice).toHaveCSS("font-size", "14px");
    await expect(notice).toHaveCSS("line-height", "20px");
    await expect(notice.locator("b")).toHaveCSS("font-weight", "400");
    if (info.project.name === "mobile") {
      expect((await box(notice)).height).toBeLessThanOrEqual(70);
    }

    await page.context().setOffline(false);
    await expect(notice).toHaveCount(0, { timeout: 5000 });
    await expect(failed(page)).toHaveCount(0);
  });

  test("CA-14: «Riprova» ancora senza rete lascia l'avviso com'è", async ({
    page,
    baseURL,
    casa,
  }, info) => {
    test.skip(info.project.name === "mobile", "«Riprova» c'è solo da computer");
    await readAt1552(page, baseURL, casa);
    await page.context().setOffline(true);
    await offline(page).getByRole("button", { name: "Riprova" }).click();
    await page.clock.runFor(10_000);
    await expect(offline(page)).toContainText(OFFLINE);
    await expect(failed(page)).toHaveCount(0);
  });

  test("CA-15: senza rete c'è solo quell'avviso, anche dopo un aggiornamento fallito", async ({
    page,
    baseURL,
    casa,
  }) => {
    await readAt1552(page, baseURL, casa);
    await failReads(page, [READ_EVENTS]);
    await comeBack(page);
    await expect(failed(page)).toBeVisible();
    await page.context().setOffline(true);
    await expect(offline(page)).toBeVisible();
    await expect(failed(page)).toHaveCount(0);
  });

  test("CA-16: una spunta annullata senza rete resta annullata quando la rete torna", async ({
    page,
    baseURL,
    casa,
  }) => {
    await seedHome(casa);
    await open(page, baseURL, casa, "Marco", { lens: "io" });
    await expect(tickTodo(page)).toBeVisible();
    await page.context().setOffline(true);
    await expect(offline(page)).toBeVisible();
    await tickTodo(page).click();
    await expect(toastOf(page, "Fatto:")).toContainText(CI);
    await undoOf(page, "Fatto:").click();
    await page.context().setOffline(false);
    await expect(offline(page)).toHaveCount(0);
    await page.clock.runFor(3000);
    // Null now and still null on further readings: no late write.
    await expectUndone(casa);
  });

  test("CA-17: una rilettura di più di 2 s dice «Aggiorno…», e sparisce con i dati", async ({
    page,
    baseURL,
    casa,
  }) => {
    await readAt1552(page, baseURL, casa);
    const gate = await gateReads(page, READ_EVENTS);
    await comeBack(page);
    await gate.requested;
    await page.clock.runFor(1900);
    await expect(slow(page)).toHaveCount(0);
    await page.clock.runFor(200);
    await expect(slow(page)).toHaveText(SLOW);
    const list = await box(counts(page));
    expect((await box(slow(page))).y).toBeGreaterThanOrEqual(
      list.y + list.height,
    );
    await expect(page.getByText("Yoga").first()).toBeVisible();
    gate.release();
    await expect(slow(page)).toHaveClass(/riga-aggiorno--esce/);
    await page.clock.runFor(200);
    await expect(slow(page)).toHaveCount(0);
  });

  test("CA-17: se la rilettura lenta fallisce, resta l'avviso di aggiornamento", async ({
    page,
    baseURL,
    casa,
  }) => {
    await readAt1552(page, baseURL, casa);
    const gate = await gateReads(page, READ_EVENTS);
    await comeBack(page);
    await gate.requested;
    await page.clock.runFor(2100);
    await expect(slow(page)).toBeVisible();
    gate.release(500);
    await expect(failed(page)).toContainText(
      "Non riusciamo ad aggiornare. Vedi le cose com'erano alle 15:52.",
    );
    await page.clock.runFor(200);
    await expect(slow(page)).toHaveCount(0);
  });

  test("#1007: con «Non riusciamo ad aggiornare» a schermo un «Riprova» lento non dice «Aggiorno…»", async ({
    page,
    baseURL,
    casa,
  }) => {
    await readAt1552(page, baseURL, casa);
    const reads = await failReads(page, [READ_EVENTS]);
    await comeBack(page);
    await expect(failed(page)).toBeVisible();
    reads.recover();
    // The last route wins: from here the reading is held back.
    const gate = await gateReads(page, READ_EVENTS);
    await failed(page).getByRole("button", { name: "Riprova" }).click();
    await gate.requested;
    await page.clock.runFor(2100);
    await expect(failed(page)).toBeVisible();
    await expect(page.getByText(/Aggiorno…/)).toHaveCount(0);
    gate.release();
    await expect(failed(page)).toHaveCount(0);
  });

  test("CA-18: alla prima apertura c'è lo scheletro e niente «Aggiorno…»", async ({
    page,
    baseURL,
    casa,
  }) => {
    const gate = await gateReads(page, READ_EVENTS);
    await open(page, baseURL, casa, "Marco", { lens: "io", settle: false });
    await page.clock.runFor(3100);
    await expect(busy(page).first()).toBeVisible();
    await expect(page.getByText(/Aggiorno…/)).toHaveCount(0);
    gate.release();
  });

  test("CA-23: niente di nuovo resta salvato nel browser", async ({
    page,
    baseURL,
    casa,
  }) => {
    await ev(casa, "Marco", { title: "Yoga", from: "18:00", to: "19:00" });
    await asInstalledApp(page, at(T, "15:52"));
    await casa.signIn(page, baseURL, "Marco");
    const keys = async () => ({
      ...(await page.evaluate(() => ({
        local: Object.keys(localStorage)
          .filter((key) => !key.startsWith("fn-splash"))
          .sort(),
        session: Object.keys(sessionStorage)
          .filter((key) => !key.startsWith("fn-splash"))
          .sort(),
      }))),
      cookies: (await page.context().cookies()).map((c) => c.name).sort(),
    });
    await page.goto("/profilo");
    await expect(h1(page)).toBeVisible();
    const before = await keys();

    await page.goto("/oggi");
    await expect(counts(page)).toBeVisible();
    await page.context().setOffline(true);
    await expect(offline(page)).toBeVisible();
    const gate = await gateReads(page, ALL_READS);
    await page.context().setOffline(false);
    await expect(offline(page)).toHaveCount(0);
    await expect(slow(page)).toBeVisible({ timeout: 10_000 });
    gate.release();
    await expect(slow(page)).toHaveCount(0);
    expect(await keys()).toEqual(before);
  });
});

test("CA-22: senza rete un altro Nest non vede niente del Nest A", async ({
  page,
  baseURL,
  casa,
  bianchi,
}, info) => {
  test.skip(info.project.name !== "mobile", "app installata sul telefono");
  const secret = await ev(casa, "Marco", {
    title: "Segreto del Nest A",
    from: "18:00",
    to: "19:00",
  });
  const bodies: string[] = [];
  page.on("response", (response) => {
    void response
      .text()
      .then((text) => bodies.push(text))
      .catch(() => {});
  });
  await openApp(page, baseURL, bianchi, "Paolo");
  await page.context().setOffline(true);
  await expect(offline(page)).toBeVisible();
  await expect(scene(page)).toBeVisible();
  const seen = `${await page.content()}\n${bodies.join("\n")}`;
  for (const text of [
    "Segreto del Nest A",
    secret,
    casa.householdId,
    casa.name,
    ...Object.values(casa.members),
  ]) {
    expect(seen).not.toContain(text);
  }
});

for (const colorScheme of ["light", "dark"] as const) {
  test(`CA-21: nessuna violazione di accessibilità (${colorScheme})`, async ({
    page,
    baseURL,
    casa,
  }, info) => {
    test.slow();
    await page.emulateMedia({ colorScheme });
    for (let hour = 16; hour < 22; hour++) {
      await ev(casa, "Marco", {
        title: `Impegno ${hour}`,
        from: `${hour}:00`,
        to: `${hour}:30`,
      });
    }
    await openApp(page, baseURL, casa);
    // Going offline before the first reading is over gives the error page.
    await expect(counts(page)).toBeVisible();
    await expectAccessible(page, "cima sulla scena");
    if (info.project.name === "mobile") {
      await scrollTo(page, 200);
      await expect(page.getByTestId("testata-raccolta")).toBeVisible();
      await expectAccessible(page, "barra raccolta");
      await scrollTo(page, 0);
    }
    await page.context().setOffline(true);
    await expect(offline(page)).toBeVisible();
    await expectAccessible(page, "senza rete");
    const gate = await gateReads(page, ALL_READS);
    await page.context().setOffline(false);
    await expect(slow(page)).toBeVisible({ timeout: 10_000 });
    await expectAccessible(page, "rete lenta");
    gate.release();
  });
}

for (const motion of ["no-preference", "reduce"] as const) {
  test(`CA-25: dopo lo splash c'è lo scheletro sotto la scena, poi i conti (${motion})`, async ({
    page,
    baseURL,
    casa,
  }, info) => {
    test.skip(info.project.name !== "mobile", "app installata sul telefono");
    await page.emulateMedia({ reducedMotion: motion });
    await ev(casa, "Marco", { title: "Yoga", from: "18:00", to: "19:00" });
    const now = at(T, "15:52");
    await asInstalledApp(page, now);
    await casa.signIn(page, baseURL, "Marco");
    const gate = await gateReads(page, READ_EVENTS);
    await openWithStoppedClock(page, "/oggi", now);
    await page.clock.runFor(1400);
    await expect(splash(page)).toHaveCount(0);
    const skeleton = page.locator(".scheletro-oggi");
    await expect(skeleton).toHaveAttribute("aria-busy", "true");
    await expect(skeleton).toContainText("Caricamento in corso");
    // Under the scene: at most the 24 px of the sheet that rises over it.
    const picture = await box(scene(page));
    expect((await box(skeleton)).y).toBeGreaterThanOrEqual(
      picture.y + picture.height - 25,
    );
    await expect(page.getByText(/Aggiorno…/)).toHaveCount(0);
    if (motion === "reduce") {
      expect(
        await skeleton.evaluate(
          (node) => node.getAnimations({ subtree: true }).length,
        ),
      ).toBe(0);
    }
    await page.clock.resume();
    gate.release();
    await expect(skeleton).toHaveCount(0);
    await expect(
      counts(page).getByRole("link", { name: "2 impegni" }),
    ).toBeVisible();
    if (motion === "no-preference") {
      expect(
        await counts(page).evaluate((list) =>
          list.parentElement
            ?.getAnimations()
            .map((a) => (a as CSSAnimation).animationName),
        ),
      ).toEqual(["entra-dissolvenza"]);
    }
  });
}
