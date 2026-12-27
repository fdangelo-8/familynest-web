import { readFileSync } from "node:fs";
import { expect, test, type Page } from "@playwright/test";
import {
  LINK_ADDRESS_COOKIE_NAME,
  LINK_ADDRESS_MAX_AGE_SECONDS,
  clearLinkAddressCookieOptions,
  decodeLinkAddress,
  encodeLinkAddress,
  linkAddressCookieOptions,
} from "../../src/lib/auth/link-address-cookie";
import {
  AUTH_LINK_LIFETIME_SECONDS,
  linkLifetimeText,
} from "../../src/lib/auth/link-lifetime";
import { BRAND, pageTitle } from "../../src/lib/brand";
import {
  maintenanceFallbackHtml,
  maintenanceSelfOrigin,
  maintenanceUntilText,
  readMaintenance,
  retryAfterSeconds,
} from "../../src/lib/maintenance";

// System pages, shared part (#868, for A23 #556): the component SystemPage in
// the gallery `/design-system/pagine-sistema/<example>`, the maintenance mode
// (second server of `playwright.config.ts` on port 3100 with `MAINTENANCE_UNTIL`
// set) and the pure helpers of `src/lib/`.

test.use({ locale: "it-IT" });

const GALLERY = "/design-system/pagine-sistema";
const MAINTENANCE_SERVER = "http://localhost:3100";

// ---------------------------------------------------------------------------
// Pure helpers
// ---------------------------------------------------------------------------

test.describe("Manutenzione: funzioni di src/lib/maintenance.ts", () => {
  // 10 January 2027, 05:00 in Rome (winter time, UTC+1)
  const now = new Date("2027-01-10T04:00:00Z");

  test("variabile vuota o assente: spenta; con un valore: accesa", () => {
    expect(readMaintenance(undefined).on).toBe(false);
    expect(readMaintenance("").on).toBe(false);
    expect(readMaintenance("   ").on).toBe(false);
    const on = readMaintenance("2027-01-10T06:30:00+01:00");
    expect(on.on).toBe(true);
    expect(on.until?.toISOString()).toBe("2027-01-10T05:30:00.000Z");
  });

  test("un valore che non è una data tiene la manutenzione accesa, senza ora", () => {
    expect(readMaintenance("presto")).toEqual({ on: true, until: null });
  });

  test("«Dovrebbe bastare…»: oggi, domani, passata o lontana", () => {
    const at = (iso: string) => new Date(iso);
    expect(maintenanceUntilText(at("2027-01-10T05:30:00Z"), now)).toBe(
      "Dovrebbe bastare fino alle 6:30.",
    );
    expect(maintenanceUntilText(at("2027-01-11T05:30:00Z"), now)).toBe(
      "Dovrebbe bastare fino a domani alle 6:30.",
    );
    expect(maintenanceUntilText(at("2027-01-10T03:00:00Z"), now)).toBeNull();
    expect(maintenanceUntilText(at("2027-01-13T05:30:00Z"), now)).toBeNull();
    expect(maintenanceUntilText(null, now)).toBeNull();
  });

  test("l'indirizzo da cui il proxy legge la pagina non si fida dell'host della richiesta", () => {
    const vercel = {
      VERCEL_URL: "familynest-abc.vercel.app",
      VERCEL_PROJECT_PRODUCTION_URL: "app.example.test",
    };
    expect(maintenanceSelfOrigin("localhost:3100", {})).toBe(
      "http://localhost:3100",
    );
    expect(maintenanceSelfOrigin("127.0.0.1:3000", {})).toBe(
      "http://127.0.0.1:3000",
    );
    expect(maintenanceSelfOrigin("familynest-abc.vercel.app", vercel)).toBe(
      "https://familynest-abc.vercel.app",
    );
    expect(maintenanceSelfOrigin("APP.example.test", vercel)).toBe(
      "https://APP.example.test",
    );
    for (const host of [
      "evil.example",
      "169.254.169.254",
      "localhost.evil.example",
      "familynest-abc.vercel.app.evil.example",
      "",
    ]) {
      expect(maintenanceSelfOrigin(host, vercel), host).toBeNull();
    }
    // With no Vercel variables (any other hosting) only the machine itself
    expect(maintenanceSelfOrigin("app.example.test", {})).toBeNull();
  });

  test("HTML di ripiego (host sconosciuto): stesse parole della pagina, nome dal marchio, niente script", () => {
    const html = maintenanceFallbackHtml(new Date("2027-01-10T05:30:00Z"), now);
    expect(html).toContain("<h1>Torniamo tra poco</h1>");
    expect(html).toContain("Lavori in corso");
    expect(html).toContain(
      `Stiamo aggiornando ${BRAND.full}. Dovrebbe bastare fino alle 6:30.`,
    );
    expect(html).toContain('lang="it"');
    expect(html).not.toMatch(/<script|<link|<style/i);
    expect(maintenanceFallbackHtml(null, now)).not.toContain("Dovrebbe");
  });

  test("Retry-After: i secondi che mancano, almeno 60", () => {
    expect(retryAfterSeconds(new Date("2027-01-10T05:00:00Z"), now)).toBe(3600);
    expect(retryAfterSeconds(new Date("2027-01-10T04:00:10Z"), now)).toBe(60);
    expect(retryAfterSeconds(new Date("2027-01-10T03:00:00Z"), now)).toBe(3600);
    expect(retryAfterSeconds(null, now)).toBe(3600);
  });
});

test.describe("Durata dei link e cookie dell'indirizzo", () => {
  test("la durata dei link è quella di Supabase (3600 s) e si dice «un'ora»", () => {
    const config = readFileSync("supabase/config.toml", "utf8");
    expect(config).toMatch(
      new RegExp(`otp_expiry\\s*=\\s*${AUTH_LINK_LIFETIME_SECONDS}\\b`),
    );
    expect(linkLifetimeText()).toBe("un'ora");
    expect(linkLifetimeText(7200)).toBe("2 ore");
    expect(linkLifetimeText(1800)).toBe("30 minuti");
  });

  test("il cookie: HttpOnly, 24 ore, nome senza riferimenti alla persona", () => {
    expect(LINK_ADDRESS_MAX_AGE_SECONDS).toBe(86400);
    expect(linkAddressCookieOptions("https://example.test")).toEqual({
      httpOnly: true,
      sameSite: "lax",
      path: "/",
      secure: true,
      maxAge: 86400,
    });
    expect(linkAddressCookieOptions("http://localhost:3000").secure).toBe(
      false,
    );
    const clear = clearLinkAddressCookieOptions("https://example.test");
    expect(clear.expires.getTime()).toBe(0);
    expect(clear).not.toHaveProperty("maxAge");
    expect(LINK_ADDRESS_COOKIE_NAME).not.toMatch(/@|mail|email/i);
  });

  test("l'indirizzo va e viene dal cookie; un valore strano non vale", () => {
    const value = encodeLinkAddress("password", "a+b:c@example.test");
    expect(decodeLinkAddress(value)).toEqual({
      kind: "password",
      email: "a+b:c@example.test",
    });
    expect(
      decodeLinkAddress(encodeLinkAddress("conferma", "x@example.test")),
    ).toEqual({ kind: "conferma", email: "x@example.test" });
    for (const bad of [
      undefined,
      "",
      "password",
      "altro:x%40example.test",
      "password:senza-chiocciola",
      "password:%E0%A4%A",
      `password:${"a".repeat(500)}@example.test`,
    ]) {
      expect(decodeLinkAddress(bad), String(bad)).toBeNull();
    }
  });
});

// ---------------------------------------------------------------------------
// SystemPage in the gallery
// ---------------------------------------------------------------------------

const PAGES = [
  {
    example: "404",
    eyebrow: "Pagina non trovata",
    title: "Qui non c'è niente",
    text: "L'indirizzo è sbagliato, oppure la pagina è stata spostata. Le tue cose sono al loro posto.",
    primary: "Torna a Oggi",
    secondary: null,
  },
  {
    example: "errore",
    eyebrow: "Errore",
    title: "Qualcosa non ha funzionato",
    text: "È un problema nostro, non tuo. Riprova tra un momento.",
    primary: "Riprova",
    secondary: null,
  },
  {
    example: "manutenzione",
    eyebrow: "Lavori in corso",
    title: "Torniamo tra poco",
    text: `Stiamo aggiornando ${BRAND.full}. Dovrebbe bastare fino alle 6:30.`,
    primary: null,
    secondary: null,
  },
  {
    example: "link-scaduto",
    eyebrow: "Invito scaduto",
    title: "Questo invito non vale più",
    text: "Gli inviti valgono 7 giorni e per una persona sola. Chiedine uno nuovo: avvisiamo Laura, che te lo manda con un tocco.",
    primary: "Chiedi un link nuovo",
    secondary: "Ho già un account: entra",
  },
  {
    example: "link-scaduto-password",
    eyebrow: "Link scaduto",
    title: "Questo link non vale più",
    text: "Il link per la password vale un'ora e si usa una volta sola. Te ne mandiamo subito uno nuovo, allo stesso indirizzo.",
    primary: "Mandami un link nuovo",
    secondary: "Torna all'accesso",
  },
] as const;

async function top(page: Page, selector: string) {
  const box = await page.locator(selector).first().boundingBox();
  expect(box, selector).not.toBeNull();
  return box as NonNullable<typeof box>;
}

test.describe("SystemPage: testi, struttura e misure delle tavole", () => {
  for (const page_ of PAGES) {
    // The expired link has two halves on a computer (#556, boards 06 and 12)
    const halves = page_.example.startsWith("link-scaduto");

    test(`${page_.example}: testi, un solo h1, un solo main`, async ({
      page,
    }, testInfo) => {
      const split = halves && testInfo.project.name === "desktop";
      const text = split
        ? page_.text.replace("con un tocco", "con un clic")
        : page_.text;
      await page.goto(`${GALLERY}/${page_.example}`);
      const main = page.getByRole("main");
      await expect(main).toHaveCount(1);
      await expect(page.getByRole("heading", { level: 1 })).toHaveCount(1);
      await expect(
        page.getByRole("heading", { level: 1, name: page_.title, exact: true }),
      ).toBeVisible();
      if (split) {
        // A clock takes the place of the eyebrow
        await expect(
          main.getByText(page_.eyebrow, { exact: true }),
        ).toBeHidden();
        await expect(main.locator(".pagina-sistema__icona")).toBeVisible();
      } else {
        await expect(
          main.getByText(page_.eyebrow, { exact: true }),
        ).toBeVisible();
      }
      await expect(main.getByText(text, { exact: true })).toBeVisible();
      if (page_.primary) {
        await expect(
          main.getByRole(page_.example === "404" ? "link" : "button", {
            name: page_.primary,
            exact: true,
          }),
        ).toBeVisible();
      } else {
        await expect(main.getByRole("button")).toHaveCount(0);
        await expect(main.getByRole("link")).toHaveCount(0);
      }
      if (page_.secondary) {
        await expect(
          main.getByRole("link", { name: page_.secondary, exact: true }),
        ).toBeVisible();
      }
      const mark = main.getByRole("img", { name: BRAND.full, exact: true });
      if (page_.example === "404") {
        // Inside the frame of the app (D-A23-2): no mark, the bars say where you are
        await expect(mark).toHaveCount(0);
        await expect(page.locator(".pagina-sistema__marchio")).toHaveCount(0);
        await expect(main).toHaveClass(/pagina-sistema--cornice/);
      } else if (split) {
        // The mark is in the scene of the left half, out of the main
        await expect(mark).toHaveCount(0);
        await expect(
          page.locator(".accesso-cornice__scena .marchio"),
        ).toBeVisible();
      } else {
        // The mark is the name of the product, not a link, not focusable
        await expect(mark).toBeVisible();
        await expect(main).not.toHaveClass(/pagina-sistema--cornice/);
      }
      await expect(main.getByRole("link", { name: BRAND.full })).toHaveCount(0);
    });

    test(`${page_.example}: il gruppo parte a 242 dall'alto e il marchio è alto 30`, async ({
      page,
    }, testInfo) => {
      test.skip(
        halves && testInfo.project.name === "desktop",
        "al computer il link scaduto è a due metà",
      );
      await page.goto(`${GALLERY}/${page_.example}`);
      await expect(page.locator(".pagina-sistema__sopra")).toBeVisible();
      const eyebrow = await top(page, ".pagina-sistema__sopra");
      expect(Math.abs(eyebrow.y - 242)).toBeLessThanOrEqual(1);
      if (page_.example !== "404") {
        const mark = await top(
          page,
          ".pagina-sistema__marchio .marchio__intero",
        );
        expect(Math.abs(mark.height - 30)).toBeLessThanOrEqual(1);
        expect(Math.abs(mark.y - 60)).toBeLessThanOrEqual(1);
      }
      // Title 30/36, 700
      const title = await page
        .getByRole("heading", { level: 1 })
        .evaluate((element) => {
          const style = getComputedStyle(element);
          return {
            size: style.fontSize,
            line: style.lineHeight,
            weight: style.fontWeight,
          };
        });
      expect(title).toEqual({ size: "30px", line: "36px", weight: "700" });
      // No horizontal scroll
      const scrollWidth = await page.evaluate(
        () => document.documentElement.scrollWidth,
      );
      const clientWidth = await page.evaluate(
        () => document.documentElement.clientWidth,
      );
      expect(scrollWidth).toBeLessThanOrEqual(clientWidth);
    });
  }

  test("telefono: pulsante a tutta larghezza (326), alto 52; link a 8 sotto, area di 44", async ({
    page,
  }, testInfo) => {
    test.skip(testInfo.project.name !== "mobile", "misure del telefono");
    await page.goto(`${GALLERY}/link-scaduto`);
    const button = page.getByRole("button", { name: "Chiedi un link nuovo" });
    const link = page.getByRole("link", { name: "Ho già un account: entra" });
    const buttonBox = (await button.boundingBox())!;
    expect(Math.abs(buttonBox.width - 326)).toBeLessThanOrEqual(1);
    expect(Math.abs(buttonBox.height - 52)).toBeLessThanOrEqual(1);
    expect(Math.abs(buttonBox.x - 32)).toBeLessThanOrEqual(1);
    // The area of the link is 44 high and starts 8 under the button
    const linkBox = (await link.boundingBox())!;
    expect(linkBox.height).toBeGreaterThanOrEqual(44);
    expect(
      Math.abs(linkBox.y - (buttonBox.y + buttonBox.height + 8)),
    ).toBeLessThanOrEqual(1);
    // Centered under the button
    const centerOf = (box: { x: number; width: number }) =>
      box.x + box.width / 2;
    expect(
      Math.abs(centerOf(linkBox) - centerOf(buttonBox)),
    ).toBeLessThanOrEqual(1);
    // 28 between the text and the button
    const text = (await page.locator(".pagina-sistema__testo").boundingBox())!;
    expect(
      Math.abs(buttonBox.y - (text.y + text.height + 28)),
    ).toBeLessThanOrEqual(1);
  });

  test("computer: il gruppo (largo 400) sta al centro, sempre a 242", async ({
    page,
  }, testInfo) => {
    test.skip(testInfo.project.name !== "desktop", "misure del computer");
    await page.goto(`${GALLERY}/404`);
    const group = (await page
      .locator(".pagina-sistema__gruppo")
      .boundingBox())!;
    expect(Math.abs(group.width - 400)).toBeLessThanOrEqual(1);
    expect(Math.abs(group.x + group.width / 2 - 640)).toBeLessThanOrEqual(1);
  });

  test("tutto con i token: nessuna misura scritta a mano nelle classi", () => {
    const css = readFileSync("src/app/components.css", "utf8");
    const start = css.indexOf("PAGINE DI SISTEMA (A23 #556");
    expect(start).toBeGreaterThan(0);
    // Only this block: it ends where another one begins, if one follows
    const next = css.indexOf("\n/* ====", start);
    const block = css
      .slice(start, next === -1 ? undefined : next)
      .replace(/\/\*[\s\S]*?\*\//g, "")
      .split("\n")
      // The widths of the media query are the one place where px are allowed
      .filter((line) => line.includes(":") && !line.includes("@media"));
    for (const line of block) {
      // Colors and sizes in px or hex are not written by hand
      expect(line, line).not.toMatch(
        /#[0-9a-f]{3,8}\b|\b\d+(\.\d+)?px\b(?!\))/i,
      );
    }
  });

  test("global-error e le pagine d'errore radice usano lo stesso documento e la stessa forma", () => {
    const globalError = readFileSync("src/app/global-error.tsx", "utf8");
    expect(globalError).toContain("RootDocument");
    expect(globalError).toContain("ErrorPage");
    expect(readFileSync("src/app/(pubblico)/error.tsx", "utf8")).toContain(
      "ErrorPage",
    );
    expect(readFileSync("src/app/onboarding/error.tsx", "utf8")).toContain(
      "ErrorPage",
    );
    const rootDocument = readFileSync(
      "src/components/ui/RootDocument/RootDocument.tsx",
      "utf8",
    );
    expect(rootDocument).toContain("data-aspetto");
    expect(rootDocument).toContain("IconSprite");
    // No technical detail on the page: it never reads `error` or `digest`
    expect(globalError).not.toMatch(/digest|error\.message/);
  });
});

test.describe("SystemPage: richieste del link scaduto e «Riprova»", () => {
  test("invito: spinner, poi «Richiesta mandata» (inattivo, il fuoco resta) con la frase per chi usa il lettore di schermo", async ({
    page,
  }) => {
    await page.goto(`${GALLERY}/link-scaduto`);
    const button = page.getByRole("button", { name: "Chiedi un link nuovo" });
    await button.focus();
    await button.click();
    await expect(button).toHaveAttribute("aria-busy", "true");
    const sent = page.getByRole("button", {
      name: "Richiesta mandata",
      exact: true,
    });
    await expect(sent).toHaveAttribute("aria-disabled", "true");
    await expect(sent).not.toHaveAttribute("aria-busy", "true");
    await expect(sent).toBeFocused();
    // Inside the main: Next adds its own live region for route changes
    const main = page.getByRole("main");
    await expect(main.getByRole("status")).toHaveText(
      "Richiesta mandata: abbiamo avvisato Laura.",
    );
    await expect(main.getByRole("alert")).toHaveCount(0);
    // A second tap does nothing while it is inactive
    await sent.click({ force: true });
    await expect(main.getByRole("status")).toHaveText(
      "Richiesta mandata: abbiamo avvisato Laura.",
    );
  });

  test("password: la frase non dice se l'account esiste", async ({ page }) => {
    await page.goto(`${GALLERY}/link-scaduto-password`);
    await page.getByRole("button", { name: "Mandami un link nuovo" }).click();
    await expect(page.getByRole("main").getByRole("status")).toHaveText(
      "Richiesta mandata. Se l'indirizzo è giusto, il link nuovo arriva tra poco.",
    );
  });

  test("richiesta non riuscita: avviso con role=alert, il pulsante torna attivo, il fuoco resta", async ({
    page,
  }) => {
    await page.goto(`${GALLERY}/link-scaduto-errore`);
    const button = page.getByRole("button", { name: "Mandami un link nuovo" });
    await button.focus();
    await button.click();
    const alert = page.getByRole("main").getByRole("alert");
    await expect(alert).toHaveText(
      "Non siamo riusciti a mandare la richiesta. Controlla la connessione e riprova.",
    );
    await expect(button).toBeEnabled();
    await expect(button).not.toHaveAttribute("aria-busy", "true");
    await expect(button).toBeFocused();
    // The alert sits between the button and the second link
    const buttonBox = (await button.boundingBox())!;
    const alertBox = (await alert.boundingBox())!;
    const linkBox = (await page
      .getByRole("link", { name: "Torna all'accesso" })
      .boundingBox())!;
    expect(alertBox.y).toBeGreaterThan(buttonBox.y + buttonBox.height);
    expect(linkBox.y).toBeGreaterThan(alertBox.y + alertBox.height);
    // It goes away when the next request starts
    await button.click();
    await expect(alert).toHaveCount(0);
  });

  test("CA-32: il titolo del browser dell'errore", async ({ page }) => {
    await page.goto(`${GALLERY}/errore`);
    await expect(page).toHaveTitle(pageTitle("Errore"));
  });

  test("errore: «Riprova» mostra lo spinner con lo stesso testo e non si tocca due volte", async ({
    page,
  }) => {
    await page.goto(`${GALLERY}/errore`);
    const retry = page.getByRole("button", { name: "Riprova", exact: true });
    const before = (await retry.boundingBox())!;
    await retry.click();
    await expect(retry).toHaveAttribute("aria-busy", "true");
    const after = (await retry.boundingBox())!;
    expect(Math.abs(after.width - before.width)).toBeLessThanOrEqual(1);
    await expect(page.getByRole("main").getByRole("alert")).toHaveCount(0);
  });
});

// ---------------------------------------------------------------------------
// Maintenance: the second server has `MAINTENANCE_UNTIL` set
// ---------------------------------------------------------------------------

test.describe("Manutenzione accesa (server con MAINTENANCE_UNTIL)", () => {
  test.skip(
    !!process.env.PLAYWRIGHT_BASE_URL,
    "Il secondo server si avvia solo con la configurazione di Playwright",
  );

  test("una pagina riceve 503, Retry-After di almeno 60 secondi e niente cache", async ({
    request,
  }) => {
    for (const path of ["/", "/accesso", "/oggi", "/pagina-che-non-c-e"]) {
      const response = await request.get(`${MAINTENANCE_SERVER}${path}`, {
        headers: { accept: "text/html" },
        maxRedirects: 0,
      });
      expect(response.status(), path).toBe(503);
      expect(
        Number(response.headers()["retry-after"]),
        path,
      ).toBeGreaterThanOrEqual(60);
      expect(response.headers()["cache-control"], path).toContain("no-store");
      expect(await response.text(), path).toContain("Torniamo tra poco");
    }
  });

  test("dati, azioni del server e route API ricevono 503 senza corpo", async ({
    request,
  }) => {
    const data = await request.get(`${MAINTENANCE_SERVER}/oggi`, {
      headers: { accept: "text/x-component", rsc: "1" },
      maxRedirects: 0,
    });
    expect(data.status()).toBe(503);
    expect(await data.text()).toBe("");
    const action = await request.post(`${MAINTENANCE_SERVER}/accesso`, {
      headers: { "next-action": "0".repeat(40), accept: "text/x-component" },
      data: "[]",
      maxRedirects: 0,
    });
    expect(action.status()).toBe(503);
    expect(await action.text()).toBe("");
    const api = await request.post(`${MAINTENANCE_SERVER}/auth/signout`, {
      maxRedirects: 0,
    });
    expect(api.status()).toBe(503);
    expect(await api.text()).toBe("");
    expect(Number(api.headers()["retry-after"])).toBeGreaterThanOrEqual(60);
  });

  test("la pagina: marchio, «Lavori in corso», titolo, testo con il nome dal marchio e l'ora; senza pulsanti", async ({
    page,
  }) => {
    const response = await page.goto(`${MAINTENANCE_SERVER}/accesso`);
    expect(response?.status()).toBe(503);
    await expect(page).toHaveTitle(pageTitle("Lavori in corso"));
    await expect(page.getByRole("heading", { level: 1 })).toHaveText(
      "Torniamo tra poco",
    );
    await expect(
      page.getByText("Lavori in corso", { exact: true }),
    ).toBeVisible();
    const text = page.locator(".pagina-sistema__testo");
    await expect(text).toContainText(`Stiamo aggiornando ${BRAND.full}.`);
    await expect(text).toContainText(
      /Dovrebbe bastare fino (alle|a domani alle) \d{1,2}:\d{2}\./,
    );
    await expect(page.getByRole("button")).toHaveCount(0);
    await expect(page.getByRole("link")).toHaveCount(0);
    await expect(page.getByRole("img", { name: BRAND.full })).toBeVisible();
    const eyebrow = (await page
      .locator(".pagina-sistema__sopra")
      .boundingBox())!;
    expect(Math.abs(eyebrow.y - 242)).toBeLessThanOrEqual(1);
  });
});

test("Manutenzione spenta: /manutenzione porta a /oggi con un 303", async ({
  request,
  baseURL,
}) => {
  const response = await request.get(`${baseURL}/manutenzione`, {
    maxRedirects: 0,
  });
  expect(response.status()).toBe(303);
  expect(new URL(response.headers().location ?? "", baseURL).pathname).toBe(
    "/oggi",
  );
});
