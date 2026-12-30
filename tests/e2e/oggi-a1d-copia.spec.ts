import type { Page } from "@playwright/test";
import { isMobileProject, romeInstant } from "../fixtures/casa";
import {
  CREATE_EVENT,
  queuedEvent,
  readDeposit,
  seedDeposit,
  storedCopy,
} from "../fixtures/device-data";
import {
  failReads,
  holdReads,
  READ_EVENTS,
  READ_TODOS,
} from "../fixtures/oggi";
import {
  checkedAtOf,
  doneAtOf,
  setLayout,
  tickShopping,
  tickTodo,
  tile,
} from "../fixtures/oggi-a1b";
import { asInstalledApp, comeBack } from "../fixtures/oggi-a1c";
import {
  at,
  busy,
  copyOf,
  copySaved,
  countLink,
  day,
  dayRegion,
  expect,
  HIDDEN,
  loaded,
  NOW,
  offlineNotice,
  openInstalled,
  slowNotice,
  splash,
  stored,
  test,
  W,
} from "../fixtures/oggi-a1d";

// Oggi A1d (#1008), with the network of the page: when the copy of the day is
// written and how it is shown while the reading is slow or failing. The page
// «Senza rete» is in `oggi-a1d-senza-rete.spec.ts`.

test.use({ locale: "it-IT", timezoneId: "Europe/Rome" });

const titlesOf = (rows: { title: string }[]) => rows.map((row) => row.title);
const EARLY = at("08:10");

/** A copy of 08:10, then the clock goes to 15:52 with the reading held. */
async function reopenOnCopy(
  page: Page,
  before: () => Promise<void> = async () => {},
) {
  await before();
  await page.clock.setSystemTime(NOW);
  const gate = await holdReads(page, READ_EVENTS);
  await page.goto("/oggi");
  await expect(splash(page)).toHaveCount(0);
  return gate;
}

test.describe("scrivere la copia", () => {
  test("CA-1: dopo una lettura riuscita la voce porta l'utente e i conti delle due lenti, senza i riservati", async ({
    page,
    baseURL,
    nido,
  }) => {
    await openInstalled(page, baseURL, nido);
    const copy = await copySaved(page);
    expect((await stored(page))!.userId).toBe(nido.users.Marco!.id);
    expect(copy.version).toBe(1);
    expect(copy.dayKey).toBe(W);
    expect(copy.householdId).toBe(nido.householdId);
    expect(copy.meId).toBe(nido.members.Marco);
    expect(Date.parse(copy.expiresAt)).toBe(
      romeInstant(day(1), 0, 0).getTime(),
    );
    expect(copy.lenses.io.counts).toEqual({
      events: 2,
      todos: 2,
      shopping: 6,
    });
    expect(copy.lenses.nest.counts).toEqual({
      events: 3,
      todos: 2,
      shopping: 6,
    });
    expect(copy.lenses.io.dayTitle).toBe("restano 2 impegni");
    expect(
      copy.lenses.nest.day.filter((row) => row.kind === "masked"),
    ).toContainEqual(
      expect.objectContaining({
        title: "Laura ha un impegno",
        eventId: null,
      }),
    );
    expect(copy.people).toContainEqual(
      expect.objectContaining({ id: nido.members.Marco, name: "Marco" }),
    );
    for (const title of HIDDEN) {
      expect(JSON.stringify(copy)).not.toContain(title);
    }
  });

  test("CA-2: i riquadri, «Domani» e le persone sono quelli a schermo", async ({
    page,
    baseURL,
    nido,
  }) => {
    await openInstalled(page, baseURL, nido);
    const copy = await copySaved(page);
    const tiles = copy.lenses.io.tiles;
    expect(tiles.map((entry) => [entry.key, entry.size])).toEqual([
      ["todos", "expanded"],
      ["shopping", "expanded"],
      ["deadlines", "expanded"],
    ]);
    const [todos, shopping, deadlines] = tiles;
    expect(todos!.count).toBe(2);
    expect(titlesOf(todos!.rows)).toEqual([
      "Chiamare l'idraulico",
      "Comprare il regalo per la maestra",
    ]);
    expect(todos!.rows[0]!.line).toBe("Entro venerdì");
    expect(shopping!.count).toBe(6);
    expect(shopping!.rows).toHaveLength(3);
    expect(deadlines!.count).toBe(3);
    expect(deadlines!.rows).toHaveLength(2);
    expect(titlesOf(copy.lenses.io.tomorrow)).toEqual([
      "Scuola",
      "Calcio Tommaso",
    ]);
    expect(copy.people.map((person) => person.name)).not.toContain("Miele");
  });

  test("CA-3: «Spesa» spenta e «Scadenze» solo il conto in Personalizza", async ({
    page,
    baseURL,
    nido,
  }) => {
    await setLayout(nido, "Marco", [
      // The database wants «La giornata» first, always.
      { tile: "day", size: "expanded" },
      { tile: "my_things", size: "expanded" },
      { tile: "deadlines", size: "count_only" },
    ]);
    await openInstalled(page, baseURL, nido);
    const { tiles } = (await copySaved(page)).lenses.io;
    expect(tiles.map((entry) => entry.key)).toEqual(["todos", "deadlines"]);
    expect(tiles[1]).toMatchObject({ size: "count", rows: [] });
  });

  test("CA-4: la copia nuova ha solo ciò che il server dà adesso, senza le spunte in attesa", async ({
    page,
    context,
    baseURL,
    nido,
  }) => {
    let offline = false;
    // The check of the page never reaches the server: it waits.
    await page.route("**/rest/v1/shopping_items*", async (route) => {
      if (route.request().method() !== "PATCH") return route.fallback();
      if (offline) await route.abort("internetdisconnected");
    });
    await openInstalled(page, baseURL, nido);
    const before = await copySaved(page);
    expect(titlesOf(before.lenses.nest.day)).toContain("Cena di lavoro");

    offline = true;
    await context.setOffline(true);
    await tickShopping(page, "Pane integrale").click();
    await expect(countLink(page, "5 in spesa")).toBeVisible();

    const busied = await nido.users
      .Laura!.admin.from("events")
      .update({ visibility: "busy" })
      .eq("household_id", nido.householdId)
      .eq("title", "Cena di lavoro");
    expect(busied.error).toBeNull();
    const removed = await nido.users
      .Marco!.admin.from("events")
      .delete()
      .eq("household_id", nido.householdId)
      .eq("title", "Palestra");
    expect(removed.error).toBeNull();

    offline = false;
    await context.setOffline(false);
    await expect
      .poll(
        async () => JSON.stringify(await copyOf(page)).includes("Palestra"),
        { timeout: 20_000 },
      )
      .toBe(false);
    const after = await copyOf(page);
    expect(after.lenses.nest.day).toContainEqual(
      expect.objectContaining({
        kind: "masked",
        title: "Laura ha un impegno",
        startsAt: expect.stringContaining(
          at("19:30").toISOString().slice(0, 16),
        ) as unknown as string,
      }),
    );
    expect(JSON.stringify(after)).not.toContain("Cena di lavoro");
    expect(after.lenses.io.counts.shopping).toBe(6);
    expect(
      titlesOf(
        after.lenses.io.tiles.find((entry) => entry.key === "shopping")!.rows,
      ),
    ).toContain("Pane integrale");
    expect(await checkedAtOf(nido, "Pane integrale")).toBeNull();
  });

  test("CA-5: una lettura fallita non tocca la copia e l'avviso dice l'ora della copia", async ({
    page,
    baseURL,
    nido,
  }) => {
    await openInstalled(page, baseURL, nido);
    const before = await copySaved(page);
    await failReads(page, [READ_EVENTS]);
    await page.clock.fastForward("38:00");
    await comeBack(page);
    await expect(
      page.getByText(
        "Non riusciamo ad aggiornare. Vedi le cose com'erano alle 15:52.",
      ),
    ).toBeVisible();
    expect(await copyOf(page)).toEqual(before);
  });

  test("CA-6: l'aggiornamento della sola spesa in tempo reale non scrive; la rilettura intera sì", async ({
    page,
    baseURL,
    nido,
  }) => {
    let connected = false;
    page.on("websocket", (socket) =>
      socket.on("framereceived", ({ payload }) => {
        if (String(payload).includes("Subscribed to PostgreSQL")) {
          connected = true;
        }
      }),
    );
    await openInstalled(page, baseURL, nido);
    await expect.poll(() => connected, { timeout: 20_000 }).toBe(true);
    const before = await copySaved(page);
    await expect(tickShopping(page, "Pane integrale")).toBeVisible();

    const taken = await nido.users
      .Laura!.client.from("shopping_items")
      .update({ checked_at: new Date(Date.now() + 2000).toISOString() })
      .eq("household_id", nido.householdId)
      .eq("name", "Pane integrale");
    expect(taken.error).toBeNull();
    await expect(tickShopping(page, "Pane integrale")).toHaveCount(0, {
      timeout: 15_000,
    });
    await expect(countLink(page, "5 in spesa")).toBeVisible();
    expect(await copyOf(page)).toEqual(before);

    await comeBack(page);
    await expect
      .poll(async () => (await copyOf(page)).lenses.io.counts.shopping, {
        timeout: 20_000,
      })
      .toBe(5);
  });

  test("CA-22: le voci in coda si vedono a schermo ma non entrano nella copia", async ({
    page,
    baseURL,
    nido,
  }) => {
    // The sending is held for the whole test.
    await page.route(CREATE_EVENT, () => {});
    await openInstalled(page, baseURL, nido);
    const before = await copySaved(page);
    const entry = queuedEvent({
      householdId: nido.householdId,
      meId: nido.members.Marco!,
      createdAt: NOW,
    });
    entry.params.p_starts_at = at("16:00").toISOString();
    entry.params.p_ends_at = at("16:30").toISOString();
    await seedDeposit(page, { queue: [entry] });
    await page.reload();
    await loaded(page);
    await expect(dayRegion(page)).toContainText("Dentista Tommaso");
    const after = await copySaved(
      page,
      new Date(Date.parse(before.savedAt) + 1),
    );
    expect((await readDeposit(page)).queue).toHaveLength(1);
    expect(JSON.stringify(after)).not.toContain("Dentista Tommaso");
    expect(JSON.stringify(after)).not.toContain("pendingId");
    expect(after.lenses.io.counts.events).toBe(before.lenses.io.counts.events);
  });

  for (const where of ["nella scheda del browser", "sul telefono condiviso"]) {
    test(`CA-14: ${where} Oggi non scrive la copia`, async ({
      page,
      context,
      baseURL,
      nido,
    }) => {
      await page.clock.install({ time: NOW });
      await nido.signIn(page, baseURL, "Marco");
      if (where === "sul telefono condiviso") {
        await asInstalledApp(page, NOW);
        await context.addCookies([
          { name: "fn-telefono-condiviso", value: "1", url: baseURL! },
        ]);
      }
      await page.goto("/oggi");
      await loaded(page);
      // A second whole reading: the first one had all the time to write.
      const second = page.waitForResponse(
        (response) =>
          response.url().includes("/rest/v1/rpc/list_calendar_events") &&
          response.request().method() === "POST",
      );
      await comeBack(page);
      await second;
      await expect(countLink(page, "6 in spesa")).toBeVisible();
      expect(await stored(page)).toBeNull();
    });
  }
});

test.describe("mostrare la copia con la rete", () => {
  test("CA-8: la copia si vede subito, «Aggiorno…» finché la lettura non arriva", async ({
    page,
    baseURL,
    nido,
  }) => {
    await openInstalled(page, baseURL, nido, EARLY);
    await copySaved(page);
    const gate = await reopenOnCopy(page);
    await expect(dayRegion(page)).toContainText("Nuoto Sofia");
    await expect(busy(page)).toHaveCount(0);
    await expect(slowNotice(page)).toContainText(
      // The app writes the hour without a leading zero (`formatTime`).
      "Aggiorno… Intanto vedi le cose com'erano alle 8:10.",
    );
    gate.release();
    await expect(slowNotice(page)).toHaveCount(0);
    const fresh = await copySaved(page, NOW);
    expect(
      new Intl.DateTimeFormat("it-IT", {
        timeZone: "Europe/Rome",
        hour: "2-digit",
        minute: "2-digit",
      }).format(new Date(fresh.savedAt)),
    ).toBe("15:52");
  });

  test("CA-10: la lettura nuova sostituisce il riquadro della copia senza ricaricare", async ({
    page,
    baseURL,
    nido,
  }) => {
    await openInstalled(page, baseURL, nido, EARLY);
    await copySaved(page);
    const gate = await reopenOnCopy(page, async () => {
      const removed = await nido.users
        .Marco!.admin.from("shopping_items")
        .delete()
        .eq("household_id", nido.householdId)
        .in("name", ["Detersivo", "Caffè"]);
      expect(removed.error).toBeNull();
    });
    await expect(tile(page, "Spesa")).toContainText("Altre 3 cose");
    await expect(countLink(page, "6 in spesa")).toBeVisible();
    await page.evaluate(() => Object.assign(window, { sameDocument: true }));
    gate.release();
    await expect(countLink(page, "4 in spesa")).toBeVisible();
    await expect(tile(page, "Spesa")).toContainText("Un'altra cosa");
    await expect(tile(page, "Spesa").getByText("4").first()).toBeVisible();
    expect(await page.evaluate(() => "sameDocument" in window)).toBe(true);
  });

  test("CA-12: senza copia c'è lo scheletro, senza «Aggiorno…»", async ({
    page,
    baseURL,
    nido,
  }) => {
    await asInstalledApp(page, NOW);
    await page.clock.install({ time: NOW });
    await nido.signIn(page, baseURL, "Marco");
    await holdReads(page, READ_EVENTS);
    await page.goto("/oggi");
    await expect(splash(page)).toHaveCount(0);
    await expect(busy(page).first()).toBeVisible();
    await page.clock.fastForward(3000);
    await expect(busy(page).first()).toBeVisible();
    await expect(page.getByText("Aggiorno…")).toHaveCount(0);
    expect(await stored(page)).toBeNull();
  });

  test("CA-19: la rete cade con la copia a schermo, la spunta parte al ritorno", async ({
    page,
    context,
    baseURL,
    nido,
  }) => {
    await openInstalled(page, baseURL, nido, EARLY);
    await copySaved(page);
    await page.clock.setSystemTime(NOW);
    let drop: () => void = () => {};
    const gate = new Promise<void>((resolve) => {
      drop = resolve;
    });
    await page.route(READ_EVENTS, async (route) => {
      if (route.request().method() === "OPTIONS") return route.continue();
      await gate;
      await route.abort("internetdisconnected");
    });
    await page.goto("/oggi");
    await expect(splash(page)).toHaveCount(0);
    await expect(tickTodo(page)).toBeVisible();

    await context.setOffline(true);
    drop();
    await expect(offlineNotice(page)).toContainText("alle 8:10;");
    await tickTodo(page).click();
    await expect(tickTodo(page)).toBeChecked();
    await expect(countLink(page, "1 da fare")).toBeVisible();
    expect(await doneAtOf(nido)).toBeNull();

    await page.unroute(READ_EVENTS);
    await context.setOffline(false);
    await expect.poll(() => doneAtOf(nido), { timeout: 5000 }).not.toBeNull();
    await expect(offlineNotice(page)).toHaveCount(0);
    await expect
      .poll(async () => (await copyOf(page)).lenses.io.counts.todos, {
        timeout: 20_000,
      })
      .toBe(1);
  });
});

test.describe("la copia di qualcun altro non si vede mai", () => {
  const OTHER = "Impegno di un altro";
  const OTHER_ID = "22222222-2222-4222-8222-222222222222";

  for (const whose of ["mia", "altro Nest", "altra persona", "altro utente"]) {
    test(`CA-16: Oggi con la lettura ferma, copia ${whose}`, async ({
      page,
      baseURL,
      nido,
    }) => {
      await openInstalled(page, baseURL, nido);
      const copy = await copySaved(page);
      for (const lens of Object.values(copy.lenses)) {
        lens.day.forEach((row) => (row.title = OTHER));
      }
      if (whose === "altro Nest") copy.householdId = OTHER_ID;
      if (whose === "altra persona") copy.meId = OTHER_ID;
      const owner = whose === "altro utente" ? OTHER_ID : nido.users.Marco!.id;
      await seedDeposit(page, { snapshot: storedCopy(owner, copy) });
      await holdReads(page, READ_EVENTS);
      await page.goto("/oggi");
      await expect(splash(page)).toHaveCount(0);
      if (whose === "mia") {
        // The control: the tampered copy of the right person does show.
        await expect(dayRegion(page).getByText(OTHER).first()).toBeVisible();
        return;
      }
      await expect.poll(() => stored(page)).toBeNull();
      await expect(busy(page).first()).toBeVisible();
      await expect(page.getByText(OTHER)).toHaveCount(0);
    });
  }

  test("CA-16: se il dispositivo si cancella durante la prima lettura, la copia sparisce anche dallo schermo", async ({
    page,
    baseURL,
    nido,
  }) => {
    await openInstalled(page, baseURL, nido, EARLY);
    await copySaved(page);
    let refuseNow: () => void = () => {};
    const gate = new Promise<void>((resolve) => {
      refuseNow = resolve;
    });
    await page.route(READ_TODOS, async (route) => {
      if (route.request().method() === "OPTIONS") return route.continue();
      await gate;
      await route.fulfill({
        status: 403,
        contentType: "application/json",
        headers: { "access-control-allow-origin": "*" },
        body: JSON.stringify({ code: "42501", message: "fake" }),
      });
    });
    await reopenOnCopy(page);
    await expect(dayRegion(page)).toContainText("Nuoto Sofia");
    refuseNow();
    await expect.poll(() => stored(page)).toBeNull();
    await expect(page.getByText("Nuoto Sofia")).toHaveCount(0);
  });

  test("CA-17: axe su Oggi con la copia e la lettura ferma", async ({
    page,
    baseURL,
    nido,
  }) => {
    test.skip(!isMobileProject(), "una volta: la larghezza è del telefono");
    await openInstalled(page, baseURL, nido, EARLY);
    await copySaved(page);
    await reopenOnCopy(page);
    await expect(slowNotice(page)).toBeVisible();
    const { axeProblems } = await import("../fixtures/oggi");
    expect(await axeProblems(page)).toEqual([]);
  });
});
