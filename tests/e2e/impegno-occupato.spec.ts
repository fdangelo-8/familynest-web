import type { Page } from "@playwright/test";
import { addDays, expect, test, type CasaNest } from "../fixtures/casa";
import {
  ALL_DAY_MANY_SMALL,
  ALL_DAY_SMALL,
  allDayManyText,
  allDayText,
  CALL_SECRETS,
  expectNowhere,
  make,
  makeCall,
  MASKED_RPC,
  MONDAY,
  SMALL,
  SPECS,
  THURSDAY,
  timedText,
  TUESDAY,
  watchAnswers,
  withNest,
} from "../fixtures/impegno-occupato";

// «Occupato» (#1072): what A3 says of an event of another adult that the
// reader may not see in full. CA-1 – CA-19; the panel (CA-20 – CA-24) is in
// `oggi-pannello-criteri.spec.ts`, axe and focus (CA-25) in
// `tests/a11y/impegno-occupato.spec.ts`.

test.use({
  locale: "it-IT",
  timezoneId: "Europe/Rome",
  viewport: { width: 390, height: 844 },
});
test.describe.configure({ timeout: 90_000 });

test.beforeEach(({}, info) => {
  test.skip(info.project.name !== "desktop", "le finestre sono nei test");
});

const GONE = "Questo impegno non c'è più";

const view = (page: Page) => page.getByTestId("impegno-occupato-pagina");
const heading = (page: Page, name: string) =>
  page.getByRole("heading", { level: 1, name, exact: true });
const path = (id: string, day?: string) =>
  `/impegni/${id}${day ? `?giorno=${day}` : ""}`;

async function openAs(
  page: Page,
  baseURL: string | undefined,
  nest: CasaNest,
  who: string,
  address: string,
) {
  await nest.signIn(page, baseURL, who);
  await page.goto(address);
}

async function expectOccupied(page: Page, text: string, small = SMALL) {
  await expect(heading(page, "Occupato · Marco")).toBeVisible({
    timeout: 20_000,
  });
  await expect(view(page).locator(".impegno-occupato__testo")).toHaveText(text);
  await expect(view(page).locator(".impegno-occupato__nota")).toHaveText(small);
}

async function expectGone(page: Page) {
  await expect(page.getByRole("heading", { name: GONE })).toBeVisible({
    timeout: 20_000,
  });
  await expect(view(page)).toHaveCount(0);
}

const gotIt = (page: Page) => page.getByRole("link", { name: "Ho capito" });

const CALL_TEXT = timedText(THURSDAY, "16:00", "17:00");

test("CA-1 e CA-2: solo orario e nome, senza azioni; «Ho capito» porta al Giorno", async ({
  page,
  baseURL,
}) => {
  await withNest(async (nest) => {
    const call = await makeCall(nest);
    await openAs(page, baseURL, nest, "Laura", path(call, THURSDAY));
    await expectOccupied(page, CALL_TEXT);
    for (const name of ["Modifica", "Elimina l'impegno"]) {
      await expect(page.getByRole("button", { name })).toHaveCount(0);
    }
    for (const name of ["Chi porta e chi riprende", "Dettagli"]) {
      await expect(page.getByRole("heading", { name })).toHaveCount(0);
    }
    await gotIt(page).click();
    await expect(page).toHaveURL(
      new RegExp(`/calendario/giorno\\?giorno=${THURSDAY}$`),
      { timeout: 20_000 },
    );
  });
});

test("CA-3 e CA-4: al browser non arrivano titolo, luogo, note né persone", async ({
  page,
  baseURL,
}) => {
  await withNest(async (nest) => {
    const call = await makeCall(nest);
    await nest.signIn(page, baseURL, "Laura");
    const answers = watchAnswers(page);
    const full = page.waitForResponse((r) =>
      r.url().includes("/rpc/get_event_occurrence"),
    );
    const masked = page.waitForResponse((r) =>
      r.url().includes("/rpc/get_masked_event_occurrence"),
    );
    await page.goto(path(call, THURSDAY));
    await expectOccupied(page, CALL_TEXT);

    expect(await (await full).json()).toEqual([]);
    const rows = (await (await masked).json()) as Record<string, unknown>[];
    expect(rows).toHaveLength(1);
    expect(Object.keys(rows[0]!).sort()).toEqual([
      "author_name",
      "ends_at",
      "is_masked",
      "starts_at",
    ]);
    await expectNowhere(page, answers, CALL_SECRETS);
    expect(await page.title()).not.toContain("Call");

    await expect(view(page)).not.toContainText("Sofia");
    await expect(view(page).locator(".avatar, .pallino")).toHaveCount(0);
  });
});

test("CA-5 e CA-19: senza `giorno`, e sul computer nella colonna centrata", async ({
  page,
  baseURL,
}) => {
  await withNest(async (nest) => {
    const call = await makeCall(nest);
    await page.setViewportSize({ width: 1280, height: 800 });
    await openAs(page, baseURL, nest, "Laura", path(call));
    await expectOccupied(page, CALL_TEXT);
    await expect(page.getByTestId("impegno-pannello")).toHaveCount(0);
    // The column of 720 px sits in the middle of what the sidebar leaves free.
    const side = page.locator(".barra-laterale");
    await expect(side).toBeVisible();
    await expect
      .poll(async () => {
        const bar = (await side.boundingBox())!;
        const box = (await view(page).boundingBox())!;
        const width = await page.evaluate(
          () => document.documentElement.clientWidth,
        );
        const before = box.x - (bar.x + bar.width);
        const after = width - (box.x + box.width);
        return {
          width: Math.round(box.width),
          centred: before > 0 && Math.abs(before - after) <= 1,
        };
      })
      .toEqual({ width: 720, centred: true });
  });
});

test("CA-6 e CA-7: una volta di una serie, e i giorni che non sono una volta", async ({
  page,
  baseURL,
}) => {
  await withNest(async (nest) => {
    const run = await make(nest, "Marco", {
      title: "Corsa",
      day: TUESDAY,
      from: "07:00",
      to: "08:00",
      until: addDays(TUESDAY, 28),
    });
    const marco = nest.users["Marco"]!;
    const { error } = await marco.client.rpc("delete_event_occurrence", {
      p_event_id: run,
      p_day: addDays(TUESDAY, 7),
      p_scope: "this",
    });
    expect(error).toBeNull();

    const third = addDays(TUESDAY, 14);
    await openAs(page, baseURL, nest, "Laura", path(run, third));
    // Hours as everywhere in the app (`formatTime`): «7:00», not «07:00».
    await expectOccupied(page, timedText(third, "7:00", "8:00"));
    await expect(page.getByRole("main")).not.toContainText("Ogni");
    await expect(page.getByRole("main")).not.toContainText("Si ripete");

    for (const day of [addDays(TUESDAY, 7), addDays(TUESDAY, 8)]) {
      await page.goto(path(run, day));
      await expectGone(page);
    }
  });
});

test("CA-8 e CA-9: un `private` e un impegno eliminato «non ci sono più»", async ({
  page,
  baseURL,
}) => {
  await withNest(async (nest) => {
    const gift = await make(nest, "Marco", {
      title: "Regalo per Laura",
      day: addDays(MONDAY, 4),
      from: "12:00",
      to: "13:00",
      visibility: "private",
    });
    const call = await makeCall(nest);
    await nest.signIn(page, baseURL, "Laura");
    const answers = watchAnswers(page);
    await page.goto(path(gift, addDays(MONDAY, 4)));
    await expectGone(page);
    await expectNowhere(page, answers, ["Regalo per Laura"]);

    const { error } = await nest.users["Marco"]!.client.rpc(
      "delete_event_occurrence",
      { p_event_id: call, p_day: THURSDAY, p_scope: "this" },
    );
    expect(error).toBeNull();
    await page.goto(path(call, THURSDAY));
    await expectGone(page);
  });
});

/** Takes a member off the Nest, as removing or leaving does to its rows. */
async function removeMember(nest: CasaNest, name: string) {
  const { error } = await nest.users["Marco"]!.admin.from("household_members")
    .delete()
    .eq("id", nest.members[name]!);
  expect(error).toBeNull();
}

test("CA-10: l'autore tolto dal Nest non lascia un «occupato»", async ({
  page,
  baseURL,
}) => {
  await withNest(
    async (nest) => {
      const id = await make(nest, "Zio", {
        title: "Turno",
        day: THURSDAY,
        from: "10:00",
        to: "11:00",
      });
      await removeMember(nest, "Zio");
      await openAs(page, baseURL, nest, "Laura", path(id, THURSDAY));
      await expectGone(page);
    },
    [...SPECS, { name: "Zio", kind: "adult", color: "lampone", account: true }],
  );
});

test("CA-12: chi è uscito dal Nest, e ne ha un altro, non vede niente", async ({
  page,
  baseURL,
}) => {
  await withNest(async (nest) => {
    const call = await makeCall(nest);
    await removeMember(nest, "Laura");
    const { error } = await nest.users["Laura"]!.client.rpc(
      "create_household",
      {
        name: "Casa di Laura",
        household_type: "family_with_children",
        member_name: "Laura",
        color: "glicine",
      },
    );
    expect(error).toBeNull();
    await openAs(page, baseURL, nest, "Laura", path(call, THURSDAY));
    await expectGone(page);
  });
});

test("CA-11: da un altro Nest «non c'è più», senza nomi né titolo", async ({
  page,
  baseURL,
  bianchi,
}) => {
  await withNest(async (nest) => {
    const call = await makeCall(nest);
    await bianchi.signIn(page, baseURL, "Paolo");
    const answers = watchAnswers(page);
    await page.goto(path(call, THURSDAY));
    await expectGone(page);
    await expectNowhere(page, answers, ["Marco", "Call con Acme"]);
  });
});

test("CA-13: l'autore vede tutto, e anche Laura quando diventa «Tutti in casa»", async ({
  page,
  baseURL,
  browser,
}) => {
  await withNest(async (nest) => {
    const call = await makeCall(nest);
    const marco = await browser.newContext({ baseURL });
    try {
      await nest.signInContext(marco, baseURL, "Marco");
      const own = await marco.newPage();
      await own.goto(path(call, THURSDAY));
      await expect(heading(own, "Call con Acme")).toBeVisible({
        timeout: 20_000,
      });
      await expect(own.getByRole("button", { name: "Modifica" })).toBeVisible();
    } finally {
      await marco.close();
    }

    await openAs(page, baseURL, nest, "Laura", path(call, THURSDAY));
    await expectOccupied(page, CALL_TEXT);
    const { error } = await nest.users["Marco"]!.client.rpc(
      "update_event_visibility",
      { p_event_id: call, p_day: THURSDAY, p_visibility: "household" },
    );
    expect(error).toBeNull();
    await page.reload();
    await expect(heading(page, "Call con Acme")).toBeVisible({
      timeout: 20_000,
    });
  });
});

test("CA-14: «Solo alcune persone», occupato per chi non è scelto", async ({
  page,
  baseURL,
  browser,
}) => {
  await withNest(async (nest) => {
    const id = await make(nest, "Marco", {
      title: "Sorpresa",
      day: THURSDAY,
      from: "18:00",
      to: "19:00",
      visibility: "selected",
      viewers: ["Laura"],
    });
    await openAs(page, baseURL, nest, "Nonno Pino", path(id, THURSDAY));
    await expectOccupied(page, timedText(THURSDAY, "18:00", "19:00"));

    const laura = await browser.newContext({ baseURL });
    try {
      await nest.signInContext(laura, baseURL, "Laura");
      const own = await laura.newPage();
      await own.goto(path(id, THURSDAY));
      await expect(heading(own, "Sorpresa")).toBeVisible({ timeout: 20_000 });
    } finally {
      await laura.close();
    }
  });
});

test("CA-15: tutto il giorno, uno o più giorni, senza «00:00»", async ({
  page,
  baseURL,
}) => {
  await withNest(async (nest) => {
    const one = await make(nest, "Marco", {
      title: "Ferie",
      day: MONDAY,
      endDay: addDays(MONDAY, 1),
      allDay: true,
    });
    const last = addDays(MONDAY, 2);
    const many = await make(nest, "Marco", {
      title: "Ferie lunghe",
      day: MONDAY,
      endDay: addDays(MONDAY, 3),
      allDay: true,
    });
    await openAs(page, baseURL, nest, "Laura", path(one, MONDAY));
    await expectOccupied(page, allDayText(MONDAY), ALL_DAY_SMALL);
    await expect(page.getByRole("main")).not.toContainText("00:00");

    await page.goto(path(many, MONDAY));
    await expectOccupied(
      page,
      allDayManyText(MONDAY, last),
      ALL_DAY_MANY_SMALL,
    );
    await expect(page.getByRole("main")).not.toContainText("00:00");
  });
});

test("CA-16: l'errore della seconda lettura non è «non c'è più»; «Riprova»", async ({
  page,
  baseURL,
}) => {
  await withNest(async (nest) => {
    const call = await makeCall(nest);
    await nest.signIn(page, baseURL, "Laura");
    try {
      await page.route(MASKED_RPC, (route) =>
        route.fulfill({ status: 500, body: "{}" }),
      );
      await page.goto(path(call, THURSDAY));
      await expect(
        heading(page, "Questa pagina non si è caricata"),
      ).toBeVisible({ timeout: 30_000 });
      await expect(page.getByText(GONE)).toHaveCount(0);
    } finally {
      await page.unrouteAll();
    }
    await page.getByRole("button", { name: "Riprova" }).click();
    await expectOccupied(page, CALL_TEXT);
    await expect(heading(page, "Occupato · Marco")).toBeFocused();
  });
});

test("CA-16: una riga senza nome, inizio o fine è un errore, mai una vista a metà", async ({
  page,
  baseURL,
}) => {
  await withNest(async (nest) => {
    const call = await makeCall(nest);
    await nest.signIn(page, baseURL, "Laura");
    let field = "author_name";
    const cut: string[] = [];
    try {
      // The real answer of the database, with one value taken away.
      await page.route(MASKED_RPC, async (route) => {
        const response = await route.fetch();
        const rows = (await response.json()) as Record<string, unknown>[];
        if (rows.length === 1 && rows[0]![field]) cut.push(field);
        await route.fulfill({
          response,
          json: rows.map((row) => ({ ...row, [field]: null })),
        });
      });
      for (const missing of ["author_name", "starts_at", "ends_at"]) {
        field = missing;
        await page.goto(path(call, THURSDAY));
        await expect(
          heading(page, "Questa pagina non si è caricata"),
          missing,
        ).toBeVisible({ timeout: 30_000 });
        await expect(
          page.getByRole("button", { name: "Riprova" }),
        ).toBeVisible();
        await expect(page.getByText(GONE)).toHaveCount(0);
        await expect(view(page)).toHaveCount(0);
      }
      // Positive control: each time there was a value to take away.
      expect([...new Set(cut)]).toEqual([
        "author_name",
        "starts_at",
        "ends_at",
      ]);
    } finally {
      await page.unrouteAll();
    }
  });
});

test("CA-17: lo scheletro resta per tutte e due le letture", async ({
  page,
  baseURL,
}) => {
  await withNest(async (nest) => {
    const call = await makeCall(nest);
    await nest.signIn(page, baseURL, "Laura");
    let release = () => {};
    const held = new Promise<void>((resolve) => {
      release = resolve;
    });
    try {
      await page.route(MASKED_RPC, async (route) => {
        await held;
        await route.continue();
      });
      const asked = page.waitForRequest((r) =>
        r.url().includes("/rpc/get_masked_event_occurrence"),
      );
      await page.goto(path(call, THURSDAY));
      await asked;
      await expect(page.getByTestId("impegno-scheletro")).toBeVisible();
      await expect(page.locator('[aria-busy="true"]').first()).toBeVisible();
      await expect(page.getByText(GONE)).toHaveCount(0);
      // Not yet known whether it is «occupato»: «Modifica» is there but off.
      const edit = page.getByRole("button", { name: "Modifica" });
      await expect(edit).toBeVisible();
      await expect(edit).toHaveAttribute("aria-disabled", "true");
      release();
      await expectOccupied(page, CALL_TEXT);
      await expect(page.getByRole("button", { name: "Modifica" })).toHaveCount(
        0,
      );
    } finally {
      release();
      await page.unrouteAll();
    }
  });
});

test("CA-18: con il `masked_id` l'id vero non arriva mai; senza giorno niente", async ({
  page,
  baseURL,
}) => {
  await withNest(async (nest) => {
    const call = await makeCall(nest);
    const { data, error } = await nest.users["Laura"]!.client.rpc(
      "list_calendar_events",
      {
        p_from: new Date(`${MONDAY}T00:00:00Z`).toISOString(),
        p_to: new Date(`${addDays(MONDAY, 7)}T00:00:00Z`).toISOString(),
      },
    );
    expect(error).toBeNull();
    const rows = data as { is_masked: boolean; masked_id: string | null }[];
    const maskedId = rows.find((row) => row.is_masked)!.masked_id!;
    expect(maskedId).toBeTruthy();

    await nest.signIn(page, baseURL, "Laura");
    const answers = watchAnswers(page);
    await page.goto(path(maskedId, THURSDAY));
    await expectOccupied(page, CALL_TEXT);
    await expectNowhere(page, answers, [call, ...CALL_SECRETS]);

    await page.goto(path(maskedId));
    await expectGone(page);
  });
});
