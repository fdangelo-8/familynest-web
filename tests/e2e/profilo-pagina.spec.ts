import { expect, test, type Page, type Request } from "@playwright/test";
import { signInAs } from "../fixtures/auth";
import {
  IDS,
  LOAD_ERROR,
  PAGE_TITLE,
  PATH,
  adminClient,
  anyDataRow,
  anyDataValue,
  dataAction,
  dataRow,
  dataValue,
  h1,
  headAvatar,
  infoOf,
  isMobile,
  mainOf,
  needsThrowaway,
  needsUsers,
  rowOf,
  subtitle,
  withMemberNest,
  withRita,
} from "../fixtures/profilo";
import { createThrowawayUser } from "../fixtures/throwaway-user";
import { firstRow, signInOf } from "@/components/profilo/model";

// «Il tuo profilo» (#38, A17 #550, /profilo): access, frame, head, the data,
// the settings, the states and what the network carries. The seeded users only
// read; what needs a write is in the other profilo-* specs.

test.use({ locale: "it-IT", timezoneId: "Europe/Rome" });

const DAY = 24 * 60 * 60 * 1000;

/** «12 settembre», with the year only when it is not the current one in Rome. */
function expectedDate(date: Date): string {
  const rome = (options: Intl.DateTimeFormatOptions, value: Date) =>
    new Intl.DateTimeFormat("it-IT", {
      timeZone: "Europe/Rome",
      ...options,
    }).format(value);
  const text = rome({ day: "numeric", month: "long" }, date);
  const year = rome({ year: "numeric" }, date);
  const thisYear = rome({ year: "numeric" }, new Date());
  return year === thisYear ? text : `${text} ${year}`;
}

// ------------------------------------------------------- accesso e cornice

test.describe("accesso e cornice", () => {
  test("senza sessione arriva a /accesso", async ({ page }) => {
    await page.goto(PATH);
    await expect(page).toHaveURL(/\/accesso/);
  });

  test("l'utente senza Nest arriva a /onboarding", async ({
    page,
    baseURL,
  }) => {
    needsUsers("C");
    await signInAs(page.context(), baseURL as string, "C");
    await page.goto(PATH);
    await expect(page).toHaveURL(/\/onboarding/);
  });

  test("CA-3: su mobile la barra non ha il titolo, «Indietro» senza cronologia porta a /nest, senza barra in basso e con il titolo del browser giusto", async ({
    page,
    baseURL,
  }) => {
    test.skip(!isMobile(), "Criterio valido a 390 px");
    needsUsers("A");
    await signInAs(page.context(), baseURL as string, "A");
    await page.goto(PATH);
    await expect(h1(page)).toBeVisible();
    await expect(page).toHaveTitle(PAGE_TITLE);
    await expect(
      page.getByRole("navigation", { name: "Navigazione principale" }),
    ).toHaveCount(0);
    const bar = page.locator("header").filter({ visible: true });
    await expect(bar).not.toContainText("Il tuo profilo");
    const back = bar.getByLabel("Indietro", { exact: true });
    await expect(back).toBeVisible();
    await back.click();
    await expect(page).toHaveURL(/\/nest$/);
  });

  test("CA-20 e CA-25: su desktop la barra ha «Il tuo profilo» come testo (non h1), senza «Indietro»; il profilo della barra laterale è acceso; niente menu delle impostazioni", async ({
    page,
    baseURL,
  }) => {
    test.skip(isMobile(), "Criterio valido a 1280 px");
    needsUsers("A");
    await signInAs(page.context(), baseURL as string, "A");
    await page.goto(PATH);
    await expect(h1(page)).toBeVisible();
    await expect(page.getByRole("heading", { level: 1 })).toHaveCount(1);
    const bar = page.getByTestId("barra-alto");
    await expect(
      bar.getByText("Il tuo profilo", { exact: true }),
    ).toBeVisible();
    await expect(
      page.getByRole("heading", { name: "Il tuo profilo" }),
    ).toHaveCount(0);
    // CA-25 (#787): no «Indietro» on a computer, the sidebar leads here.
    await expect(page.getByRole("link", { name: "Indietro" })).toHaveCount(0);
    await expect(
      page.getByRole("link", { name: "Marco, Il tuo Nest" }),
    ).toHaveAttribute("aria-current", "true");
    await expect(
      page.getByRole("navigation", { name: "Impostazioni" }),
    ).toHaveCount(0);
    // Left column: the four data; right column: the settings and the way out.
    const left = await dataRow(page, "Nome").boundingBox();
    const right = await rowOf(page, "Notifiche")
      .filter({ visible: true })
      .boundingBox();
    expect(left).not.toBeNull();
    expect(right).not.toBeNull();
    expect(right!.x).toBeGreaterThan(left!.x + left!.width - 1);
    await expect(
      mainOf(page).getByRole("button", {
        name: "Esci da questo computer",
        exact: true,
      }),
    ).toBeVisible();
    await expect(page.getByText("Piano e pagamenti")).toHaveCount(0);
    await expect(page.getByText("Account e privacy")).toHaveCount(0);
  });

  test("la riga «Marco» (Tu) di /nest e /membri/<Marco> portano a /profilo", async ({
    page,
    baseURL,
  }) => {
    needsUsers("A");
    await signInAs(page.context(), baseURL as string, "A");
    await page.goto("/nest");
    // A13 (#546): the row of Marco has the name and «Tu» under it.
    const link = page.getByRole("link", { name: /Marco\s*Tu$/ }).first();
    await expect(link).toHaveAttribute("href", PATH);
    await link.click();
    await expect(page).toHaveURL(/\/profilo$/);
    await expect(h1(page)).toBeVisible();

    await page.goto(`/membri/${IDS.marco}`);
    await expect(page).toHaveURL(/\/profilo$/);
  });
});

// ------------------------------------------------------------ cima e dati

test.describe("cima e dati", () => {
  test("CA-1: Marco vede h1, «Il tuo profilo», i quattro dati, le impostazioni e l'uscita in ordine, senza «Accesso» né le scelte di «Come usi l'app»", async ({
    page,
    baseURL,
  }) => {
    needsUsers("A");
    await signInAs(page.context(), baseURL as string, "A");
    const response = await page.goto(PATH);
    expect(response?.status()).toBe(200);
    await expect(page.getByRole("heading", { level: 1 })).toHaveCount(1);
    await expect(h1(page)).toHaveText("Marco D'Angelo");
    await expect(subtitle(page)).toHaveText("Il tuo profilo");
    await expect(page.getByTestId("pagina-segnaposto")).toHaveCount(0);

    // Retried: the server draws the phone shape, «Esci» becomes «Esci da
    // questo computer» only once the page is hydrated (#1085).
    await expect(
      mainOf(page).locator(".riga-dato__etichetta, .riga-lista__titolo"),
    ).toHaveText([
      "Nome",
      "Colore",
      "Mail",
      "Password",
      "Notifiche",
      "Calendari collegati",
      "Esporta i miei dati",
      isMobile() ? "Esci" : "Esci da questo computer",
      "Elimina l'account",
    ]);
    await expect(dataValue(page, "Nome")).toHaveText("Marco D'Angelo");
    await expect(dataValue(page, "Colore")).toHaveText("Corallo");
    await expect(dataValue(page, "Mail")).toHaveText(
      process.env.TEST_USER_A_EMAIL as string,
    );
    for (const gone of [
      "Accesso",
      "All'apertura",
      "Sintesi del mattino",
      "Visibilità predefinita",
      "Come usi l'app",
    ]) {
      await expect(
        mainOf(page).getByText(gone, { exact: true }),
        `Non deve esserci «${gone}»`,
      ).toHaveCount(0);
    }
    await expect(
      page.getByRole("navigation", { name: "Impostazioni" }),
    ).toHaveCount(0);
  });

  test("CA-2: senza nome dell'account l'h1 è il nome nel Nest; con un nome è quello dell'account", async ({
    page,
    baseURL,
  }) => {
    needsThrowaway();
    const nameless = await createThrowawayUser(null);
    try {
      const created = await nameless.client.rpc("create_household", {
        name: "Casa di Ilaria",
        household_type: "couple",
        member_name: "Ilaria",
        color: "pomodoro",
      });
      expect(created.error).toBeNull();
      await nameless.signInContext(page.context(), baseURL as string);
      await page.goto(PATH);
      await expect(h1(page)).toHaveText("Ilaria");
    } finally {
      await nameless.remove();
    }

    await page.context().clearCookies();
    await withMemberNest(async ({ user }) => {
      await user.signInContext(page.context(), baseURL as string);
      await page.goto(PATH);
      await expect(h1(page)).toHaveText("Ilaria De Santis");
      await expect(headAvatar(page)).toHaveClass(/membro-pomodoro/);
    });
  });

  test("CA-11: senza la pagina di A19 la mail mostra l'indirizzo e né Mail né Password hanno «Modifica» o «Cambia»", async ({
    page,
    baseURL,
  }) => {
    needsUsers("A");
    await signInAs(page.context(), baseURL as string, "A");
    await page.goto(PATH);
    await expect(h1(page)).toBeVisible();
    await expect(dataValue(page, "Mail")).toHaveText(
      process.env.TEST_USER_A_EMAIL as string,
    );
    await expect(dataAction(page, "Modifica Mail")).toHaveCount(0);
    await expect(dataAction(page, "Cambia Password")).toHaveCount(0);
    await expect(
      mainOf(page).getByRole("link", { name: /^(Modifica|Cambia)/ }),
    ).toHaveCount(0);
    // Name and colour have their action, named with the field.
    await expect(dataAction(page, "Modifica Nome")).toBeVisible();
    await expect(dataAction(page, "Cambia Colore")).toBeVisible();
  });

  test("CA-12: la riga Password dice «Cambiata il …» con l'anno solo se non è quello di quest'anno; senza data non ha valore", async ({
    page,
    baseURL,
  }) => {
    needsThrowaway();
    await withMemberNest(async ({ user }) => {
      await user.signInContext(page.context(), baseURL as string);
      const write = (value: string | null) =>
        user.admin
          .from("profiles")
          .update({ password_changed_at: value })
          .eq("id", user.id);

      // Fixture: the date is prepared with the administrative key.
      await write(null);
      await page.goto(PATH);
      await expect(h1(page)).toBeVisible();
      await expect(dataRow(page, "Password")).toBeVisible();
      await expect(anyDataValue(page, "Password")).toHaveCount(0);

      const recent = new Date(Date.now() - 3 * DAY);
      await write(recent.toISOString());
      await page.reload();
      await expect(dataValue(page, "Password")).toHaveText(
        `Cambiata il ${expectedDate(recent)}`,
      );

      const old = new Date(Date.now() - 400 * DAY);
      await write(old.toISOString());
      await page.reload();
      const text = `Cambiata il ${expectedDate(old)}`;
      await expect(dataValue(page, "Password")).toHaveText(text);
      expect(text).toMatch(/\d{4}$/);
    });
  });

  test("CA-13: chi accede solo con Google o Apple legge «Accedi con …» e non ha «Cambia»", () => {
    expect(signInOf(["google"])).toEqual({
      withMail: false,
      text: "Accedi con Google",
    });
    expect(signInOf(["apple"]).text).toBe("Accedi con Apple");
    expect(signInOf(["google", "apple"]).text).toBe(
      "Accedi con Apple e Google",
    );
    expect(signInOf(["email"])).toEqual({ withMail: true, text: null });
    expect(signInOf(["google", "email"]).withMail).toBe(true);
  });
});

// --------------------------------------------------------- impostazioni

test.describe("impostazioni", () => {
  test("CA-14: senza preferenze la riga Notifiche dice «Subito quello che tocca a te» e porta a /impostazioni/notifiche; Calendari collegati dice «Nessuno collegato» e porta a /calendari-collegati", async ({
    page,
    baseURL,
  }) => {
    needsUsers("A");
    await signInAs(page.context(), baseURL as string, "A");
    await page.goto(PATH);
    await expect(h1(page)).toBeVisible();
    await expect(infoOf(page, "Notifiche")).toHaveText(
      "Subito quello che tocca a te",
    );
    await expect(
      mainOf(page).getByRole("link", { name: /^Notifiche/ }),
    ).toHaveAttribute("href", "/impostazioni/notifiche");
    await expect(infoOf(page, "Calendari collegati")).toHaveText(
      "Nessuno collegato",
    );
    await mainOf(page)
      .getByRole("link", { name: /^Calendari collegati/ })
      .click();
    await expect(page).toHaveURL(/\/calendari-collegati$/);
  });

  test("CA-14: il modo di ricezione si legge dal database: «Una per una» e «Solo il riepilogo»", async ({
    page,
    baseURL,
  }) => {
    needsThrowaway();
    await withMemberNest(async ({ user, adminMemberId, householdId }) => {
      await user.signInContext(page.context(), baseURL as string);
      for (const [mode, text] of [
        ["each", "Una per una"],
        ["digest_only", "Solo il riepilogo"],
      ] as const) {
        // Fixture: the preference is prepared with the administrative key.
        const saved = await user.admin.from("notification_preferences").upsert(
          {
            household_id: householdId,
            member_id: adminMemberId,
            delivery_mode: mode,
          },
          { onConflict: "member_id" },
        );
        expect(saved.error).toBeNull();
        await page.goto(PATH);
        await expect(infoOf(page, "Notifiche")).toHaveText(text);
      }
    });
  });
});

// ------------------------------------------------------------------- stati

test.describe("stati", () => {
  test("mentre la pagina si apre ci sono gli scheletri con aria-busy, poi il nome", async ({
    page,
    baseURL,
  }) => {
    needsUsers("A");
    await signInAs(page.context(), baseURL as string, "A");

    // Only the navigation is slowed down: the prefetch (which brings the
    // loading boundary) goes through.
    let release: () => void = () => {};
    const gate = new Promise<void>((resolve) => {
      release = resolve;
    });
    await page.route(/\/profilo(\?|$)/, async (route) => {
      const headers = route.request().headers();
      if (
        route.request().resourceType() === "document" ||
        headers["rsc"] !== "1" ||
        headers["next-router-prefetch"]
      ) {
        await route.continue();
        return;
      }
      await gate;
      await route.continue();
    });
    // The prefetch of a page is several requests (the route tree, then its
    // segments, the one with the loading boundary among them). Clicking before
    // all are in the router cache makes the navigation ask for the missing
    // segment itself, and that request is held: no skeleton at all (the
    // flake of #780). So count the prefetch requests of the page and click
    // only when they are all done and no new one starts.
    const prefetch = { started: 0, ended: 0 };
    const isPagePrefetch = (request: Request) =>
      new URL(request.url()).pathname === PATH &&
      !!request.headers()["next-router-prefetch"];
    page.on("request", (request) => {
      if (isPagePrefetch(request)) prefetch.started += 1;
    });
    page.on("requestfinished", (request) => {
      if (isPagePrefetch(request)) prefetch.ended += 1;
    });
    page.on("requestfailed", (request) => {
      if (isPagePrefetch(request)) prefetch.ended += 1;
    });
    let startedBefore = -1;
    const prefetchSettled = () => {
      const quiet =
        prefetch.started > 0 &&
        prefetch.started === prefetch.ended &&
        prefetch.started === startedBefore;
      startedBefore = prefetch.started;
      return quiet;
    };

    try {
      await page.goto("/nest");
      const link = page.getByRole("link", { name: /Marco\s*Tu$/ }).first();
      await expect(link).toBeVisible();
      await expect
        .poll(prefetchSettled, { intervals: [200], timeout: 15_000 })
        .toBe(true);
      await link.click();
      const busy = page.locator('[aria-busy="true"]').first();
      await expect(busy).toBeAttached();
      await expect(busy).toContainText("Caricamento in corso");
      await expect(h1(page)).toHaveCount(0);
      // The two ways out are already there, but still: no button yet.
      await expect(mainOf(page).getByText("Elimina l'account")).toBeVisible();
      await expect(
        mainOf(page).getByRole("button", { name: /^Esci|^Elimina/ }),
      ).toHaveCount(0);
    } finally {
      release();
    }
    await expect(h1(page)).toHaveText("Marco D'Angelo");
    await expect(page.locator('main [aria-busy="true"]')).toHaveCount(0);
  });

  test("CA-19: se `get_notification_preferences` risponde 500 o non dà righe, la pagina non ha la riga e va all'errore", () => {
    // The browser cannot make this one read fail (the server makes it, with
    // the session of the person, and the database function cannot be changed
    // from a test): the rule that sends the page to the error is tested on
    // its own, the same one `page.tsx` uses for the reading of the way of
    // receiving the notifications.
    expect(
      firstRow({ error: { message: "boom", code: "500" }, data: null }),
    ).toBeNull();
    expect(
      firstRow({
        error: { message: "boom", code: "500" },
        data: [{ delivery_mode: "each" }],
      }),
    ).toBeNull();
    expect(firstRow({ error: null, data: [] })).toBeNull();
    expect(firstRow({ error: null, data: null })).toBeNull();
    expect(
      firstRow({ error: null, data: [{ delivery_mode: "digest_only" }] }),
    ).toEqual({ delivery_mode: "digest_only" });
  });

  test("CA-19: se non si legge il profilo c'è la pagina d'errore con «Riprova», senza mail, nome né righe", async ({
    page,
    baseURL,
  }) => {
    needsThrowaway();
    await withMemberNest(async ({ user }) => {
      // The server cannot read the profile of the account: a real failure of
      // the reading, which the browser cannot simulate (the reads of the page
      // are made by the server, so `page.route` does not see them).
      const removed = await adminClient()
        .from("profiles")
        .delete()
        .eq("id", user.id);
      expect(removed.error).toBeNull();
      await user.signInContext(page.context(), baseURL as string);
      await page.goto(PATH);
      // By role: while the page streams in, a hidden copy of the message and
      // of <main> can exist for an instant (#817, #1085).
      await expect(
        page.getByRole("heading", { name: LOAD_ERROR }),
      ).toBeVisible();
      await expect(
        page.getByRole("button", { name: "Riprova", exact: true }),
      ).toBeVisible();
      // Every <main>, hidden copy included: nothing of the person in any.
      const text = (await page.locator("main").allTextContents()).join("\n");
      expect(text).not.toContain(user.email);
      expect(text).not.toContain("Ilaria De Santis");
      await expect(rowOf(page, "Esporta i miei dati")).toHaveCount(0);
      await expect(rowOf(page, "Notifiche")).toHaveCount(0);
      await expect(anyDataRow(page, "Nome")).toHaveCount(0);
      await expect(
        mainOf(page).getByRole("button", { name: /^Esci/ }),
      ).toHaveCount(0);
    });
  });
});

// ------------------------------------------------- isolamento e privacy

/** Bodies of the answers of the page: the document and the fetch/xhr calls. */
function recordBodies(page: Page): () => Promise<string> {
  const pending: Array<Promise<string>> = [];
  page.on("response", (response) => {
    const type = response.request().resourceType();
    if (type !== "document" && type !== "fetch" && type !== "xhr") return;
    pending.push(response.text().catch(() => ""));
  });
  return async () => (await Promise.all(pending)).join("\n");
}

test.describe("isolamento e privacy", () => {
  test("CA-22: Giulia (Nest B) non vede nomi, mail o id del Nest A, né nella pagina né nelle risposte di rete", async ({
    page,
    baseURL,
  }) => {
    needsUsers("A", "B");
    await signInAs(page.context(), baseURL as string, "B");
    const bodies = recordBodies(page);
    await page.goto(PATH);
    await expect(h1(page)).toBeVisible();
    // The colours of the group are in the sheet: opening it is a read too.
    const text = await page.locator("body").innerText();
    const html = await (await page.request.get(PATH)).text();
    const network = await bodies();
    const forbidden = [
      "Casa D'Angelo",
      "Marco",
      "Laura",
      "Sofia",
      "Tommaso",
      "Biscotto",
      process.env.TEST_USER_A_EMAIL as string,
      IDS.marco,
      IDS.laura,
    ];
    for (const word of forbidden) {
      expect(text, `Il testo non deve contenere ${word}`).not.toContain(word);
      expect(html, `L'HTML non deve contenere ${word}`).not.toContain(word);
      expect(network, `La rete non deve portare ${word}`).not.toContain(word);
    }
  });

  test("CA-23: Rita legge il suo modo di ricezione e nelle sue risposte non c'è la mail di chi ha creato il Nest", async ({
    page,
    baseURL,
  }) => {
    needsThrowaway();
    await withRita(
      async ({ user, u2, adminMemberId, householdId }) => {
        const saved = await user.admin.from("notification_preferences").upsert(
          {
            household_id: householdId,
            member_id: adminMemberId,
            delivery_mode: "each",
          },
          { onConflict: "member_id" },
        );
        expect(saved.error).toBeNull();
        await u2.signInContext(page.context(), baseURL as string);
        const bodies = recordBodies(page);
        await page.goto(PATH);
        await expect(h1(page)).toBeVisible();
        await expect(infoOf(page, "Notifiche")).toHaveText(
          "Subito quello che tocca a te",
        );
        expect(await bodies()).not.toContain(user.email);
      },
      { notCouple: true },
    );
  });

  test("CA-24: nelle risposte di rete non ci sono lente, ora della sintesi, visibilità predefinita né date di nascita", async ({
    page,
    baseURL,
  }) => {
    needsUsers("A");
    const { data, error } = await adminClient()
      .from("household_members")
      .select("birth_date")
      .in("id", [IDS.sofia, IDS.tommaso, IDS.biscotto]);
    expect(error).toBeNull();
    const birthDates = (data ?? [])
      .map((row) => row.birth_date as string | null)
      .filter((date): date is string => !!date);
    expect(birthDates.length).toBeGreaterThan(0);

    await signInAs(page.context(), baseURL as string, "A");
    const bodies = recordBodies(page);
    await page.goto(PATH);
    await expect(h1(page)).toBeVisible();
    const network = await bodies();
    const html = await (await page.request.get(PATH)).text();
    for (const key of [
      "start_lens",
      "morning_digest_time",
      "default_event_visibility",
    ]) {
      expect(network, `La rete non deve portare ${key}`).not.toContain(key);
      expect(html, `L'HTML non deve contenere ${key}`).not.toContain(key);
    }
    for (const date of birthDates) {
      expect(html, `L'HTML non deve contenere ${date}`).not.toContain(date);
      expect(network).not.toContain(date);
    }
    const mails = new Set(html.match(/[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+/g));
    const own = (process.env.TEST_USER_A_EMAIL as string).toLowerCase();
    for (const mail of mails) {
      expect(mail.toLowerCase(), "Solo la mail di Marco").toBe(own);
    }
  });
});
