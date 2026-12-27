import { hasAppRoute, getBarConfig } from "../../src/lib/app-routes";
import { expect, test as base, userOf } from "../fixtures/notifiche";
import { waitHydrated } from "../fixtures/esplora";
import type { Page } from "@playwright/test";

// B5 Novità, pezzi condivisi (#781, specifica di #564 §2–§5). Le uscite sono
// globali: il progetto `novita` esegue questi test uno alla volta; ogni test
// crea la sua uscita con la chiave amministrativa, nuova solo per il suo
// utente (data del 2020), e la cancella nel `finally`. Un'uscita grande si crea con le sue righe in una
// sola transazione, cosa che l'API non permette: le uscite grandi (foglio,
// CA-5…CA-8) le copre #564. Qui si usa un'uscita piccola, che basta per il
// segno.

base.describe.configure({ mode: "serial" });

const test = base;
const MOBILE = { width: 390, height: 844 };
const DESKTOP = { width: 1280, height: 800 };

/**
 * Creates a small release that is new for `user` and for nobody else; returns
 * how to delete it. Releases are global, so the test must not make a dot
 * appear for the accounts of the tests that run at the same time: the account
 * of `user` is given an old last opening (2020-01-01) and the release an old
 * date (2020-06-01), later than that opening and earlier than the creation of
 * any other account of the run. No clock is involved.
 */
async function publishSmall(
  user: ReturnType<typeof userOf>,
): Promise<() => Promise<void>> {
  const { admin } = user;
  const state = await admin
    .from("user_news_states")
    .upsert(
      { user_id: user.id, last_opened_at: "2020-01-01T00:00:00.000Z" },
      { onConflict: "user_id" },
    );
  if (state.error) throw new Error("Stato delle novità di prova non scritto");
  const { data, error } = await admin
    .from("app_releases")
    .insert({
      published_at: "2020-06-01T00:00:00.000Z",
      kind: "small",
      title: "Prova delle novità",
      body: "Una piccola novità di prova.",
      headline: "Una novità di prova",
    })
    .select("id")
    .single();
  if (error || !data) throw new Error("Uscita di prova non creata");
  return async () => {
    await admin.from("app_releases").delete().eq("id", data.id);
  };
}

/** What this browser keeps for the person: the copy of the news, a recent search, the lens. */
async function seedDeviceData(page: Page) {
  await page.evaluate(() => {
    window.localStorage.setItem("familynest:news-cache", "[]");
    window.localStorage.setItem("familynest:recent-searches:u1", '["pane"]');
    window.sessionStorage.setItem("familynest.lens", "nest");
  });
}

/**
 * Records, in the session of the tab, every `removeItem` with the path of the
 * page that made it. Call it before the first `goto`. It lets a test tell who
 * cleared the data: the exit button on the page it was on, or /accesso, which
 * clears the data too. The log lives in a key that is never removed.
 */
async function logRemovals(page: Page) {
  await page.addInitScript(() => {
    const original = Storage.prototype.removeItem;
    Storage.prototype.removeItem = function (key: string) {
      try {
        const log = JSON.parse(
          window.sessionStorage.getItem("test:removals") ?? "[]",
        ) as string[];
        log.push(`${window.location.pathname}|${key}`);
        window.sessionStorage.setItem("test:removals", JSON.stringify(log));
      } catch {
        // The log is only for the test.
      }
      return original.call(this, key);
    };
  });
}

async function resetRemovals(page: Page) {
  await page.evaluate(() =>
    window.sessionStorage.setItem("test:removals", "[]"),
  );
}

/** The three kinds of data must be removed by the page at `path` (not by /accesso). */
async function expectRemovedOn(page: Page, path: string) {
  await expect
    .poll(async () => {
      const log = await page.evaluate(
        () =>
          JSON.parse(
            window.sessionStorage.getItem("test:removals") ?? "[]",
          ) as string[],
      );
      return [
        "familynest:news-cache",
        "familynest:recent-searches:u1",
        "familynest.lens",
      ].map((key) => log.includes(`${path}|${key}`));
    })
    .toEqual([true, true, true]);
}

async function expectDeviceDataGone(page: Page) {
  await expect
    .poll(() =>
      page.evaluate(() => [
        window.localStorage.getItem("familynest:news-cache"),
        window.localStorage.getItem("familynest:recent-searches:u1"),
        window.sessionStorage.getItem("familynest.lens"),
      ]),
    )
    .toEqual([null, null, null]);
}

test.describe("novità · guscio", () => {
  test("CA-1: la rotta c'è e la testata ha «Indietro» verso /impostazioni", () => {
    expect(hasAppRoute("/impostazioni/novita")).toBe(true);
    expect(getBarConfig("/impostazioni/novita")).toMatchObject({
      kind: "detail",
      fallback: "/impostazioni",
    });
  });

  for (const [label, viewport] of [
    ["390", MOBILE],
    ["1280", DESKTOP],
  ] as const) {
    test(`CA-2: con un'uscita nuova «Spazi» ha il punto e il nome «Spazi, ci sono novità» a ${label} px`, async ({
      page,
      baseURL,
      solo,
    }) => {
      const unpublish = await publishSmall(userOf(solo, "Rita"));
      try {
        await page.setViewportSize(viewport);
        await solo.signIn(page, baseURL, "Rita");
        await page.goto("/oggi");
        await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
        await waitHydrated(page.locator("main"));
        const link = page.getByRole("link", {
          name: "Spazi, ci sono novità",
          exact: true,
        });
        await expect(link).toBeVisible();
        await expect(link.locator('[class$="__punto"]')).toHaveCount(1);
      } finally {
        await unpublish();
      }
    });
  }

  test("CA-4: se get_news_status risponde 500 Spazi è senza punto e senza avvisi", async ({
    page,
    baseURL,
    solo,
  }) => {
    const unpublish = await publishSmall(userOf(solo, "Rita"));
    try {
      await page.setViewportSize(MOBILE);
      await page.route("**/rest/v1/rpc/get_news_status*", (route) =>
        route.fulfill({ status: 500, body: "{}" }),
      );
      await solo.signIn(page, baseURL, "Rita");
      // The answer comes while the page loads: wait for it from before.
      const answered = page.waitForResponse("**/rest/v1/rpc/get_news_status*");
      await page.goto("/oggi");
      await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
      await waitHydrated(page.locator("main"));
      await answered;
      await expect(
        page.getByRole("link", { name: "Spazi", exact: true }),
      ).toBeVisible();
      await expect(
        page.getByRole("link", { name: "Spazi, ci sono novità" }),
      ).toHaveCount(0);
      // No warning in the page (Next's own route announcer is not the page).
      await expect(page.locator("main").getByRole("alert")).toHaveCount(0);
      await expect(page.locator(".avviso")).toHaveCount(0);
    } finally {
      await page.unrouteAll({ behavior: "ignoreErrors" });
      await unpublish();
    }
  });

  test("CA-9: arrivando su /accesso non restano né la copia delle novità né le ricerche né la lente", async ({
    page,
  }) => {
    await page.goto("/accesso");
    await page.evaluate(() => {
      window.localStorage.setItem("familynest:news-cache", "[]");
      window.localStorage.setItem("familynest:recent-searches:u1", '["pane"]');
      window.sessionStorage.setItem("familynest.lens", "nest");
    });
    await page.reload();
    await expect
      .poll(() =>
        page.evaluate(() => [
          window.localStorage.getItem("familynest:news-cache"),
          window.localStorage.getItem("familynest:recent-searches:u1"),
          window.sessionStorage.getItem("familynest.lens"),
        ]),
      )
      .toEqual([null, null, null]);
  });

  test("CA-9: «Esci» del profilo toglie dal browser la copia delle novità, le ricerche e la lente", async ({
    page,
    baseURL,
    solo,
  }) => {
    await page.setViewportSize(MOBILE);
    await logRemovals(page);
    await solo.signIn(page, baseURL, "Rita");
    await page.goto("/profilo");
    // Two `main` while the page streams: wait for the title, then take it.
    await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
    await waitHydrated(page.getByRole("main"));
    await seedDeviceData(page);
    const dialog = page.getByRole("alertdialog", {
      name: "Uscire da FamilyNest?",
    });
    await expect(async () => {
      await page
        .getByRole("main")
        .getByRole("button", { name: "Esci", exact: true })
        .click({ timeout: 2000, noWaitAfter: true });
      await expect(dialog).toBeVisible({ timeout: 3000 });
    }).toPass({ timeout: 15_000 });
    // /accesso clears the data too: the removals must have been made by the
    // profile page itself, i.e. by the «Esci» button (it clears after the
    // answer of /auth/signout, so wait for the removals, not for a time).
    await resetRemovals(page);
    await dialog.getByRole("button", { name: "Esci", exact: true }).click();
    await expectRemovedOn(page, "/profilo");
    await expect(page).toHaveURL(/\/accesso$/);
    await expectDeviceDataGone(page);
  });

  test("CA-9: «Non sei tu? Esci» toglie dal browser la copia delle novità, le ricerche e la lente", async ({
    page,
    baseURL,
    solo,
  }) => {
    await page.setViewportSize(MOBILE);
    await logRemovals(page);
    await solo.signIn(page, baseURL, "Rita");
    await page.goto("/accesso/mail-confermata");
    await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
    await waitHydrated(page.locator("main"));
    await seedDeviceData(page);
    // /accesso clears the data too: the removals must have been made by this
    // page, i.e. by the button, before the exit reaches /accesso.
    await resetRemovals(page);
    await page
      .getByRole("button", { name: "Non sei tu? Esci", exact: true })
      .click();
    await expectRemovedOn(page, "/accesso/mail-confermata");
    await expect(page).toHaveURL(/\/accesso$/);
    await expectDeviceDataGone(page);
  });

  test("CA-12: le risposte del guscio non hanno id né nomi di un altro Nest", async ({
    page,
    baseURL,
    solo,
    nest,
  }) => {
    const unpublish = await publishSmall(userOf(solo, "Rita"));
    const bodies: string[] = [];
    try {
      page.on("response", async (response) => {
        const url = response.url();
        if (!url.includes("/rest/v1/rpc/get_news")) return;
        bodies.push(await response.text().catch(() => ""));
      });
      await page.setViewportSize(MOBILE);
      await solo.signIn(page, baseURL, "Rita");
      await page.goto("/oggi");
      await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
      await waitHydrated(page.locator("main"));
      await expect.poll(() => bodies.length).toBeGreaterThan(0);
      const text = bodies.join("\n");
      expect(text).not.toContain(nest.householdId);
      expect(text).not.toContain("Giulia");
      expect(text).not.toContain("Paolo");
    } finally {
      await unpublish();
    }
  });
});

test.describe("novità · galleria", () => {
  for (const [label, viewport] of [
    ["390", MOBILE],
    ["1280", DESKTOP],
  ] as const) {
    test(`CA-10 e CA-11: righe con etichetta, icone e foglio lento a ${label} px`, async ({
      page,
    }) => {
      await page.setViewportSize(viewport);
      await page.goto("/design-system");
      const rows = page.getByTestId("ds-novita-riga");
      await waitHydrated(rows);
      // The label sits between the text and the arrow.
      const row = rows.getByRole("link").first();
      await expect(row.locator(".etichetta--allerta")).toHaveText("1 nuova");
      const order = await row.evaluate((node) =>
        Array.from(node.children).map(
          (child) => child.getAttribute("class") ?? "",
        ),
      );
      const at = (part: string) =>
        order.findIndex((value) => value.includes(part));
      expect(at("riga-lista__testo")).toBeLessThan(at("riga-lista__etichetta"));
      expect(at("riga-lista__etichetta")).toBeLessThan(
        at("riga-lista__freccia"),
      );
      await expect(
        rows.getByRole("link").nth(1).locator(".etichetta--allerta"),
      ).toHaveText("3 nuove");
      // The entry of the list of the computer.
      await expect(
        page
          .getByTestId("ds-novita-voce")
          .locator(".elenco-impostazioni__voce .etichetta--allerta"),
      ).toHaveText("2 nuove");
      // The icons exist in the sprite and the big one is 32 px.
      for (const name of ["megaphone", "lightbulb"]) {
        await expect(page.locator(`symbol#i-${name}`)).toHaveCount(1);
      }
      const xl = page.getByTestId("ds-novita-icone").locator("svg.icona--xl");
      await expect(xl).toHaveCount(1);
      expect(await xl.boundingBox()).toMatchObject({ width: 32, height: 32 });
      // slowEntrance adds the class of the shape in use.
      await page.getByTestId("ds-novita-lento-apri").click();
      const dialog = page.getByTestId("ds-novita-lento");
      await expect(dialog).toHaveClass(
        label === "390" ? /foglio--lento/ : /modale--lento/,
      );
      await expect(page.getByTestId("velo")).toHaveClass(/velo--lento/);
    });
  }

  test("CA-10: con il movimento normale il foglio lento entra in 420 ms con --curva-entrata", async ({
    page,
  }) => {
    await page.setViewportSize(MOBILE);
    await page.emulateMedia({ reducedMotion: "no-preference" });
    await page.goto("/design-system");
    await waitHydrated(page.getByTestId("ds-novita-lento-apri"));
    await page.getByTestId("ds-novita-lento-apri").click();
    const animation = await page
      .getByTestId("ds-novita-lento")
      .evaluate((node) => {
        const style = getComputedStyle(node);
        return [style.animationDuration, style.animationTimingFunction];
      });
    expect(animation[0]).toBe("0.42s");
    expect((animation[1] ?? "").replace(/\s/g, "")).toBe(
      "cubic-bezier(0.22,1,0.36,1)",
    );
  });

  test("CA-8: con il movimento ridotto il foglio entra in dissolvenza di 200 ms", async ({
    page,
  }) => {
    await page.setViewportSize(MOBILE);
    await page.emulateMedia({ reducedMotion: "reduce" });
    await page.goto("/design-system");
    await waitHydrated(page.getByTestId("ds-novita-lento-apri"));
    await page.getByTestId("ds-novita-lento-apri").click();
    const animation = await page
      .getByTestId("ds-novita-lento")
      .evaluate((node) => {
        const style = getComputedStyle(node);
        return [style.animationName, style.animationDuration];
      });
    expect(animation).toEqual(["appare", "0.2s"]);
  });

  test("il foglio «Che cosa c'è di nuovo»: titolo, righe, ringraziamento e «Ho capito» con il fuoco", async ({
    page,
  }) => {
    await page.setViewportSize(MOBILE);
    await page.goto("/design-system");
    await waitHydrated(page.getByTestId("ds-novita-foglio-apri"));
    await page.getByTestId("ds-novita-foglio-apri").click();
    const dialog = page.getByRole("dialog", { name: "Che cosa c'è di nuovo" });
    await expect(dialog).toBeVisible();
    await expect(dialog.getByRole("heading", { level: 2 })).toHaveText(
      "Che cosa c'è di nuovo",
    );
    await expect(dialog.locator(".novita-righe > li")).toHaveCount(3);
    await expect(dialog.locator(".novita-righe__grazie")).toHaveText(
      "Grazie a Laura, che ha proposto le ricette.",
    );
    await expect(
      dialog.getByRole("link", { name: "Tutte le novità", exact: true }),
    ).toHaveAttribute("href", "/impostazioni/novita");
    await expect(
      dialog.getByRole("button", { name: "Ho capito", exact: true }),
    ).toBeFocused();
    await page.keyboard.press("Escape");
    await expect(dialog).toHaveCount(0);
  });
});
