import { expect, test, type Page } from "@playwright/test";
import { signInAs, skipReason, usersConfigured } from "../fixtures/auth";
import { settingsNav, waitHydrated } from "../fixtures/impostazioni-ca";
import { IDS } from "../fixtures/membro";
import { userWithNest } from "../fixtures/impostazioni";
import {
  throwawayConfigured,
  throwawaySkipReason,
} from "../fixtures/throwaway-user";

// A18 (#551): Impostazioni, Aspetto, Notifiche, Come vuoi riceverle, Sintesi
// del mattino, Privacy e Informazioni. Seeded users only read; every test
// that writes uses a throwaway user with her own Nest, deleted at the end.
// The leave-the-Nest tests are in impostazioni-esci.spec.ts.

test.use({ locale: "it-IT", timezoneId: "Europe/Rome" });

const isMobile = () => test.info().project.name === "mobile";

function needsSeed() {
  test.skip(!usersConfigured("A"), skipReason("A"));
}
function needsThrowaway() {
  test.skip(!throwawayConfigured(), throwawaySkipReason);
}

const h1 = (page: Page) => page.getByRole("heading", { level: 1 });
const main = (page: Page) => page.getByRole("main");

/** Opens a settings page and waits for React to take over the first switch or row. */
async function open(page: Page, path: string, name: string) {
  await page.goto(path);
  await expect(
    page.getByRole("heading", { level: 1, name, exact: true }),
  ).toBeAttached();
  await waitHydrated(main(page));
}

async function signInA(page: Page, baseURL: string | undefined) {
  await signInAs(page.context(), baseURL as string, "A");
}

test.describe("Impostazioni (pagina d'indice)", () => {
  test("CA-1: Marco vede Chi vive qui, Chi organizza e le cinque voci, nell'ordine", async ({
    page,
    baseURL,
  }) => {
    test.skip(!isMobile(), "Criterio a 390 px");
    needsSeed();
    await signInA(page, baseURL);
    await open(page, "/impostazioni", "Impostazioni");
    const text = await main(page).innerText();
    expect(text).toContain("2 adulti, 2 figli, 1 animale");
    await expect(
      main(page).getByRole("button", { name: /^Cambia/ }),
    ).toHaveCount(1);
    // «Novità» (B5 #564) sits in «Altro», before «Informazioni»
    const order = [
      "Aspetto",
      "Notifiche",
      "Privacy",
      "Novità",
      "Informazioni",
    ].map((label) => text.indexOf(label));
    expect(order.every((index) => index >= 0)).toBe(true);
    expect([...order].sort((a, b) => a - b)).toEqual(order);
    for (const absent of [
      "Sfondo di Oggi",
      "Account e privacy",
      "Proposte",
      "Chi c’è",
    ]) {
      expect(text).not.toContain(absent);
    }
  });

  test("CA-5: le voci portano alle sottopagine e «Indietro» senza cronologia torna a /impostazioni", async ({
    page,
    baseURL,
  }) => {
    test.skip(!isMobile(), "Criterio a 390 px");
    needsSeed();
    await signInA(page, baseURL);
    for (const [label, path, title] of [
      ["Aspetto", "/impostazioni/aspetto", "Aspetto"],
      ["Notifiche", "/impostazioni/notifiche", "Notifiche"],
      ["Privacy", "/impostazioni/privacy", "Privacy"],
      ["Informazioni", "/impostazioni/informazioni", "Informazioni"],
    ] as const) {
      await open(page, "/impostazioni", "Impostazioni");
      await main(page)
        .getByRole("link", { name: new RegExp(`^${label}`) })
        .click();
      await expect(page).toHaveURL(new RegExp(`${path}$`));
      await expect(h1(page)).toHaveText(title);
      const fresh = await page.context().newPage();
      await fresh.goto(path);
      await expect(h1(fresh)).toHaveText(title);
      await fresh.getByRole("link", { name: "Indietro", exact: true }).click();
      await expect(fresh).toHaveURL(/\/impostazioni$/);
      await fresh.close();
    }
  });

  test("CA-3 e CA-4: Chi organizza, il foglio offre gli adulti e chiede almeno una persona", async ({
    page,
    baseURL,
  }) => {
    needsSeed();
    await signInA(page, baseURL);
    await open(page, "/impostazioni", "Impostazioni");
    const change = main(page).getByRole("button", {
      name: /^Cambia Chi organizza/,
    });
    await waitHydrated(change);
    await change.click();
    const sheet = page.getByRole("dialog", { name: "Chi organizza" });
    await expect(sheet).toBeVisible();
    const chips = sheet.getByRole("button", { pressed: true });
    await expect(chips).toHaveCount(1);
    await chips.first().click();
    await sheet.getByRole("button", { name: "Fatto", exact: true }).click();
    await expect(
      sheet.getByText("Scegli almeno una persona.", { exact: true }),
    ).toBeVisible();
    await expect(sheet).toBeVisible();
  });

  test("CA-34: l'adulto dell'altro Nest vede solo il proprio", async ({
    page,
    baseURL,
  }) => {
    test.skip(!usersConfigured("B"), skipReason("B"));
    await signInAs(page.context(), baseURL as string, "B");
    const response = await page.request.get("/impostazioni");
    const html = await response.text();
    expect(html).not.toContain("Marco");
    expect(html).not.toContain("Casa D'Angelo");
  });
});

test.describe("Aspetto", () => {
  test("CA-7: senza scelta salvata è scelta «Come il telefono» e l'html ha data-aspetto=sistema", async ({
    page,
  }) => {
    test.skip(!isMobile(), "Criterio a 390 px");
    needsThrowaway();
    const user = await userWithNest(page);
    try {
      await open(page, "/impostazioni/aspetto", "Aspetto");
      await expect(
        page.getByRole("radio", { name: /^Come il telefono/, checked: true }),
      ).toBeVisible();
      await expect(page.locator("html")).toHaveAttribute(
        "data-aspetto",
        "sistema",
      );
    } finally {
      await user.remove();
    }
  });

  test("CA-8: Scuro si salva, resta dopo il ricaricamento e arriva già nel documento", async ({
    page,
  }) => {
    needsThrowaway();
    const user = await userWithNest(page);
    try {
      await open(page, "/impostazioni/aspetto", "Aspetto");
      const dark = page.getByRole("radio", { name: "Scuro", exact: true });
      await waitHydrated(dark);
      await dark.click();
      await expect(page.locator("html")).toHaveAttribute(
        "data-aspetto",
        "scuro",
      );
      await expect
        .poll(async () => {
          const { data } = await user.client
            .from("profiles")
            .select("appearance")
            .eq("id", user.id)
            .single();
          return data?.appearance;
        })
        .toBe("dark");
      const served = await page.request.get("/impostazioni/aspetto");
      expect(await served.text()).toMatch(/<html[^>]*data-aspetto="scuro"/);
      await page.reload();
      await expect(
        page.getByRole("radio", { name: "Scuro", exact: true, checked: true }),
      ).toBeVisible();
    } finally {
      await user.remove();
    }
  });

  test("CA-9: se il salvataggio dà 500 torna la scheda di prima e compare l'avviso", async ({
    page,
  }) => {
    needsThrowaway();
    const user = await userWithNest(page);
    try {
      await open(page, "/impostazioni/aspetto", "Aspetto");
      const light = page.getByRole("radio", { name: "Chiaro", exact: true });
      await waitHydrated(light);
      await page.route("**/impostazioni/aspetto", async (route) => {
        if (route.request().method() === "POST") {
          await route.fulfill({ status: 500, body: "" });
        } else await route.fallback();
      });
      await light.click();
      await expect(
        page.getByRole("radio", {
          name: /^Come il (telefono|computer)/,
          checked: true,
        }),
      ).toBeVisible();
      await expect(
        page.getByRole("alert").filter({ hasText: "Non siamo riusciti" }),
      ).toContainText("Non siamo riusciti a salvare la scelta.");
      await page.unrouteAll();
    } finally {
      await user.remove();
    }
  });

  test("CA-10: con il movimento ridotto la riga dice «adesso è acceso»", async ({
    page,
  }) => {
    test.skip(!isMobile(), "Criterio a 390 px");
    needsThrowaway();
    await page.emulateMedia({ reducedMotion: "reduce" });
    const user = await userWithNest(page);
    try {
      await open(page, "/impostazioni/aspetto", "Aspetto");
      await expect(
        page.getByText("Segue il telefono: adesso è acceso", { exact: true }),
      ).toBeVisible();
    } finally {
      await user.remove();
    }
  });
});

test.describe("Notifiche", () => {
  test("CA-12: gli elementi, nell'ordine, con «Compleanni» e senza «Liberi insieme»", async ({
    page,
    baseURL,
  }) => {
    test.skip(!isMobile(), "Criterio a 390 px");
    needsSeed();
    await signInA(page, baseURL);
    await open(page, "/impostazioni/notifiche", "Notifiche");
    const text = await main(page).innerText();
    const labels = [
      "Come vuoi riceverle",
      "Subito solo quello che tocca a te",
      "Subito",
      "Quando tocca a te portare o riprendere",
      "Prima di un tuo impegno",
      "Cose da fare con il tuo nome",
      "Scadenze",
      "Nel riepilogo delle 19:00",
      "Cose aggiunte alla spesa",
      "Impegni cambiati dagli altri",
      "Compleanni",
      "Regali prenotati dalle liste",
      "Silenzio di notte",
      "Nascondi il contenuto sulla schermata bloccata",
      "Sintesi del mattino",
      "Alle 7:15, dal lunedì al venerdì",
    ];
    let from = 0;
    for (const label of labels) {
      const at = text.indexOf(label, from);
      expect(at, label).toBeGreaterThanOrEqual(from);
      from = at;
    }
    for (const absent of ["Liberi insieme", "Avvisi in questo browser"]) {
      expect(text).not.toContain(absent);
    }
  });

  test("CA-13: spegnere «Scadenze» e accendere «Nascondi il contenuto» resta dopo il ricaricamento", async ({
    page,
  }) => {
    needsThrowaway();
    const user = await userWithNest(page);
    try {
      await open(page, "/impostazioni/notifiche", "Notifiche");
      const deadlines = page.getByRole("switch", {
        name: "Scadenze",
        exact: true,
      });
      const hide = page.getByRole("switch", {
        name: "Nascondi il contenuto sulla schermata bloccata",
        exact: true,
      });
      await waitHydrated(deadlines);
      await deadlines.click();
      await expect(deadlines).toHaveAttribute("aria-checked", "false");
      await expect(deadlines).not.toHaveAttribute("aria-busy", "true");
      await hide.click();
      await expect(hide).toHaveAttribute("aria-checked", "true");
      await expect(hide).not.toHaveAttribute("aria-busy", "true");
      await page.reload();
      await expect(deadlines).toHaveAttribute("aria-checked", "false");
      await expect(hide).toHaveAttribute("aria-checked", "true");
      const { data } = await user.client.rpc("get_notification_preferences");
      expect(data?.[0]?.deadlines).toBe(false);
      expect(data?.[0]?.hide_content).toBe(true);
    } finally {
      await user.remove();
    }
  });

  test("CA-14: se il salvataggio dà 500 l'interruttore torna acceso e compare l'avviso", async ({
    page,
  }) => {
    needsThrowaway();
    const user = await userWithNest(page);
    try {
      await open(page, "/impostazioni/notifiche", "Notifiche");
      const row = page.getByRole("switch", {
        name: "Cose aggiunte alla spesa",
        exact: true,
      });
      await waitHydrated(row);
      await user.client.rpc("set_notification_preference", {
        p_preference: "shopping",
        p_enabled: true,
      });
      await page.reload();
      await waitHydrated(row);
      await page.route("**/impostazioni/notifiche", async (route) => {
        if (route.request().method() === "POST") {
          await route.fulfill({ status: 500, body: "" });
        } else await route.fallback();
      });
      await row.click();
      await expect(row).toHaveAttribute("aria-checked", "true");
      await expect(
        page.getByRole("alert").filter({ hasText: "Non siamo riusciti" }),
      ).toContainText(
        "Non siamo riusciti a cambiare la notifica «Cose aggiunte alla spesa»",
      );
      await page.unrouteAll();
    } finally {
      await user.remove();
    }
  });

  test("CA-16 e CA-17: il modo si salva e l'ora del riepilogo cambia titolo e riga", async ({
    page,
  }) => {
    needsThrowaway();
    const user = await userWithNest(page);
    try {
      await open(
        page,
        "/impostazioni/notifiche/ricezione",
        "Come vuoi riceverle",
      );
      const each = page.getByRole("radio", { name: /^Una per una/ });
      await waitHydrated(each);
      await each.click();
      await expect(each).toHaveAttribute("aria-checked", "true");
      await expect
        .poll(async () => {
          const { data } = await user.client.rpc(
            "get_notification_preferences",
          );
          return data?.[0]?.delivery_mode;
        })
        .toBe("each");

      await page.getByRole("button", { name: /^Cambia Quando arriva/ }).click();
      const sheet = page.getByRole("dialog", {
        name: "Quando arriva il riepilogo",
      });
      const field = sheet.getByLabel("Ora");
      await field.fill("20:30");
      await sheet.getByRole("button", { name: "Fatto", exact: true }).click();
      await expect(
        page.getByText("Ogni sera alle 20:30", { exact: true }),
      ).toBeVisible();
      await page.goto("/impostazioni/notifiche");
      await expect(
        page.getByRole("heading", { name: "Nel riepilogo delle 20:30" }),
      ).toBeVisible();
      // The row of the page, by role: a text search also finds a copy of the
      // streamed content that has not been moved into place (hidden), and
      // fails on two matches.
      await expect(
        page.getByRole("link", {
          name: "Come vuoi riceverle Una per una",
          exact: true,
        }),
      ).toBeVisible();
    } finally {
      await user.remove();
    }
  });

  test("CA-18: un'ora fuori limite o non a quarto d'ora dà l'errore e il foglio resta aperto", async ({
    page,
  }) => {
    needsThrowaway();
    const user = await userWithNest(page);
    try {
      await open(
        page,
        "/impostazioni/notifiche/ricezione",
        "Come vuoi riceverle",
      );
      const change = page.getByRole("button", {
        name: /^Cambia Quando arriva/,
      });
      await waitHydrated(change);
      for (const wrong of ["22:00", "19:10"]) {
        await change.click();
        const sheet = page.getByRole("dialog", {
          name: "Quando arriva il riepilogo",
        });
        await sheet.getByLabel("Ora").fill(wrong);
        await sheet.getByRole("button", { name: "Fatto", exact: true }).click();
        await expect(
          sheet.getByText(
            "Scegli un'ora dalle 7:00 alle 21:45, a quarti d'ora.",
            {
              exact: true,
            },
          ),
        ).toBeVisible();
        await expect(sheet).toBeVisible();
        await sheet.getByRole("button", { name: "Chiudi" }).click();
        await expect(sheet).toHaveCount(0);
      }
      const { data } = await user.client.rpc("get_notification_preferences");
      expect(String(data?.[0]?.evening_digest_time).slice(0, 5)).toBe("19:00");
    } finally {
      await user.remove();
    }
  });
});

test.describe("Sintesi del mattino", () => {
  test("CA-19: gli elementi di partenza", async ({ page, baseURL }) => {
    test.skip(!isMobile(), "Criterio a 390 px");
    needsSeed();
    await signInA(page, baseURL);
    await open(page, "/impostazioni/notifiche/sintesi", "Sintesi del mattino");
    const text = await main(page).innerText();
    expect(text).toContain("Mandami la sintesi");
    expect(text).toContain("7:15");
    expect(text).toContain("Dal lunedì al venerdì");
    expect(text).toContain(
      "Se in una giornata non c'è niente da dire, la sintesi non arriva.",
    );
    expect(text).not.toContain("I grazie ricevuti ieri");
    await expect(
      page.getByRole("switch", {
        name: "Quante cose ci sono in spesa",
        exact: true,
      }),
    ).toHaveAttribute("aria-checked", "false");
  });

  test("CA-20: 7:45 si salva; 10:15 e 7:10 danno l'errore e non scrivono nulla", async ({
    page,
  }) => {
    needsThrowaway();
    const user = await userWithNest(page);
    try {
      await open(
        page,
        "/impostazioni/notifiche/sintesi",
        "Sintesi del mattino",
      );
      const change = page.getByRole("button", { name: /^Cambia A che ora/ });
      await waitHydrated(change);
      for (const wrong of ["10:15", "07:10"]) {
        await change.click();
        const sheet = page.getByRole("dialog", { name: "A che ora" });
        await sheet.getByLabel("Ora").fill(wrong);
        await sheet.getByRole("button", { name: "Fatto", exact: true }).click();
        await expect(
          sheet.getByText(
            "Scegli un'ora dalle 6:00 alle 10:00, a quarti d'ora.",
            {
              exact: true,
            },
          ),
        ).toBeVisible();
        await sheet.getByRole("button", { name: "Chiudi" }).click();
        await expect(sheet).toHaveCount(0);
      }
      await change.click();
      const sheet = page.getByRole("dialog", { name: "A che ora" });
      await sheet.getByLabel("Ora").fill("07:45");
      await sheet.getByRole("button", { name: "Fatto", exact: true }).click();
      await expect(sheet).toHaveCount(0);
      await expect(page.getByText("7:45", { exact: true })).toBeVisible();
      const { data } = await user.client
        .from("profiles")
        .select("morning_digest_time")
        .eq("id", user.id)
        .single();
      expect(data?.morning_digest_time.slice(0, 5)).toBe("07:45");
    } finally {
      await user.remove();
    }
  });

  test("CA-21 e CA-22: i giorni si salvano con la frase giusta; nessun giorno dà l'errore", async ({
    page,
  }) => {
    needsThrowaway();
    const user = await userWithNest(page);
    try {
      await open(
        page,
        "/impostazioni/notifiche/sintesi",
        "Sintesi del mattino",
      );
      const change = page.getByRole("button", {
        name: /^Cambia In quali giorni/,
      });
      await waitHydrated(change);
      await change.click();
      const sheet = page.getByRole("dialog", { name: "In quali giorni" });
      const done = sheet.getByRole("button", { name: "Fatto", exact: true });
      for (const day of ["Mar", "Gio"]) {
        await sheet
          .getByRole("button", { name: new RegExp(`^${day},`) })
          .click();
      }
      await done.click();
      await expect(sheet).toHaveCount(0);
      await expect(
        page.getByText("Lunedì, mercoledì e venerdì", { exact: true }),
      ).toBeVisible();

      await change.click();
      const again = page.getByRole("dialog", { name: "In quali giorni" });
      for (const day of ["Lun", "Mer", "Ven"]) {
        await again
          .getByRole("button", { name: new RegExp(`^${day},`) })
          .click();
      }
      await again.getByRole("button", { name: "Fatto", exact: true }).click();
      await expect(
        again.getByText("Scegli almeno un giorno.", { exact: true }),
      ).toBeVisible();
      const { data } = await user.client
        .from("profiles")
        .select("morning_digest_weekdays")
        .eq("id", user.id)
        .single();
      expect(data?.morning_digest_weekdays).toEqual([1, 3, 5]);
    } finally {
      await user.remove();
    }
  });
});

test.describe("Privacy e Informazioni", () => {
  test("CA-24: «Un impegno nuovo nasce» si cambia e si salva", async ({
    page,
  }) => {
    needsThrowaway();
    const user = await userWithNest(page);
    try {
      await open(page, "/impostazioni/privacy", "Privacy");
      const row = main(page).getByRole("button", {
        name: /^Un impegno nuovo nasce/,
      });
      await waitHydrated(row);
      await expect(row).toContainText("Solo io");
      await row.click();
      const sheet = page.getByRole("dialog", {
        name: "Un impegno nuovo nasce",
      });
      await sheet
        .getByRole("radio", { name: /^Visibile a tutti in casa/ })
        .click();
      await expect(sheet).toHaveCount(0);
      await expect(row).toContainText("Visibile a tutti in casa");
      const { data } = await user.client
        .from("profiles")
        .select("default_event_visibility")
        .eq("id", user.id)
        .single();
      expect(data?.default_event_visibility).toBe("household");
    } finally {
      await user.remove();
    }
  });

  test("CA-27: nella pagina non ci sono codici dei link, token o «Conversazioni con Nest»", async ({
    page,
    baseURL,
  }) => {
    needsSeed();
    await signInA(page, baseURL);
    await open(page, "/impostazioni/privacy", "Privacy");
    expect(await main(page).innerText()).not.toContain(
      "Conversazioni con Nest",
    );
    const html = await (await page.request.get("/impostazioni/privacy")).text();
    expect(html).not.toMatch(/"token"|"code"/);
  });

  test("CA-28: Informazioni ha informativa, termini e versione", async ({
    page,
    baseURL,
  }) => {
    needsSeed();
    await signInA(page, baseURL);
    await open(page, "/impostazioni/informazioni", "Informazioni");
    await expect(
      main(page).getByRole("link", { name: "Informativa sulla privacy" }),
    ).toHaveAttribute("href", "/privacy");
    await expect(
      main(page).getByRole("link", { name: "Termini d'uso" }),
    ).toHaveAttribute("href", "/termini");
    await expect(
      main(page)
        .locator(".impostazioni__colonna")
        .getByText("Versione 0.1.0", { exact: true }),
    ).toBeVisible();
    for (const absent of ["Proposte", "Crediti foto", "Aiuto e contatti"]) {
      await expect(main(page).getByText(absent)).toHaveCount(0);
    }
  });
});

test.describe("Computer", () => {
  test("CA-30 e CA-31: lista a sinistra, colonna di 600 px a destra, frecce e Invio", async ({
    page,
    baseURL,
  }) => {
    test.skip(isMobile(), "Criterio a 1280 px");
    needsSeed();
    await signInA(page, baseURL);
    await open(page, "/impostazioni/notifiche", "Notifiche");
    const nav = page.getByRole("navigation", {
      name: "Voci delle impostazioni",
    });
    await expect(nav.getByRole("link", { name: /^Notifiche/ })).toHaveAttribute(
      "aria-current",
      "page",
    );
    const column = main(page).locator(".impostazioni__colonna");
    const box = await column.boundingBox();
    expect(Math.abs((box?.width ?? 0) - 600)).toBeLessThanOrEqual(1);

    const aspect = nav.getByRole("link", { name: /^Aspetto/ });
    await waitHydrated(aspect);
    await aspect.focus();
    await page.keyboard.press("ArrowDown");
    await expect(nav.getByRole("link", { name: /^Notifiche/ })).toBeFocused();
    await page.keyboard.press("Enter");
    await expect(page).toHaveURL(/\/impostazioni\/notifiche$/);
  });

  test("CA-35: il titolo della barra è «Impostazioni» e la freccia c'è solo sulle due pagine sotto Notifiche", async ({
    page,
    baseURL,
  }) => {
    test.skip(isMobile(), "Criterio a 1280 px");
    needsSeed();
    await signInA(page, baseURL);
    const bar = page.getByTestId("barra-alto");
    for (const [path, arrow] of [
      ["/impostazioni", false],
      ["/impostazioni/aspetto", false],
      ["/impostazioni/notifiche", false],
      ["/impostazioni/notifiche/ricezione", true],
      ["/impostazioni/notifiche/sintesi", true],
    ] as const) {
      await page.goto(path);
      await expect(bar).toContainText("Impostazioni");
      await expect(bar.getByRole("link", { name: "Indietro" })).toHaveCount(
        arrow ? 1 : 0,
      );
    }
  });

  test("CA-23: «Notifiche» del menu laterale porta a /impostazioni/notifiche", async ({
    page,
    baseURL,
  }) => {
    test.skip(isMobile(), "Criterio a 1280 px");
    needsSeed();
    await signInA(page, baseURL);
    // A13 (#546): the page of an adult has no side menu any more; the page
    // of an animal (Biscotto) keeps it until A25a.
    await page.goto(`/membri/${IDS.biscotto}`);
    await expect(h1(page)).toHaveText("Biscotto");
    const link = settingsNav(page).getByRole("link", {
      name: "Notifiche",
      exact: true,
    });
    await waitHydrated(link);
    await link.click();
    await expect(page).toHaveURL(/\/impostazioni\/notifiche$/);
    await expect(
      page.getByRole("heading", { level: 1, name: "Notifiche", exact: true }),
    ).toBeAttached();
  });
});
