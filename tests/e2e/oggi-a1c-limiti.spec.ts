import type { Page } from "@playwright/test";
import {
  at,
  busy,
  ev,
  expect,
  failReads,
  h1,
  longDay,
  open,
  READ_EVENTS,
  T,
  test,
} from "../fixtures/oggi";
import {
  asInstalledApp,
  box,
  comeBack,
  gateReads,
  scene,
} from "../fixtures/oggi-a1c";

// Oggi A1c (#1007), the cases of the functional test: the reading after the
// network returns, the other two slow readings of requirement 5, offline with
// no data (requirement 4), the white top in a browser tab and the skeleton of
// each shape (question 5). The network is simulated with
// `context.setOffline` and with routes.

test.use({ locale: "it-IT", timezoneId: "Europe/Rome" });

const SLOW = "Aggiorno… Intanto vedi le cose com'erano alle 15:52.";

const offline = (page: Page) =>
  page.getByRole("status").filter({ hasText: "Senza rete." });
const slow = (page: Page) =>
  page.getByRole("status").filter({ hasText: "Aggiorno…" });
const failed = (page: Page) =>
  page.getByRole("alert").filter({ hasText: "Non riusciamo ad aggiornare" });
const counts = (page: Page) =>
  page.getByRole("list", { name: "Conti di oggi" });

/** Oggi with a reading made at 15:52 and the clock stopped there. */
async function readAt1552(
  page: Page,
  baseURL: string | undefined,
  casa: Parameters<typeof ev>[0],
) {
  await ev(casa, "Marco", { title: "Yoga", from: "18:00", to: "19:00" });
  await open(page, baseURL, casa, "Marco", { lens: "io", pause: false });
  await expect(counts(page)).toBeVisible();
  await page.clock.pauseAt(at(T, "15:52"));
  const read = page.waitForResponse((response) =>
    response.url().includes("/rpc/list_calendar_events"),
  );
  await comeBack(page);
  await read;
  await page.waitForLoadState("networkidle");
}

test("CA-13: tornata la rete la pagina rilegge da sola", async ({
  page,
  baseURL,
  casa,
}) => {
  await readAt1552(page, baseURL, casa);
  await page.context().setOffline(true);
  await expect(offline(page)).toBeVisible();
  // Written while the page has no network: only a new reading can show it.
  await ev(casa, "Marco", { title: "Dentista", from: "20:00", to: "21:00" });
  await expect(page.getByText("Dentista")).toHaveCount(0);
  await page.context().setOffline(false);
  await expect(page.getByText("Dentista").first()).toBeVisible();
  await expect(offline(page)).toHaveCount(0);
});

test("CA-17: anche la rilettura lenta al ritorno della rete dice «Aggiorno…»", async ({
  page,
  baseURL,
  casa,
}) => {
  await readAt1552(page, baseURL, casa);
  await page.context().setOffline(true);
  await expect(offline(page)).toBeVisible();
  const gate = await gateReads(page, READ_EVENTS);
  await page.context().setOffline(false);
  await gate.requested;
  await page.clock.runFor(2100);
  await expect(slow(page)).toHaveText(SLOW);
  await expect(offline(page)).toHaveCount(0);
  gate.release();
  await expect(slow(page)).toHaveClass(/riga-aggiorno--esce/);
  await page.clock.runFor(200);
  await expect(slow(page)).toHaveCount(0);
});

test("CA-17: anche un «Riprova» lento dice «Aggiorno…»", async ({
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
  await expect(slow(page)).toHaveText(SLOW);
  gate.release();
  await expect(slow(page)).toHaveClass(/riga-aggiorno--esce/);
  await page.clock.runFor(200);
  await expect(slow(page)).toHaveCount(0);
  await expect(failed(page)).toHaveCount(0);
});

test("#1007 requisito 4: senza rete e senza dati resta l'errore della giornata, che si riprende da solo", async ({
  page,
  baseURL,
  casa,
}) => {
  await ev(casa, "Marco", { title: "Yoga", from: "18:00", to: "19:00" });
  // The first reading of the events is on its way when the network drops, and
  // then fails: the device already says it has no connection.
  let drop: () => void = () => {};
  const dropped = new Promise<void>((resolve) => {
    drop = resolve;
  });
  let seen: () => void = () => {};
  const requested = new Promise<void>((resolve) => {
    seen = resolve;
  });
  await page.route(READ_EVENTS, async (route) => {
    if (route.request().method() === "OPTIONS") return route.continue();
    seen();
    await dropped;
    await route.abort("internetdisconnected");
  });
  await open(page, baseURL, casa, "Marco", {
    lens: "io",
    pause: false,
    settle: false,
  });
  await requested;
  await page.context().setOffline(true);
  drop();
  const error = page.getByText("Non riusciamo a caricare la giornata").first();
  await expect(error).toBeVisible();
  await expect(
    page
      .getByText(
        "Sembra che manchi la rete. Appena torna, la giornata compare da sola.",
      )
      .first(),
  ).toBeVisible();
  await expect(offline(page)).toHaveCount(0);
  await expect(busy(page)).toHaveCount(0);

  await page.unroute(READ_EVENTS);
  await page.context().setOffline(false);
  await expect(counts(page)).toBeVisible();
  await expect(error).toHaveCount(0);
});

test("CA-8: nella scheda del browser data, saluto e conti stanno in ordine sotto i comandi", async ({
  page,
  baseURL,
  casa,
}, info) => {
  test.skip(info.project.name !== "mobile", "cima del telefono");
  await open(page, baseURL, casa, "Marco", { lens: "io" });
  await expect(page.getByTestId("scena")).toHaveCount(0);
  const header = await box(page.getByTestId("testata"));
  const date = await box(
    page.getByRole("main").getByText(new RegExp(`^${longDay(T)}$`, "i")),
  );
  const greeting = await box(h1(page));
  const list = await box(counts(page));
  expect(date.y).toBeGreaterThanOrEqual(header.y + header.height);
  expect(greeting.y).toBeGreaterThanOrEqual(date.y + date.height);
  expect(list.y).toBeGreaterThanOrEqual(greeting.y + greeting.height);
});

for (const installed of [false, true]) {
  test(`#1007 domanda 5: lo scheletro della prima apertura segue la forma (${installed ? "app installata" : "scheda del browser"})`, async ({
    page,
    baseURL,
    casa,
  }, info) => {
    const gate = await gateReads(page, READ_EVENTS);
    if (installed) await asInstalledApp(page, at(T, "15:52"));
    await open(page, baseURL, casa, "Marco", {
      lens: "io",
      pause: false,
      settle: false,
    });
    await expect(busy(page).first()).toBeVisible();
    const phone = page.locator(".scheletro-oggi");
    const columns = page.locator(".scheletro-oggi__gruppo");
    if (info.project.name === "mobile") {
      await expect(phone).toBeVisible();
      await expect(columns).toHaveCount(0);
    } else {
      await expect(phone).toHaveCount(0);
      await expect(columns.first()).toBeVisible();
    }
    await expect(scene(page)).toHaveCount(
      installed || info.project.name === "desktop" ? 1 : 0,
    );
    gate.release();
  });
}

test("#1007 stato vuoto: una giornata senza impegni, senza rete, mostra lo stesso l'avviso", async ({
  page,
  baseURL,
  casa,
}) => {
  await asInstalledApp(page, at(T, "15:52"));
  await open(page, baseURL, casa, "Marco", { lens: "io" });
  await page.context().setOffline(true);
  await expect(offline(page)).toBeVisible();
  await expect(counts(page)).toBeVisible();
  await expect(failed(page)).toHaveCount(0);
});
