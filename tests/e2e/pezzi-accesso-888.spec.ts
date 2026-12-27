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
import {
  createThrowawayUser,
  throwawayConfigured,
  throwawaySkipReason,
} from "../fixtures/throwaway-user";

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
      // Phone: the phrase heads the night top (a `p` here: the gallery has
      // its own h1; on the pages it is the h1).
      await expect(frame.locator(".entrata__frase")).toHaveText(
        "La casa,in un posto solo.",
      );
      await expect(frame.locator(".entrata__frase")).toBeVisible();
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

  // The gallery rows are static (no countdown since 6ff1756d): the wait is
  // proved on `ds-attesa`, the ready state on `ds-attesa-pronta`.
  test("ListRow waiting: resta focalizzabile e non agisce", async ({
    page,
  }) => {
    const row = tid(page, "ds-riga-attesa");
    await expect(row).toHaveAttribute("aria-disabled", "true");
    await expect(row).not.toHaveAttribute("disabled", /.*/);
    await expect(row).toHaveAccessibleDescription(
      /Puoi chiederla tra 40 second/,
    );
    await row.focus();
    await expect(row).toBeFocused();
  });

  // The live region says «Puoi chiederla di nuovo.» only when `waiting` goes
  // from true to false (`WaitingAnnouncement`: nothing is said at the first
  // render). The static gallery rows never make that change, so the
  // announcement itself cannot be proved here: it needs a page that uses the
  // countdown (A20, #553). Here: the ready row is active, has no note, and its
  // region is there and silent (no announcement without a change).
  test("ListRow ready: riga attiva, senza nota, regione viva presente e muta", async ({
    page,
  }) => {
    const row = tid(page, "ds-riga-attesa-pronta");
    await expect(row).not.toHaveAttribute("aria-disabled", "true");
    await expect(row.locator(".riga-lista__info")).toHaveCount(0);
    const status = tid(page, "ds-attesa-pronta").getByRole("status");
    await expect(status).toHaveAttribute("aria-live", "polite");
    await expect(status).toHaveText("");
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
    const apple = root.getByRole("button", {
      name: "Continua con Apple",
      exact: true,
    });
    const mark = apple.locator("svg.marchio-fornitore");
    await expect(mark).toHaveAttribute("aria-hidden", "true");
    await expect(mark).toHaveCSS("width", "20px");
    await expect(mark).toHaveCSS("height", "20px");
    // Google has no sign until the official file is in the repository (§1.4):
    // no drawing is invented, the button shows its text only.
    const google = root.getByRole("button", {
      name: "Continua con Google",
      exact: true,
    });
    await expect(google).toBeVisible();
    await expect(google.locator("svg")).toHaveCount(0);
    await expect(google.locator("img")).toHaveCount(0);
  });

  test("AccessFrame: il marchio sta a sinistra, come la frase", async ({
    page,
  }, info) => {
    const frame = tid(page, "ds-accesso-cornice-entrata").locator(
      ".accesso-cornice",
    );
    await frame.scrollIntoViewIfNeeded();
    const desktop = info.project.name !== "mobile";
    const mark = frame.locator(
      desktop
        ? ".accesso-cornice__marchio svg.marchio__intero"
        : ".entrata__marchio svg.marchio__intero",
    );
    const phrase = frame.locator(
      desktop ? ".accesso-cornice__frase" : ".entrata__frase",
    );
    await expect(mark).toBeVisible();
    const markBox = (await mark.first().boundingBox())!;
    const phraseBox = (await phrase.boundingBox())!;
    expect(Math.abs(markBox.x - phraseBox.x)).toBeLessThanOrEqual(2);
  });

  test("AccessFrame senza freccia: la barra c'è lo stesso, con l'area sicura", async ({
    page,
  }, info) => {
    const frame = tid(page, "ds-accesso-cornice-senza-freccia").locator(
      ".accesso-cornice",
    );
    const bar = frame.locator(".accesso-pagina__barra");
    await expect(bar).toHaveCount(1);
    if (info.project.name === "mobile") {
      await expect(bar).toHaveCSS("min-height", "44px");
      await expect(bar).toHaveCSS("margin-top", "14px");
    }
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
  // The build minifies the values («.9s», «-.02em», a hex colour with alpha):
  // they are read as the browser uses them, not as strings.
  const values = await page.evaluate(() => {
    const probe = document.createElement("div");
    document.body.append(probe);
    const used = (property: string, name: string) => {
      probe.style.setProperty(property, `var(${name})`);
      const value = getComputedStyle(probe).getPropertyValue(property);
      probe.style.removeProperty(property);
      return value;
    };
    const result = {
      entrataSize: used("font-size", "--text-titolo-entrata-size"),
      entrataLine: used("line-height", "--text-titolo-entrata-line"),
      accessoSize: used("font-size", "--text-titolo-accesso-size"),
      accessoLine: used("line-height", "--text-titolo-accesso-line"),
      tracking: used("letter-spacing", "--text-titolo-accesso-tracking"),
      modulo: used("width", "--size-modulo-accesso"),
      velo: used("background-color", "--color-velo-scena"),
      marchio: used("transition-duration", "--durata-entrata-marchio"),
      frase: used("transition-duration", "--durata-entrata-frase"),
      foglio: used("transition-duration", "--durata-entrata-foglio"),
    };
    probe.remove();
    return result;
  });
  expect(values.entrataSize).toBe("36px");
  expect(values.entrataLine).toBe("40px");
  expect(values.accessoSize).toBe("40px");
  expect(values.accessoLine).toBe("46px");
  // −0,02 em on the 16 px of the probe
  expect(parseFloat(values.tracking)).toBeCloseTo(-0.32, 1);
  expect(values.modulo).toBe("384px");
  const [r, g, b, a] = values.velo.match(/[\d.]+/g)!.map(Number);
  expect([r, g, b]).toEqual([11, 42, 49]);
  expect(a).toBeCloseTo(0.88, 1);
  expect(values.marchio).toBe("1.1s");
  expect(values.frase).toBe("0.9s");
  expect(values.foglio).toBe("1s");
});

test.describe("CA-2 · C3 e C7: destinazione e pulizia dei dati del dispositivo", () => {
  test("C3: il controllo dei consensi è spento di default, chi entra non finisce in /accesso/consensi", async ({
    page,
    baseURL,
  }) => {
    test.skip(!throwawayConfigured(), throwawaySkipReason);
    const user = await createThrowawayUser("Carla");
    try {
      await user.signInContext(page.context(), baseURL as string);
      // `redirectIfSignedIn` uses `resolveDestination` without `checkConsents`:
      // a signed-in person without a Nest goes to the onboarding, whatever the
      // state of their consents (the page of the consents is not there yet).
      await page.goto("/accesso");
      await expect(page).toHaveURL(/\/onboarding$/);
      expect(new URL(page.url()).pathname).not.toBe(CONSENTS_PATH);
    } finally {
      await user.remove();
    }
  });

  test("C7: la pagina di accesso cancella la mail portata da un passo all'altro e lascia la prova dell'entrata", async ({
    page,
  }) => {
    await page.addInitScript(() => {
      // Only the first load: the second must not put the keys back.
      if (window.sessionStorage.getItem("test-seeded")) return;
      window.sessionStorage.setItem("test-seeded", "1");
      window.sessionStorage.setItem("fn-accesso-mail", "carla@example.test");
      window.localStorage.setItem("fn-accesso-entrata", "1");
    });
    await page.goto("/accesso");
    await expect
      .poll(() =>
        page.evaluate(() => window.sessionStorage.getItem("fn-accesso-mail")),
      )
      .toBeNull();
    // It says only that the entrance was already shown: it survives.
    expect(
      await page.evaluate(() =>
        window.localStorage.getItem("fn-accesso-entrata"),
      ),
    ).toBe("1");
  });
});
