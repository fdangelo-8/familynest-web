import { expect, test, type Page } from "@playwright/test";
import {
  CONSENTS_PATH,
  consentsPath,
  requiredConsentsMissing,
} from "../../src/lib/auth/consents-path";
import { safeNextPath } from "../../src/lib/auth/safe-next";
import {
  cookieOptionsFor,
  isSharedDevice,
  isSharedDeviceValue,
} from "../../src/lib/auth/shared-device";
import { waitHydrated } from "../fixtures/esplora";

// #888: pieces shared by the access pages (A20, #553) on the gallery of
// `/design-system`, and the two security criteria of the requirement that
// belong to shared code: S1 (the address of the consents page) and S6 (the
// shared phone).

const tid = (page: Page, id: string) => page.getByTestId(id);

test.describe("CA-2 · S1: l'indirizzo dei consensi lo costruisce solo la destinazione", () => {
  test("safeNextPath non accetta /accesso/consensi arrivato da fuori", () => {
    for (const raw of [
      "/accesso/consensi",
      "/accesso/consensi?next=/oggi",
      "/accesso/%63onsensi",
      "/oggi/../accesso/consensi",
      "/accesso/./consensi",
    ]) {
      expect(safeNextPath(raw), raw).toBeNull();
    }
  });

  test("dominio esterno, //, /\\, forme codificate, javascript: e /invito/<codice> restano fuori", () => {
    const token = "a".repeat(64);
    for (const raw of [
      "https://example.org/oggi",
      "//example.org",
      "/\\example.org",
      "/%2F%2Fexample.org",
      "javascript:alert(1)",
      `/invito/${token}`,
      "/auth/callback",
    ]) {
      expect(safeNextPath(raw), raw).toBeNull();
    }
  });

  test("consentsPath tiene solo un next sicuro, codificato", () => {
    expect(consentsPath()).toBe(CONSENTS_PATH);
    expect(consentsPath(null)).toBe(CONSENTS_PATH);
    expect(consentsPath("/oggi")).toBe("/accesso/consensi?next=%2Foggi");
    expect(consentsPath("/invito/colore")).toBe(
      "/accesso/consensi?next=%2Finvito%2Fcolore",
    );
    for (const raw of [
      "https://example.org",
      "//example.org",
      "/accesso/consensi",
      "/accesso/consensi?next=/oggi",
      `/invito/${"b".repeat(64)}`,
      "javascript:alert(1)",
    ]) {
      expect(consentsPath(raw), raw).toBe(CONSENTS_PATH);
    }
  });

  test("requiredConsentsMissing: solo un falso esplicito manda ai consensi", () => {
    expect(requiredConsentsMissing([{ required_ok: false }])).toBe(true);
    expect(requiredConsentsMissing([{ required_ok: true }])).toBe(false);
    expect(requiredConsentsMissing([])).toBe(false);
    expect(requiredConsentsMissing(null)).toBe(false);
    expect(requiredConsentsMissing(undefined)).toBe(false);
  });
});

test.describe("CA-2 · S6: telefono condiviso", () => {
  test("il cookie conta solo con il valore esatto 1", () => {
    expect(isSharedDeviceValue("1")).toBe(true);
    for (const raw of ["0", "", " 1", "1 ", "true", "01", "11", null]) {
      expect(isSharedDeviceValue(raw), String(raw)).toBe(false);
    }
    const store = (value?: string) => ({
      get: (name: string) =>
        name === "fn-telefono-condiviso" && value !== undefined
          ? { value }
          : undefined,
    });
    expect(isSharedDevice(store("1"))).toBe(true);
    expect(isSharedDevice(store("true"))).toBe(false);
    expect(isSharedDevice(store())).toBe(false);
  });

  test("sul telefono condiviso i cookie non hanno scadenza, anche a ogni rinnovo", () => {
    const base = { path: "/", maxAge: 400 * 24 * 3600, sameSite: "lax" };
    const shared = cookieOptionsFor(base, true);
    expect(shared).toEqual({ path: "/", sameSite: "lax" });
    // The same call on a renewal: still no expiry.
    expect(
      cookieOptionsFor({ ...base, expires: new Date(Date.now() + 1e9) }, true),
    ).toEqual({ path: "/", sameSite: "lax" });
    // A personal phone keeps the lifetime.
    expect(cookieOptionsFor(base, false)).toEqual(base);
  });

  test("la cancellazione di un cookie resta una cancellazione", () => {
    const del = { path: "/", maxAge: 0, expires: new Date(0) };
    expect(cookieOptionsFor(del, true)).toEqual(del);
    const past = { path: "/", expires: new Date(Date.now() - 1000) };
    expect(cookieOptionsFor(past, true)).toEqual(past);
  });
});

test.describe("CA-1: pezzi nella galleria", () => {
  test.beforeEach(async ({ page }) => {
    await page.goto("/design-system");
    await waitHydrated(tid(page, "ds-consensi"));
  });

  test("AccessFrame: due metà dal computer, la scena è aria-hidden", async ({
    page,
  }, info) => {
    const frame = tid(page, "ds-accesso-cornice-entrata").locator(
      ".accesso-cornice",
    );
    await frame.scrollIntoViewIfNeeded();
    const scene = frame.locator(".accesso-cornice__scena");
    await expect(scene).toHaveAttribute("aria-hidden", "true");
    if (info.project.name === "mobile") {
      await expect(scene).toBeHidden();
      // Phone: the phrase is the only h1 of the example.
      await expect(
        frame.getByRole("heading", {
          level: 1,
          name: "La casa, in un posto solo.",
        }),
      ).toBeVisible();
      return;
    }
    await expect(scene).toBeVisible();
    const sceneBox = (await scene.boundingBox())!;
    const moduleBox = (await frame
      .locator(".accesso-cornice__modulo")
      .boundingBox())!;
    // 9fr / 7fr of the width.
    expect(sceneBox.width / (sceneBox.width + moduleBox.width)).toBeCloseTo(
      9 / 16,
      2,
    );
    await expect(scene).toHaveCSS("position", "sticky");
    // On the computer the phone h1 is not there: the page puts its own.
    await expect(frame.getByRole("heading", { level: 1 })).toHaveCount(0);
    const group = frame.locator(".accesso-cornice__gruppo");
    await expect(group).toHaveCSS("width", "384px");
  });

  test("AccessFrame: la frase e la riga della scena sono quelle passate", async ({
    page,
  }) => {
    const scene = tid(page, "ds-accesso-cornice-pagina").locator(
      ".accesso-cornice__scena",
    );
    await expect(scene.locator(".accesso-cornice__frase")).toHaveText(
      "Succede.",
    );
    await expect(scene.locator(".accesso-cornice__riga")).toHaveText(
      "Scegli una nuova password.",
    );
  });

  test("ConsentGroup: tre spunte spente, legenda nascosta «Consensi»", async ({
    page,
  }) => {
    const root = tid(page, "ds-consensi");
    const group = root.getByRole("group", { name: "Consensi" });
    await expect(group).toBeVisible();
    const boxes = root.getByRole("checkbox");
    await expect(boxes).toHaveCount(3);
    for (let i = 0; i < 3; i++) {
      await expect(boxes.nth(i)).toHaveAttribute("aria-checked", "false");
    }
  });

  test("ConsentGroup: i link stanno fuori dalla label, si aprono in una scheda nuova e non cambiano la spunta", async ({
    page,
  }) => {
    const root = tid(page, "ds-consensi");
    for (const [name, href] of [
      ["Informativa", "/privacy"],
      ["Termini", "/termini"],
    ] as const) {
      const link = root.getByRole("link", { name, exact: true });
      await expect(link).toHaveAttribute("href", href);
      await expect(link).toHaveAttribute("target", "_blank");
      await expect(link).toHaveAttribute("rel", "noopener noreferrer");
      await expect(root.locator("label").getByRole("link")).toHaveCount(0);
    }
    const first = root.getByRole("checkbox").first();
    // The page does not move: the click is stopped before it opens the tab.
    await root
      .getByRole("link", { name: "Informativa", exact: true })
      .evaluate((el) =>
        el.addEventListener("click", (event) => event.preventDefault()),
      );
    await root.getByRole("link", { name: "Informativa", exact: true }).click();
    await expect(first).toHaveAttribute("aria-checked", "false");
  });

  test("ConsentGroup: il titolo mette e toglie la spunta, la nota è la descrizione", async ({
    page,
  }) => {
    const root = tid(page, "ds-consensi");
    const news = root.getByRole("checkbox", {
      name: "Mandatemi le novità dell'app per mail",
    });
    await root.getByText("Mandatemi le novità dell'app per mail").click();
    await expect(news).toHaveAttribute("aria-checked", "true");
    await expect(news).toHaveAccessibleDescription(
      "Facoltativo. Al massimo una al mese. Puoi smettere quando vuoi.",
    );
    await news.focus();
    await page.keyboard.press("Space");
    await expect(news).toHaveAttribute("aria-checked", "false");
  });

  test("ConsentGroup: la riga sola non ha legenda", async ({ page }) => {
    const root = tid(page, "ds-consenso-solo");
    await expect(root.getByRole("checkbox")).toHaveAccessibleDescription(
      "Non resti dentro a lungo: ti chiediamo di nuovo la password più spesso.",
    );
    await expect(root.locator("legend")).toHaveCount(0);
  });

  test("ListRow waiting: resta focalizzabile e non agisce, poi si annuncia una volta", async ({
    page,
  }) => {
    const row = tid(page, "ds-riga-attesa");
    await expect(row).toHaveAttribute("aria-disabled", "true");
    await expect(row).not.toHaveAttribute("disabled", /.*/);
    await expect(row).toHaveAccessibleDescription(
      /Puoi chiederla tra \d+ second/,
    );
    await row.focus();
    await expect(row).toBeFocused();
    // Ready again: the note goes, the live region says it once.
    const status = tid(page, "ds-attesa").getByRole("status");
    await expect(status).toHaveText("Puoi chiederla di nuovo.", {
      timeout: 8000,
    });
    await expect(row).not.toHaveAttribute("aria-disabled", "true");
    await expect(row.locator(".riga-lista__info")).toHaveCount(0);
  });

  test("LegalLine: testo neutro e due link", async ({ page }) => {
    const line = tid(page, "ds-riga-legale");
    await expect(line).toContainText(
      "Le regole del servizio sono nei Termini d'uso. Come trattiamo i tuoi dati è scritto nell'Informativa sulla privacy.",
    );
    await expect(line).not.toContainText("accetti");
    await expect(
      line.getByRole("link", { name: "Termini d'uso" }),
    ).toHaveAttribute("href", "/termini");
    await expect(
      line.getByRole("link", { name: "Informativa sulla privacy" }),
    ).toHaveAttribute("href", "/privacy");
  });

  test("Button brandMark: marchi di 20 px, nascosti agli ausili, nome dal testo", async ({
    page,
  }) => {
    const root = tid(page, "ds-marchi-fornitori");
    for (const name of ["Continua con Apple", "Continua con Google"]) {
      const button = root.getByRole("button", { name, exact: true });
      const mark = button.locator("svg.marchio-fornitore");
      await expect(mark).toHaveAttribute("aria-hidden", "true");
      await expect(mark).toHaveCSS("width", "20px");
      await expect(mark).toHaveCSS("height", "20px");
    }
    await expect(
      root.locator("svg.marchio-fornitore--google path"),
    ).toHaveCount(4);
  });

  test("CA-3: nessuna risorsa dei marchi viene da un sito esterno", async ({
    page,
  }) => {
    const external: string[] = [];
    page.on("request", (request) => {
      const url = new URL(request.url());
      if (!["localhost", "127.0.0.1"].includes(url.hostname)) {
        external.push(request.url());
      }
    });
    await page.reload();
    await waitHydrated(tid(page, "ds-consensi"));
    const base = new URL(page.url()).hostname;
    expect(external.filter((url) => new URL(url).hostname !== base)).toEqual(
      [],
    );
  });
});

test("CA-3: i token nuovi hanno i valori della specifica", async ({ page }) => {
  await page.goto("/design-system");
  const values = await page.evaluate(() => {
    const style = getComputedStyle(document.documentElement);
    return Object.fromEntries(
      [
        "--text-titolo-entrata-size",
        "--text-titolo-entrata-line",
        "--text-titolo-accesso-size",
        "--text-titolo-accesso-line",
        "--text-titolo-accesso-tracking",
        "--size-modulo-accesso",
        "--color-velo-scena",
        "--durata-entrata-marchio",
        "--durata-entrata-frase",
        "--durata-entrata-foglio",
      ].map((name) => [name, style.getPropertyValue(name).trim()]),
    );
  });
  expect(values).toEqual({
    "--text-titolo-entrata-size": "2.25rem",
    "--text-titolo-entrata-line": "2.5rem",
    "--text-titolo-accesso-size": "2.5rem",
    "--text-titolo-accesso-line": "2.875rem",
    "--text-titolo-accesso-tracking": "-0.02em",
    "--size-modulo-accesso": "384px",
    "--color-velo-scena": expect.stringMatching(
      /^rgba\(11,\s*42,\s*49,\s*0?\.88\)$/,
    ),
    "--durata-entrata-marchio": "1100ms",
    "--durata-entrata-frase": "900ms",
    "--durata-entrata-foglio": "1000ms",
  });
});
