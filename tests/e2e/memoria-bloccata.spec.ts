import {
  expect,
  test,
  type Browser,
  type BrowserContext,
  type Page,
} from "@playwright/test";
import { PHONE } from "../fixtures/accesso-a20";
import {
  alertWith,
  createPasswordUser,
  h1,
  keysConfigured,
  keysSkipReason,
  mailField,
  mockAuth,
  passwordField,
  signInContext,
  submitButton,
  submitMailForm,
  untilHydrated,
} from "../fixtures/accesso-password";
import { googleButton, seedCredentials } from "../fixtures/accesso-principale";
import { signInAs, skipReason, usersConfigured } from "../fixtures/auth";
import { activeLink, publicPath, seedList } from "../fixtures/desideri";
import { waitHydrated } from "../fixtures/esplora";
import { withFigli } from "../fixtures/figlio";
import { SEED_HOME_A, SEED_HOME_B, adminClient } from "../fixtures/invito";
import { lauraInvite, setInviteCookie } from "../fixtures/invito-ingresso";
import {
  expectReady,
  field as searchField,
  isMobile,
  openSearch,
  recentTexts,
  rowsOf,
  seedNuoto,
  test as searchTest,
  typeSearch,
} from "../fixtures/ricerca";

// #1107: a browser that blocks the storage of the site. No page shows the error
// page, and what is kept on the device behaves as never saved. One page for
// each section. The session stays in the cookies.
//
// - M1: the getters `window.localStorage` and `window.sessionStorage` throw;
// - M2: every method of `Storage` throws;
// - «lettura»: only `getItem` throws (writes work). This is the case that broke
//   the sign-in page: the library tries a write, then reads without a `try`.

test.use({ locale: "it-IT", timezoneId: "Europe/Rome" });

type Mode = "M1" | "M2" | "lettura";
const MODES: Mode[] = ["M1", "M2", "lettura"];

const ERROR_TITLE = "Qualcosa non ha funzionato";
const TECHNICAL = /Storage|SecurityError|DOMException/gi;
const MAIL = "marco@esempio.test";
const SEED_SOFIA = "a1000000-0000-4000-8000-000000000003";
const LENS_GROUP = "Punto di vista: solo tu o tutto il Nest";

async function block(target: Page | BrowserContext, mode: Mode) {
  await target.addInitScript((mode) => {
    const blocked = () => {
      throw new DOMException("blocked", "SecurityError");
    };
    if (mode === "M1") {
      for (const name of ["localStorage", "sessionStorage"]) {
        Object.defineProperty(window, name, {
          configurable: true,
          get: blocked,
        });
      }
      return;
    }
    const methods =
      mode === "lettura"
        ? ["getItem"]
        : ["getItem", "setItem", "removeItem", "clear", "key"];
    for (const method of methods) {
      Object.defineProperty(Storage.prototype, method, {
        configurable: true,
        writable: true,
        value: blocked,
      });
    }
  }, mode);
}

/** Uncaught errors of the page that come from the blocked storage. */
function storageErrors(page: Page): string[] {
  const errors: string[] = [];
  page.on("pageerror", (error) => {
    if (/blocked|SecurityError/.test(`${error.name} ${error.message}`)) {
      errors.push(error.message);
    }
  });
  return errors;
}

/**
 * The network goes quiet, when it can: some pages keep asking the next pages
 * in advance, so the wait has an end.
 */
async function settle(page: Page) {
  await page
    .waitForLoadState("networkidle", { timeout: 5000 })
    .catch(() => undefined);
}

/** The page after its scripts ran and its readings ended. */
async function load(page: Page, path: string) {
  await page.goto(path);
  await settle(page);
  await expect(page.locator('[aria-busy="true"]')).toHaveCount(0);
  await expect(h1(page)).toHaveCount(1);
}

const technicalWords = async (page: Page) =>
  ((await page.locator("body").innerText()).match(TECHNICAL) ?? []).length;

/**
 * Every path opens with the storage blocked as it does with it available: the
 * same `h1`, no error page, no new technical word (CA-3, CA-4, CA-13).
 */
async function sameAsAvailable(
  browser: Browser,
  baseURL: string,
  viewport: { width: number; height: number },
  mode: Mode,
  paths: string[],
  prepare: (page: Page) => Promise<void> = async () => {},
) {
  const open = async () => {
    const context = await browser.newContext({
      baseURL,
      viewport,
      locale: "it-IT",
      timezoneId: "Europe/Rome",
    });
    return { context, page: await context.newPage() };
  };
  const available = await open();
  const shut = await open();
  try {
    await block(shut.context, mode);
    await prepare(available.page);
    await prepare(shut.page);
    const errors = storageErrors(shut.page);
    for (const path of paths) {
      await load(available.page, path);
      const title = await h1(available.page).innerText();
      await load(shut.page, path);
      await expect(h1(shut.page), path).toHaveText(title, {
        useInnerText: true,
      });
      await expect(
        shut.page.getByText(ERROR_TITLE, { exact: true }),
        path,
      ).toHaveCount(0);
      expect(await technicalWords(shut.page), path).toBe(
        await technicalWords(available.page),
      );
    }
    expect(errors).toEqual([]);
  } finally {
    await available.context.close();
    await shut.context.close();
  }
}

test.describe("memoria bloccata, senza sessione", () => {
  for (const mode of ["M2", "lettura"] as const) {
    test(`CA-1 (${mode}): /accesso ha mail, Apple e Google attivi`, async ({
      page,
    }) => {
      await block(page, mode);
      const errors = storageErrors(page);
      await page.goto("/accesso");
      await waitHydrated(submitButton(page));
      await expect(h1(page)).toHaveCount(1);
      await expect(page.getByText(ERROR_TITLE)).toHaveCount(0);
      await expect(mailField(page)).toBeEditable();
      await expect(googleButton(page)).toBeEnabled();
      await expect(
        page.getByRole("button", { name: "Continua con Apple" }),
      ).toBeEnabled();
      expect(errors).toEqual([]);
    });

    test(`CA-2 (${mode}): «password dimenticata» ha campo e invio attivi`, async ({
      page,
    }) => {
      await block(page, mode);
      await page.goto("/accesso/password-dimenticata");
      await waitHydrated(submitButton(page));
      await expect(page.getByText(ERROR_TITLE)).toHaveCount(0);
      await expect(mailField(page)).toBeEditable();
      await expect(submitButton(page)).toBeEnabled();
    });
  }

  for (const mode of MODES) {
    test(`CA-3, CA-13 (${mode}): le pagine pubbliche si aprono come sempre`, async ({
      browser,
      baseURL,
      viewport,
    }) => {
      test.skip(!keysConfigured(), keysSkipReason);
      test.skip(!usersConfigured("A"), skipReason("A"));
      test.setTimeout(150_000);
      const invite = await lauraInvite();
      await withFigli(async (figli) => {
        const link = await activeLink(await seedList(figli));
        await sameAsAvailable(
          browser,
          baseURL as string,
          viewport!,
          mode,
          [
            "/accesso",
            "/accesso/password-dimenticata",
            "/accesso/crea-account",
            "/accesso/mail",
            "/accesso/link-scaduto",
            "/accesso/conferma-mail",
            "/privacy",
            "/termini",
            "/invito",
            publicPath(link.code),
          ],
          (page) => setInviteCookie(page, baseURL as string, invite.token),
        );
      });
    });
  }
});

test.describe("memoria bloccata, con sessione", () => {
  for (const mode of MODES) {
    test(`CA-4, CA-13 (${mode}): una pagina per sezione`, async ({
      browser,
      baseURL,
      viewport,
    }) => {
      test.skip(!usersConfigured("A"), skipReason("A"));
      test.setTimeout(150_000);
      await sameAsAvailable(
        browser,
        baseURL as string,
        viewport!,
        mode,
        [
          "/oggi",
          "/calendario",
          "/casa",
          `/figli/${SEED_SOFIA}`,
          "/impostazioni",
          "/ricerca",
        ],
        (page) => signInAs(page.context(), baseURL as string, "A"),
      );
    });

    test(`CA-4, CA-13 (${mode}): /onboarding senza Nest`, async ({
      browser,
      baseURL,
      viewport,
    }) => {
      test.skip(!keysConfigured(), keysSkipReason);
      const user = await createPasswordUser();
      try {
        await sameAsAvailable(
          browser,
          baseURL as string,
          viewport!,
          mode,
          ["/onboarding"],
          (page) => signInContext(page.context(), baseURL as string, user),
        );
      } finally {
        await user.remove();
      }
    });
  }
});

test.describe("memoria bloccata, le azioni", () => {
  for (const mode of ["M2", "lettura"] as const) {
    test(`CA-5, CA-15 (${mode}): entra con mail e password e resta dentro, senza tracce`, async ({
      page,
    }) => {
      test.skip(!keysConfigured(), keysSkipReason);
      const user = await createPasswordUser({ nest: true });
      try {
        await block(page, mode);
        const seen: string[] = [];
        page.on("console", (message) => seen.push(message.text()));
        page.on("request", (request) => seen.push(request.url()));
        await page.goto("/accesso");
        await submitMailForm(
          page,
          { mode: "Entra", email: user.email, password: user.password },
          () => expect(page).toHaveURL(/\/oggi$/, { timeout: 10_000 }),
        );
        await page.reload();
        await expect(h1(page)).toBeVisible();
        await expect(page).toHaveURL(/\/oggi$/);
        const all = seen.join("\n");
        for (const secret of [
          user.email,
          encodeURIComponent(user.email),
          user.password,
        ]) {
          expect(all).not.toContain(secret);
        }
      } finally {
        await user.remove();
      }
    });
  }

  test("CA-6, CA-15 (M2): il link per la password dà la solita conferma", async ({
    page,
  }) => {
    await block(page, "M2");
    await mockAuth(page, "/recover", { kind: "ok" });
    try {
      const seen: string[] = [];
      page.on("console", (message) => seen.push(message.text()));
      page.on("framenavigated", (frame) => seen.push(frame.url()));
      await page.goto("/accesso/password-dimenticata");
      await untilHydrated(
        async () => {
          await mailField(page).fill(MAIL, { timeout: 2000 });
          await submitButton(page).click({ timeout: 2000 });
        },
        () => expect(h1(page)).toHaveText("Guarda la posta", { timeout: 5000 }),
      );
      await expect(page.getByText(ERROR_TITLE)).toHaveCount(0);
      expect(seen.join("\n")).not.toContain("marco");
    } finally {
      await page.unrouteAll({ behavior: "ignoreErrors" });
    }
  });

  test("CA-7 (M2): «Continua con Google» arriva al fornitore", async ({
    page,
  }) => {
    test.skip(!keysConfigured(), keysSkipReason);
    await block(page, "M2");
    await page.route(
      `${process.env.NEXT_PUBLIC_SUPABASE_URL}/auth/v1/authorize*`,
      (route) =>
        route.fulfill({
          contentType: "text/html",
          body: "<h1>Fornitore finto</h1>",
        }),
    );
    try {
      await page.goto("/accesso");
      await waitHydrated(submitButton(page));
      await googleButton(page).click();
      await expect(h1(page)).toHaveText("Fornitore finto");
    } finally {
      await page.unrouteAll({ behavior: "ignoreErrors" });
    }
  });

  for (const mode of ["M1", "M2"] as const) {
    test(`CA-8 (${mode}): al telefono l'entrata non c'è, né la seconda volta`, async ({
      page,
    }) => {
      await page.setViewportSize(PHONE);
      await block(page, mode);
      for (let visit = 0; visit < 2; visit += 1) {
        await page.goto("/accesso");
        await waitHydrated(submitButton(page));
        await expect(page.locator(".accesso-cornice--animata")).toHaveCount(0);
        await expect(mailField(page)).toBeVisible();
      }
    });

    test(`CA-10 (${mode}): al primo caricamento lo splash se ne va`, async ({
      page,
    }) => {
      await block(page, mode);
      await page.goto("/accesso");
      await expect(page.locator("html")).not.toHaveAttribute(
        "data-splash",
        /.*/,
        { timeout: 5000 },
      );
      await mailField(page).click({ timeout: 5000 });
      await expect(mailField(page)).toBeFocused();
    });
  }

  test("CA-9 (M2): «Crea un account» si apre con la mail vuota", async ({
    page,
  }) => {
    await block(page, "M2");
    await page.goto("/accesso");
    await waitHydrated(submitButton(page));
    await mailField(page).fill(MAIL);
    await page
      .getByRole("link", { name: /^(Crea un account|Creane uno)$/ })
      .filter({ visible: true })
      .click();
    await expect(page).toHaveURL(/\/accesso\/crea-account$/);
    await expect(h1(page)).toHaveText("Crea il tuo account");
    // The sign-in page stays in the DOM, hidden.
    await expect(mailField(page).filter({ visible: true })).toHaveValue("");
    await expect(page.getByText(ERROR_TITLE)).toHaveCount(0);
  });

  for (const mode of MODES) {
    test(`CA-11 (${mode}): la vista di Casa e la lente valgono finché la pagina è aperta`, async ({
      page,
      baseURL,
    }) => {
      test.skip(!usersConfigured("A"), skipReason("A"));
      await signInAs(page.context(), baseURL as string, "A");
      await block(page, mode);
      const view = (name: "Per persona" | "Per scadenza") =>
        page
          .getByRole("group", { name: "Come vedi le cose da fare" })
          .getByRole("button", { name, exact: true });
      await load(page, "/casa/da-fare");
      await view("Per scadenza").click();
      await expect(view("Per scadenza")).toHaveAttribute(
        "aria-pressed",
        "true",
      );
      await expect(page.getByText(ERROR_TITLE)).toHaveCount(0);
      await load(page, "/casa/da-fare");
      await expect(view("Per persona")).toHaveAttribute("aria-pressed", "true");

      await load(page, "/oggi");
      const lens = page.getByRole("group", { name: LENS_GROUP });
      const other = lens.getByRole("button", { pressed: false });
      const name = (await other.innerText()).trim();
      await other.click();
      await expect(
        lens.getByRole("button", { name: new RegExp(`${name}$`) }),
      ).toHaveAttribute("aria-pressed", "true");
    });
  }

  test("CA-12 (M2): con un 500 l'errore di sempre, il pulsante attivo e la mail nel campo", async ({
    page,
  }) => {
    await block(page, "M2");
    await mockAuth(page, "/token", { kind: "status", status: 500, body: {} });
    try {
      await page.goto("/accesso");
      await submitMailForm(
        page,
        { mode: "Entra", email: MAIL, password: "una-password-di-prova" },
        () =>
          expect(
            alertWith(
              page,
              "Non siamo riusciti a farti entrare. Controlla la connessione e riprova.",
            ),
          ).toBeVisible({ timeout: 5000 }),
      );
      await expect(submitButton(page)).toBeEnabled();
      await expect(mailField(page)).toHaveValue(MAIL);
      await expect(passwordField(page)).toBeVisible();
    } finally {
      await page.unrouteAll({ behavior: "ignoreErrors" });
    }
  });

  test("CA-14 (M2): /ricerca senza ricerche recenti", async ({
    page,
    baseURL,
  }) => {
    test.skip(!usersConfigured("A"), skipReason("A"));
    await signInAs(page.context(), baseURL as string, "A");
    await block(page, "M2");
    await load(page, "/ricerca");
    await expect(page.getByTestId("ricerca-recenti")).toHaveCount(0);
    await expect(page.getByText(ERROR_TITLE)).toHaveCount(0);
  });

  test("CA-16 (M2): dopo il Nest A, chi è del Nest B non vede niente del Nest A", async ({
    page,
  }) => {
    test.skip(!usersConfigured("A", "B"), skipReason("A", "B"));
    test.setTimeout(90_000);
    const { data, error } = await adminClient()
      .from("events")
      .select("household_id, title")
      .in("household_id", [SEED_HOME_A, SEED_HOME_B]);
    expect(error).toBeNull();
    const rows = data as { household_id: string; title: string }[];
    const ofB = new Set(
      rows.filter((r) => r.household_id === SEED_HOME_B).map((r) => r.title),
    );
    const onlyA = rows
      .filter((r) => r.household_id === SEED_HOME_A && !ofB.has(r.title))
      .map((r) => r.title);

    await block(page, "M2");
    const enter = async (key: "A" | "B") => {
      await page.goto("/accesso");
      await submitMailForm(
        page,
        { mode: "Entra", ...seedCredentials(key) },
        () => expect(page).toHaveURL(/\/oggi$/, { timeout: 10_000 }),
      );
      await settle(page);
      await expect(page.locator('[aria-busy="true"]')).toHaveCount(0);
    };
    await enter("A");
    // What «Esci» does: this session only, not the other ones of the user.
    await page.evaluate(() =>
      fetch("/auth/signout", { method: "POST", redirect: "manual" }),
    );
    await enter("B");
    const text = await page.locator("body").innerText();
    for (const word of [
      "Marco",
      "Laura",
      "Sofia",
      "Tommaso",
      "Biscotto",
      "D'Angelo",
      ...onlyA,
    ]) {
      expect(text, word).not.toContain(word);
    }
  });

  searchTest(
    "ricerche recenti (lettura): restano finché la pagina è aperta",
    async ({ page, baseURL, nest }) => {
      await seedNuoto(nest);
      await block(page, "lettura");
      await openSearch(page, baseURL, nest);
      const recents = page.getByTestId("ricerca-recenti");
      await expect(recents).toHaveCount(0);

      await typeSearch(page, "nuoto");
      await expect(rowsOf(page, "event")).toHaveCount(3);
      await searchField(page).press("Enter");
      if (isMobile()) {
        // Enter saves and stays here: the recents show with the field empty.
        await typeSearch(page, "");
      } else {
        // Enter opens the result: back to the search without loading again.
        await expect(page).toHaveURL(/\/impegni\//);
        await expect(async () => {
          await page.keyboard.press("Escape");
          await page.keyboard.press("/");
          await expect(searchField(page)).toBeVisible({ timeout: 2000 });
        }).toPass({ timeout: 20_000 });
      }
      await expect.poll(() => recentTexts(page)).toEqual(["nuoto"]);

      await page.goto("/ricerca");
      await expectReady(page);
      await expect(recents).toHaveCount(0);
      await expect(page.getByText(ERROR_TITLE)).toHaveCount(0);
    },
  );
});
