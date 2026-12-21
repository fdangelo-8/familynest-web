import { expect, test, type Page, type Request } from "@playwright/test";
import {
  SPACE_CATALOG,
  buildSpacesView,
  type SpacesRead,
} from "../../src/components/spazi/model";
import { signInAs, skipReason, usersConfigured } from "../fixtures/auth";

// A16 · Spazi (#549). The model is a pure function (no browser); the page
// checks run on the seeded users A (Nest A) and B (Nest B).

const ALL = SPACE_CATALOG.map((entry) => entry.href);
const hrefOf = (id: string) =>
  SPACE_CATALOG.find((entry) => entry.id === id)!.href;

const NEST_A: SpacesRead = {
  ok: true,
  pets: ["Biscotto", "Miele"],
  children: [
    { name: "Sofia", ideas: 5 },
    { name: "Tommaso", ideas: 3 },
  ],
};
const NEST_B: SpacesRead = { ok: true, pets: [], children: [] };

const names = (items: { name: string }[]) => items.map((item) => item.name);

test.describe("modello: visibilità, tessere e righe", () => {
  test("CA-6: tutti gli spazi con la rotta, Nest A", () => {
    const view = buildSpacesView({ routes: ALL, read: NEST_A });
    expect(names(view.tiles)).toEqual([
      "Animali",
      "Ricette",
      "Pasti",
      "Liste da riusare",
    ]);
    expect(names(view.rows)).toEqual([
      "Compleanni",
      "Liste dei desideri",
      "Documenti",
      "Contatti",
      "Luoghi",
    ]);
    expect(view.intro).toBe(true);
    expect(view.note).toBeNull();
  });

  test("CA-7: Nest B, senza animali né figli, e la frase «senza figli»", () => {
    const view = buildSpacesView({ routes: ALL, read: NEST_B });
    expect(names(view.tiles)).toEqual([
      "Ricette",
      "Pasti",
      "Liste da riusare",
      "Compleanni",
    ]);
    expect(names(view.rows)).toEqual(["Documenti", "Contatti", "Luoghi"]);
    expect(view.note).toContain(
      "Senza figli non ci sono le liste dei desideri",
    );
  });

  test("CA-8: solo Animali e Liste dei desideri", () => {
    const routes = [hrefOf("pets"), hrefOf("wishlists")];
    const a = buildSpacesView({ routes, read: NEST_A });
    expect(names(a.tiles)).toEqual(["Animali", "Liste dei desideri"]);
    expect(a.rows).toEqual([]);
    const b = buildSpacesView({ routes, read: NEST_B });
    expect(b.state).toBe("none");
    expect(b.tiles).toEqual([]);
    expect(b.rows).toEqual([]);
    expect(b.intro).toBe(false);
  });

  test("nessuna rotta: nessuno spazio, nessuna frase in cima", () => {
    const view = buildSpacesView({ routes: [], read: NEST_A });
    expect(view.state).toBe("none");
    expect(view.intro).toBe(false);
    expect(view.note).toBeNull();
  });

  test("CA-9: senza Animali, Compleanni è la quarta tessera", () => {
    const routes = ALL.filter((href) => href !== hrefOf("pets"));
    const view = buildSpacesView({ routes, read: NEST_A });
    expect(names(view.tiles)).toEqual([
      "Ricette",
      "Pasti",
      "Liste da riusare",
      "Compleanni",
    ]);
    expect(names(view.tiles)).not.toContain("Animali");
  });

  test("CA-10: la riga sotto di Animali", () => {
    const view = buildSpacesView({ routes: ALL, read: NEST_A });
    expect(view.tiles[0]!.line).toBe("Biscotto e Miele");
    const one = buildSpacesView({
      routes: ALL,
      read: { ...NEST_A, pets: ["Biscotto"] } as SpacesRead,
    });
    expect(one.tiles[0]!.line).toBe("Biscotto");
  });

  test("CA-11: la riga sotto di Liste dei desideri", () => {
    const line = (children: { name: string; ideas: number }[]) =>
      buildSpacesView({
        routes: ALL,
        read: { ok: true, pets: [], children },
      }).rows.find((row) => row.name === "Liste dei desideri")?.line;
    expect(
      line([
        { name: "Sofia", ideas: 5 },
        { name: "Tommaso", ideas: 3 },
      ]),
    ).toBe("Sofia: 5 idee · Tommaso: 3 idee");
    expect(
      line([
        { name: "Sofia", ideas: 1 },
        { name: "Tommaso", ideas: 0 },
      ]),
    ).toBe("Sofia: 1 idea");
    expect(
      line([
        { name: "Sofia", ideas: 0 },
        { name: "Tommaso", ideas: 0 },
      ]),
    ).toBeNull();
  });
});

test.describe("modello: computer", () => {
  test("CA-17: quattro tessere (anche a 1440 px) e sotto le righe di «Altri spazi»", () => {
    // The page draws `view.tiles` in one `TileGrid columns={4}` (four columns
    // from 900 px) and `view.rows` under the title «Altri spazi».
    const view = buildSpacesView({ routes: ALL, read: NEST_A });
    expect(view.tiles).toHaveLength(4);
    expect(names(view.rows)).toEqual([
      "Compleanni",
      "Liste dei desideri",
      "Documenti",
      "Contatti",
      "Luoghi",
    ]);
  });
});

test.describe("modello: errore", () => {
  test("CA-12: lettura fallita, spazi come righe senza riga sotto", () => {
    const view = buildSpacesView({
      routes: [hrefOf("pets"), hrefOf("wishlists")],
      read: { ok: false },
    });
    expect(view.failed).toBe(true);
    expect(view.state).toBe("error");
    expect(view.tiles).toEqual([]);
    expect(names(view.rows)).toEqual(["Animali", "Liste dei desideri"]);
    expect(view.rows.every((row) => row.line === null)).toBe(true);
    expect(view.intro).toBe(false);
  });

  test("CA-13: un errore a metà non dà mai una vista con un pezzo mancante", async () => {
    // The reader returns `{ ok: false }` for any failed read; the model never
    // builds a view from it (`ok: false` is the only shape without data).
    const view = buildSpacesView({ routes: ALL, read: { ok: false } });
    expect(view.failed).toBe(true);
    expect(view.tiles).toEqual([]);
  });
});

// ---------------------------------------------------------------- the page

const isDesktop = (name: string) => name === "desktop";

async function open(page: Page, baseURL: string | undefined, key: "A" | "B") {
  test.skip(!usersConfigured(key), skipReason(key));
  await signInAs(page.context(), baseURL as string, key);
  await page.goto("/spazi");
  await expect(page.getByRole("main")).toBeVisible();
}

test.describe("pagina /spazi", () => {
  // A15 (#548): «Liste dei desideri» has its page, so it is the only space.
  test("CA-1, CA-3, CA-4: «Liste dei desideri» porta a /liste-desideri, nessun vecchio spazio, «Il tuo Nest» porta a /nest", async ({
    page,
    baseURL,
  }) => {
    await open(page, baseURL, "A");
    const main = page.getByRole("main");
    const wishlists = main.getByRole("link", { name: /^Liste dei desideri/ });
    await expect(wishlists).toHaveAttribute("href", "/liste-desideri");
    // «Il tuo Nest»: the row in the page on the phone, the sidebar on a computer.
    const link = page.getByRole("link", { name: /^Il tuo Nest/ }).first();
    await expect(link).toHaveAttribute("href", "/nest");
    await expect(main.getByText("In arrivo")).toHaveCount(0);
    await expect(main.getByRole("button")).toHaveCount(0);
    await expect(
      main.getByRole("heading", { name: "Altri spazi" }),
    ).toHaveCount(0);
    // None of the old catalogue (CA-3): no link to `/spazi/<space>`.
    const hrefs = await main
      .getByRole("link")
      .evaluateAll((links) =>
        links.map((a) => (a as HTMLAnchorElement).getAttribute("href")),
      );
    expect(hrefs.filter((href) => /^\/spazi\//.test(href ?? ""))).toEqual([]);
    await link.click();
    await expect(page).toHaveURL(/\/nest$/);
  });

  // A15 (#548): with the page of the wish lists Spazi reads the names of the
  // children and the count of the ideas, nothing else.
  test("CA-2: Marco, la pagina legge nomi e conteggi dei figli e non tocca prenotazioni, link né titoli delle idee", async ({
    page,
    baseURL,
  }) => {
    test.skip(!usersConfigured("A"), skipReason("A"));
    const seen: string[] = [];
    page.on("request", (request: Request) => {
      if (["fetch", "xhr"].includes(request.resourceType())) {
        seen.push(request.url());
      }
    });
    await signInAs(page.context(), baseURL as string, "A");
    await page.goto("/spazi");
    await expect(
      page.getByRole("main").getByRole("link", { name: /^Liste dei desideri/ }),
    ).toBeVisible();
    await page.waitForLoadState("networkidle");
    for (const table of [
      "wishlist_reservations",
      "wishlist_share_links",
      "wishlist_items?select=title",
    ]) {
      expect(seen.filter((url) => url.includes(`/rest/v1/${table}`))).toEqual(
        [],
      );
    }
    for (const url of seen) {
      expect(url).not.toMatch(/giver_name|private_note|birth_date/);
    }
  });

  test("CA-16: l'adulto del Nest B non riceve nomi di membri del Nest A (documento e fetch)", async ({
    page,
    baseURL,
  }) => {
    test.skip(!usersConfigured("B"), skipReason("B"));
    const bodies: Promise<string>[] = [];
    const urls: string[] = [];
    page.on("response", (response) => {
      const type = response.request().resourceType();
      if (["document", "fetch", "xhr"].includes(type)) {
        urls.push(response.url());
        bodies.push(response.text().catch(() => ""));
      }
    });
    await signInAs(page.context(), baseURL as string, "B");
    await page.goto("/spazi");
    await expect(
      page.getByRole("link", { name: /^Il tuo Nest/ }).first(),
    ).toBeVisible();
    await page.waitForLoadState("networkidle");
    const all = (await Promise.all(bodies)).join("\n");
    expect(all.length).toBeGreaterThan(0);
    for (const name of [
      "Marco",
      "Laura",
      "Sofia",
      "Tommaso",
      "Biscotto",
      "Miele",
    ]) {
      expect(all).not.toContain(name);
    }
    const text = await page.getByRole("main").innerText();
    expect(text).not.toMatch(/Marco|Laura|Sofia|Tommaso|Biscotto|Miele/);
  });

  // A13 (#546, CA-39): «Il tuo Nest» has no «Spazi» row any more; on a phone
  // the way back is «Indietro» to /spazi, on the computer the top bar has no
  // arrow. In both cases «Esplora» is not in the page.
  test("link ex Esplora: da Il tuo Nest si torna a «Spazi» (/spazi) con «Indietro» sul telefono, senza «Esplora»", async ({
    page,
    baseURL,
  }, testInfo) => {
    await open(page, baseURL, "A");
    await page.goto("/nest");
    const main = page.getByRole("main");
    await expect(
      main.getByRole("heading", { level: 2, name: "Persone 3" }),
    ).toBeVisible();
    await expect(page.getByText(/Esplora/)).toHaveCount(0);
    if (isDesktop(testInfo.project.name)) {
      await expect(
        page.getByRole("link", { name: "Indietro", exact: true }),
      ).toHaveCount(0);
      return;
    }
    const back = page.getByRole("link", { name: "Indietro", exact: true });
    await expect(back).toHaveAttribute("href", "/spazi");
    await back.click();
    await expect(page).toHaveURL(/\/spazi$/);
  });

  test("CA-5: a 390 px la voce Spazi ha aria-current e nessun punto", async ({
    page,
    baseURL,
  }, testInfo) => {
    test.skip(isDesktop(testInfo.project.name), "solo a 390 px");
    await open(page, baseURL, "A");
    const nav = page.getByRole("navigation", {
      name: "Navigazione principale",
    });
    const entry = nav.getByRole("link", { name: "Spazi", exact: true });
    await expect(entry).toHaveAttribute("aria-current", "page");
    await expect(entry).toHaveAccessibleName("Spazi");
    // No news dot: neither the dot nor the «ci sono novità» name.
    await expect(nav.locator(".barra-basso__punto")).toHaveCount(0);
    await expect(nav.getByRole("link", { name: /novità/ })).toHaveCount(0);
    // Only the Spazi entry is the current page.
    await expect(nav.locator('[aria-current="page"]')).toHaveCount(1);
  });

  test("CA-14, CA-15: a 1280 px titolo «Spazi», un solo h1, «Il tuo Nest» verso /nest", async ({
    page,
    baseURL,
  }, testInfo) => {
    test.skip(!isDesktop(testInfo.project.name), "solo a 1280 px");
    await open(page, baseURL, "A");
    await expect(page.getByRole("heading", { level: 1 })).toHaveCount(1);
    await expect(page.getByRole("heading", { level: 1 })).toHaveText("Spazi");
    await expect(
      page.getByRole("button", { name: "Nuovo impegno" }),
    ).toHaveCount(0);
    await expect(page.getByRole("link", { name: "Nuovo impegno" })).toHaveCount(
      0,
    );
    // The top bar writes the title «Spazi».
    await expect(page.getByTestId("barra-alto")).toContainText("Spazi");
    // A15 (#548): «Liste dei desideri» has its page, so «Il tuo Nest» is only
    // in the sidebar (CA-1, question 6).
    await expect(
      page.getByRole("main").getByRole("link", { name: /^Liste dei desideri/ }),
    ).toHaveAttribute("href", "/liste-desideri");
    await expect(
      page.getByRole("main").getByRole("link", { name: /^Il tuo Nest/ }),
    ).toHaveCount(0);
    await expect(
      page
        .getByTestId("barra-laterale")
        .getByRole("link", { name: /Il tuo Nest/ }),
    ).toHaveAttribute("href", "/nest");
    await expect(page.getByRole("link", { name: "Indietro" })).toHaveCount(0);
  });

  test("CA-18: a 1280 px nessun titolo «Esplora» finché nessuno dei suoi spazi ha la rotta", async ({
    page,
    baseURL,
  }, testInfo) => {
    test.skip(!isDesktop(testInfo.project.name), "solo a 1280 px");
    await open(page, baseURL, "A");
    await expect(
      page.getByRole("heading", { name: "Esplora", exact: true }),
    ).toHaveCount(0);
  });
});
