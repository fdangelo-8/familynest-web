import { expect, test, type Page } from "@playwright/test";
import { COMPUTER, PHONE, readConsents } from "../fixtures/accesso-a20";
import {
  PASSWORD,
  admin,
  alertWith,
  callsTo,
  createPasswordUser,
  h1,
  keysConfigured,
  keysSkipReason,
  mailField,
  mockAuth,
  nameField,
  newAddress,
  openRecoveryLink,
  openSignUp,
  passwordField,
  recordAuth,
  recordOwnRequests,
  removeByEmail,
  signInContext,
  submitButton,
  submitMailForm,
  tick,
  tickRequired,
  untilHydrated,
} from "../fixtures/accesso-password";
import {
  appleButton,
  expectOrder,
  forgotLink,
  googleButton,
} from "../fixtures/accesso-principale";
import { sessionCookieNames } from "../fixtures/conferma-link";
import { waitHydrated } from "../fixtures/esplora";
import { installApp } from "../fixtures/splash";

// #553 (A20), PR #1103: the criteria of the pages of the access that no other
// spec covers. Sizes are set by each test, so it runs the same on both
// projects. Consents, step after the confirmation and security are in
// accesso-consensi.spec.ts.

const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;
const MAIL = "marco@esempio.test";

function needKeys() {
  test.skip(!keysConfigured(), keysSkipReason);
}

const link = (page: Page, name: string) =>
  page.getByRole("link", { name, exact: true }).filter({ visible: true });

test.describe("/accesso", () => {
  test("#553 CA-1: al telefono un solo h1 con la frase e gli elementi nell'ordine del requisito", async ({
    page,
  }) => {
    await page.setViewportSize(PHONE);
    await page.goto("/accesso");
    await expect(h1(page)).toHaveCount(1);
    await expect(h1(page)).toHaveText(/^La casa,\s*in un posto solo\.$/);
    await expectOrder(page, [
      mailField(page),
      passwordField(page),
      forgotLink(page),
      submitButton(page),
      page.getByText("oppure", { exact: true }),
      appleButton(page),
      googleButton(page),
      link(page, "Crea un account"),
      link(page, "Apri il link che ti hanno mandato"),
      link(page, "Termini d'uso"),
      link(page, "Informativa sulla privacy"),
    ]);
    await expect(link(page, "Crea un account")).toHaveAttribute(
      "href",
      "/accesso/crea-account",
    );
    await expect(
      link(page, "Apri il link che ti hanno mandato"),
    ).toHaveAttribute("href", "/invito");
    await expect(link(page, "Termini d'uso")).toHaveAttribute(
      "href",
      "/termini",
    );
    await expect(link(page, "Informativa sulla privacy")).toHaveAttribute(
      "href",
      "/privacy",
    );
  });

  test("#553 CA-2: al computer h1 «Entra», frase decorativa, riga legale sotto Google, fuoco nella mail", async ({
    page,
  }) => {
    await page.setViewportSize(COMPUTER);
    await page.goto("/accesso");
    await expect(h1(page)).toHaveText("Entra");
    await expect(
      page.locator('[aria-hidden="true"] .accesso-cornice__frase'),
    ).toHaveText(/La casa,\s*in un posto solo\./);
    await expectOrder(page, [
      googleButton(page),
      link(page, "Termini d'uso"),
      link(page, "Creane uno"),
    ]);
    await expectOrder(page, [
      googleButton(page),
      link(page, "Informativa sulla privacy"),
      link(page, "Creane uno"),
    ]);
    await expect(link(page, "Creane uno")).toHaveAttribute(
      "href",
      "/accesso/crea-account",
    );
    await expect(link(page, "Apri il link che ti hanno mandato")).toHaveCount(
      0,
    );
    await expect(
      page.getByRole("checkbox", { name: "Questo telefono non è solo mio" }),
    ).toHaveCount(0);
    await expect(mailField(page)).toBeFocused();
  });

  test("#553 CA-3: con la sessione /accesso, «Crea il tuo account» e «Password dimenticata» portano a /oggi", async ({
    page,
    baseURL,
  }) => {
    needKeys();
    const user = await createPasswordUser({ nest: true });
    try {
      await signInContext(page.context(), baseURL as string, user);
      for (const route of [
        "/accesso",
        "/accesso/crea-account",
        "/accesso/password-dimenticata",
      ]) {
        await page.goto(route);
        await expect(page, route).toHaveURL(/\/oggi$/);
      }
    } finally {
      await user.remove();
    }
  });

  test("#553 CA-4, CA-49: con Invio si arriva a /oggi e mail e password non vanno al dominio dell'app né in console", async ({
    page,
  }) => {
    needKeys();
    const user = await createPasswordUser({ nest: true });
    try {
      const own = recordOwnRequests(page);
      const logs: string[] = [];
      page.on("console", (message) => logs.push(message.text()));
      await page.goto("/accesso");
      await waitHydrated(submitButton(page));
      await mailField(page).fill(user.email);
      await passwordField(page).fill(user.password);
      await passwordField(page).press("Enter");
      await expect(page).toHaveURL(/\/oggi$/, { timeout: 15_000 });
      const stored = await page.evaluate(() =>
        JSON.stringify({ ...localStorage }),
      );
      const joined = [
        ...own.map((r) => `${r.url}\n${r.body}`),
        ...logs,
        stored,
      ].join("\n");
      for (const secret of [
        user.email,
        encodeURIComponent(user.email),
        user.password,
      ]) {
        expect(joined).not.toContain(secret);
      }
    } finally {
      await user.remove();
    }
  });

  test("#553 CA-7: in «Entra» una mail senza dominio dà l'errore e nessuna richiesta", async ({
    page,
  }) => {
    const calls = recordAuth(page);
    await page.goto("/accesso");
    await waitHydrated(submitButton(page));
    await mailField(page).fill("marco@esempio");
    await passwordField(page).fill(PASSWORD);
    await submitButton(page).click();
    await expect(
      page.getByText(
        "Controlla la mail: dovrebbe essere come nome@esempio.it.",
      ),
    ).toBeVisible();
    expect(calls).toEqual([]);
  });

  test("#553 CA-8: con 500 compare l'errore con «Riprova» e la mail resta", async ({
    page,
  }) => {
    await mockAuth(page, "/token", { kind: "status", status: 500, body: {} });
    try {
      await page.goto("/accesso");
      await submitMailForm(
        page,
        { mode: "Entra", email: MAIL, password: PASSWORD },
        () =>
          expect(
            alertWith(
              page,
              "Non siamo riusciti a farti entrare. Controlla la connessione e riprova.",
            ),
          ).toBeVisible({ timeout: 5000 }),
      );
      await expect(page.getByRole("button", { name: "Riprova" })).toBeVisible();
      await expect(mailField(page)).toHaveValue(MAIL);
    } finally {
      await page.unrouteAll({ behavior: "ignoreErrors" });
    }
  });

  // The criterion asks for the name «Nascondi la password»; the approved
  // component of the design system keeps the name and uses `aria-pressed`.
  test("#553 CA-10: l'occhio mostra la password (nome fisso e aria-pressed); dopo l'invio il campo torna nascosto", async ({
    page,
  }) => {
    await mockAuth(page, "/token", {
      kind: "status",
      status: 400,
      body: { code: 400, error_code: "invalid_credentials", msg: "no" },
    });
    try {
      await page.goto("/accesso");
      await waitHydrated(submitButton(page));
      await mailField(page).fill(MAIL);
      await passwordField(page).fill(PASSWORD);
      const eye = page.getByRole("button", { name: "Mostra la password" });
      await eye.click();
      await expect(passwordField(page)).toHaveAttribute("type", "text");
      await expect(eye).toHaveAttribute("aria-pressed", "true");
      await submitButton(page).click();
      await expect(
        alertWith(page, "Mail o password non corrispondono."),
      ).toBeVisible();
      await expect(passwordField(page)).toHaveAttribute("type", "password");
    } finally {
      await page.unrouteAll({ behavior: "ignoreErrors" });
    }
  });

  test("#553 CA-12: «Continua con Google» mostra «Accesso con Google in corso» e disattiva Apple ed «Entra»", async ({
    page,
  }) => {
    await page.route(`${supabaseUrl}/auth/v1/authorize*`, (route) =>
      route.fulfill({ status: 204 }),
    );
    try {
      await page.goto("/accesso");
      await waitHydrated(submitButton(page));
      await googleButton(page).click({ noWaitAfter: true });
      // Read in the page: a locator waits for the navigation that never ends.
      await expect
        .poll(() =>
          page.evaluate(() =>
            [...document.querySelectorAll<HTMLButtonElement>("main button")]
              .map((button) => ({
                text: (button.textContent ?? "").trim(),
                off:
                  button.disabled ||
                  button.getAttribute("aria-disabled") === "true",
              }))
              .filter((b) => /Google|Apple|^Entra$/.test(b.text)),
          ),
        )
        .toEqual([
          { text: "Entra", off: true },
          { text: "Continua con Apple", off: true },
          { text: "Accesso con Google in corso", off: expect.any(Boolean) },
        ]);
    } finally {
      await page.unrouteAll({ behavior: "ignoreErrors" });
    }
  });

  test("#553 CA-13: errore e annullamento del fornitore, con il fuoco sull'avviso", async ({
    page,
  }) => {
    for (const [query, text] of [
      [
        "?errore=google",
        "Accesso con Google non riuscito. Controlla la connessione e riprova.",
      ],
      [
        "?errore=google&annullato=1",
        "Accesso con Google annullato. Riprova o scegli un altro modo per entrare.",
      ],
    ] as const) {
      await page.goto(`/accesso${query}`);
      await expect(page.getByText(text)).toBeVisible();
      await expect(page.locator(":focus")).toContainText(text);
    }
  });

  test("#553 CA-14: l'entrata animata è solo la prima volta", async ({
    page,
  }) => {
    await page.setViewportSize(PHONE);
    await page.goto("/accesso");
    await expect
      .poll(() =>
        page.evaluate(() => localStorage.getItem("fn-accesso-entrata")),
      )
      .toBe("1");
    await page.reload();
    await waitHydrated(submitButton(page));
    await expect(page.locator(".accesso-cornice--animata")).toHaveCount(0);
    await expect(mailField(page)).toBeVisible();
  });

  // Decision of Francesco of 29/12 (#1192): it replaces CA-15 of #553.
  test("#1192: anche nell'app installata c'è la casella del telefono condiviso, e accesa segna il telefono", async ({
    page,
    context,
  }) => {
    await page.setViewportSize(PHONE);
    await installApp(page);
    await page.goto("/accesso");
    await waitHydrated(submitButton(page));
    const box = page.getByRole("checkbox", {
      name: "Questo telefono non è solo mio",
    });
    await expect(box).not.toBeChecked();
    await box.check();
    await mailField(page).fill("nessuno@example.test");
    await passwordField(page).fill("una-password-sbagliata");
    await submitButton(page).click();
    await expect
      .poll(async () =>
        (await context.cookies()).find(
          (cookie) => cookie.name === "fn-telefono-condiviso",
        ),
      )
      .toMatchObject({ value: "1", expires: -1 });
  });

  test("#553 CA-17: aprendo /accesso spariscono i dati locali della persona, non l'entrata già vista", async ({
    page,
  }) => {
    await page.goto("/privacy");
    await page.evaluate(() => {
      localStorage.setItem("familynest:recent-searches:prova", '["x"]');
      localStorage.setItem("familynest:news-cache", "[]");
      localStorage.setItem("fn-accesso-entrata", "1");
    });
    await page.goto("/accesso");
    await expect
      .poll(() => page.evaluate(() => Object.keys(localStorage).sort()))
      .toEqual(["fn-accesso-entrata"]);
  });
});

test.describe("/accesso/crea-account", () => {
  test("#553 CA-18, CA-19: al telefono i campi, le tre caselle spente con i link, «Crea account» solo con le prime due", async ({
    page,
  }) => {
    await page.setViewportSize(PHONE);
    await openSignUp(page);
    await expect(h1(page)).toHaveText("Crea il tuo account");
    await expect(nameField(page)).toBeVisible();
    await expect(mailField(page)).toBeVisible();
    await expect(passwordField(page)).toBeVisible();
    await expect(page.getByText("Almeno 8 caratteri")).toBeVisible();
    for (const title of [
      "Ho letto l'informativa sulla privacy e accetto i termini d'uso",
      "Ho almeno 18 anni",
      "Mandatemi le novità dell'app per mail",
    ]) {
      await expect(page.getByRole("checkbox", { name: title })).toHaveAttribute(
        "aria-checked",
        "false",
      );
    }
    for (const [name, href] of [
      ["Informativa", "/privacy"],
      ["Termini", "/termini"],
    ] as const) {
      await expect(link(page, name)).toHaveAttribute("href", href);
      await expect(link(page, name)).toHaveAttribute("target", "_blank");
    }
    await expect(submitButton(page)).toBeDisabled();
    await tick(page, "termini").check();
    await tick(page, "novita").check();
    await expect(submitButton(page)).toBeDisabled();
    await tick(page, "adulto").check();
    await expect(submitButton(page)).toBeEnabled();
  });

  test("#553 CA-20: la registrazione manda nome e consensi con le versioni dei documenti", async ({
    page,
  }) => {
    needKeys();
    const { data, error } = await admin().rpc("get_legal_versions");
    expect(error).toBeNull();
    const versionOf = (document: string) =>
      (data as { document: string; version_id: string }[]).find(
        (row) => row.document === document,
      )?.version_id ?? null;
    await mockAuth(page, "/signup", { kind: "ok" });
    try {
      const calls = recordAuth(page);
      await submitMailForm(
        page,
        {
          mode: "Registrati",
          email: MAIL,
          password: "casa2026!",
          name: "Marco",
        },
        () => expect(h1(page)).toHaveText("Conferma la tua mail"),
      );
      const body = callsTo(calls, "/signup")[0]!.body as {
        data: { name: string; consents: Record<string, unknown> };
      };
      expect(body.data.name).toBe("Marco");
      expect(body.data.consents).toEqual({
        terms_version_id: versionOf("terms"),
        privacy_version_id: versionOf("privacy"),
        adult: true,
        product_news: false,
      });
      await expect(
        page.getByText("Ti abbiamo scritto a", { exact: false }),
      ).toContainText(MAIL);
    } finally {
      await page.unrouteAll({ behavior: "ignoreErrors" });
    }
  });

  test("#553 CA-21: l'account creato dalla pagina e confermato ha nome e consensi giusti", async ({
    page,
  }) => {
    needKeys();
    const email = newAddress("nuovo");
    try {
      await submitMailForm(
        page,
        { mode: "Registrati", email, password: PASSWORD, name: "Marco" },
        () => expect(h1(page)).toHaveText("Conferma la tua mail"),
      );
      const list = await admin().auth.admin.listUsers({ perPage: 1000 });
      const id = list.data.users.find((user) => user.email === email)?.id;
      expect(id).toBeTruthy();
      const confirmed = await admin().auth.admin.updateUserById(id!, {
        email_confirm: true,
      });
      expect(confirmed.error).toBeNull();
      const profile = await admin()
        .from("profiles")
        .select("display_name")
        .eq("id", id!)
        .single();
      expect(profile.data?.display_name).toBe("Marco");
      const rows = await readConsents(email, PASSWORD);
      expect(rows.every((row) => row.required_ok)).toBe(true);
      const granted = Object.fromEntries(
        rows.map((row) => [row.kind, row.granted]),
      );
      expect(granted).toMatchObject({
        terms_and_privacy: true,
        adult: true,
        product_news_email: false,
      });
    } finally {
      await removeByEmail(email);
    }
  });

  test("#553 CA-22: un nome di soli spazi dà l'errore, col fuoco, senza richieste; al massimo 100 caratteri", async ({
    page,
  }) => {
    const calls = recordAuth(page);
    await openSignUp(page);
    await expect(nameField(page)).toHaveAttribute("maxlength", "100");
    await nameField(page).fill("   ");
    await mailField(page).fill(MAIL);
    await passwordField(page).fill(PASSWORD);
    await tickRequired(page);
    await submitButton(page).click();
    await expect(page.getByText("Scrivi il tuo nome.")).toBeVisible();
    await expect(nameField(page)).toBeFocused();
    expect(calls).toEqual([]);
  });
});

test.describe("password dimenticata e nuova password", () => {
  test("#553 CA-11: la mail scritta in /accesso passa senza indirizzo e dopo un ricaricamento il campo è vuoto", async ({
    page,
  }) => {
    await page.goto("/accesso");
    await waitHydrated(submitButton(page));
    await mailField(page).fill(MAIL);
    await forgotLink(page).click();
    await expect(page).toHaveURL(/\/accesso\/password-dimenticata$/);
    const field = mailField(page).filter({ visible: true });
    await expect(field).toHaveValue(MAIL);
    await page.reload();
    await expect(mailField(page)).toHaveValue("");
  });

  test("#553 CA-48: dopo il recupero e il ritorno ad /accesso il campo di un altro adulto è vuoto", async ({
    page,
  }) => {
    await mockAuth(page, "/recover", { kind: "ok" });
    try {
      await page.goto("/accesso");
      await waitHydrated(submitButton(page));
      await mailField(page).fill(MAIL);
      await forgotLink(page).click();
      await expect(mailField(page).filter({ visible: true })).toHaveValue(MAIL);
      await untilHydrated(
        () => submitButton(page).click({ timeout: 2000, noWaitAfter: true }),
        () => expect(h1(page)).toHaveText("Guarda la posta"),
      );
      await page.goto("/accesso");
      await page.goto("/accesso/password-dimenticata");
      await expect(mailField(page)).toHaveValue("");
    } finally {
      await page.unrouteAll({ behavior: "ignoreErrors" });
    }
  });

  test("#553 CA-32: al computer titolo, scena decorativa, «Torna all'accesso» sotto il pulsante e fuoco nel campo", async ({
    page,
  }) => {
    await page.setViewportSize(COMPUTER);
    await page.goto("/accesso/password-dimenticata");
    await expect(h1(page)).toHaveText("Hai dimenticato la password?");
    await expect(
      page.locator('[aria-hidden="true"] .accesso-cornice__frase'),
    ).toHaveText("Succede.");
    await expectOrder(page, [
      submitButton(page),
      link(page, "Torna all'accesso"),
    ]);
    await expect(mailField(page)).toBeFocused();
  });

  test("#553 CA-59: passati 40 secondi la riga è attiva e la regione live lo dice, in tutte e due le viste", async ({
    page,
  }) => {
    await mockAuth(page, "/signup", { kind: "ok" });
    await mockAuth(page, "/recover", { kind: "ok" });
    const ready = page
      .locator('[aria-live="polite"]')
      .filter({ hasText: "Puoi chiederla di nuovo." });
    const row = page.getByRole("button", { name: /^Manda di nuovo la mail/ });
    try {
      await page.clock.install({ time: new Date("2026-11-06T10:00:00Z") });
      for (const view of ["conferma", "posta"] as const) {
        await page.goto(
          view === "conferma"
            ? "/accesso/crea-account"
            : "/accesso/password-dimenticata",
        );
        await waitHydrated(submitButton(page));
        if (view === "conferma") {
          await nameField(page).fill("Carla");
          await passwordField(page).fill(PASSWORD);
          await tickRequired(page);
        }
        await mailField(page).fill(MAIL);
        await submitButton(page).click();
        await expect(row).toHaveAttribute("aria-disabled", "true");
        await expect(ready).toHaveCount(0);
        await page.clock.runFor(40_000);
        await expect(ready).toHaveText("Puoi chiederla di nuovo.");
        await expect(row).not.toHaveAttribute("aria-disabled", "true");
      }
    } finally {
      await page.unrouteAll({ behavior: "ignoreErrors" });
    }
  });

  test("#553 CA-37: con la sessione di recupero, al telefono, X «Chiudi», testi e fuoco nel campo", async ({
    page,
  }) => {
    needKeys();
    const user = await createPasswordUser({ nest: true });
    try {
      await page.setViewportSize(PHONE);
      await openRecoveryLink(page, user.email);
      await expect(
        page.getByRole("button", { name: "Chiudi", exact: true }),
      ).toBeVisible();
      await expect(h1(page)).toHaveText("Scegli una nuova password");
      await expect(
        page.getByText("Vale da subito, su tutti i tuoi dispositivi."),
      ).toBeVisible();
      await expect(passwordField(page, "Nuova password")).toBeFocused();
      await expect(page.getByText("Almeno 8 caratteri")).toBeVisible();
      await expect(
        page.getByRole("button", { name: "Salva la password" }),
      ).toBeVisible();
    } finally {
      await user.remove();
    }
  });

  test("#553 CA-39: salvata la password si arriva a /oggi con il messaggio, che poi sparisce", async ({
    page,
  }) => {
    needKeys();
    const user = await createPasswordUser({ nest: true });
    try {
      await openRecoveryLink(page, user.email);
      const save = page.getByRole("button", { name: "Salva la password" });
      await waitHydrated(save);
      await passwordField(page, "Nuova password").fill("casa-nuova-2026");
      await save.click();
      await expect(page).toHaveURL(/\/oggi$/, { timeout: 15_000 });
      const toast = page.getByText("Nuova password salvata. Sei dentro come");
      await expect(toast).toContainText(user.email);
      await page.mouse.move(0, 0);
      await expect(toast).toBeHidden({ timeout: 10_000 });
    } finally {
      await user.remove();
    }
  });

  test("#553 CA-40: se il salvataggio risponde 500 compare l'errore e si resta sulla pagina", async ({
    page,
  }) => {
    needKeys();
    const user = await createPasswordUser({ nest: true });
    try {
      await openRecoveryLink(page, user.email);
      await page.route(`${supabaseUrl}/auth/v1/user*`, (route) =>
        route.request().method() === "PUT"
          ? route.fulfill({
              status: 500,
              contentType: "application/json",
              body: "{}",
            })
          : route.continue(),
      );
      const save = page.getByRole("button", { name: "Salva la password" });
      await waitHydrated(save);
      await passwordField(page, "Nuova password").fill("casa-nuova-2026");
      await save.click();
      await expect(
        alertWith(
          page,
          "Non siamo riusciti a salvare la password. Controlla la connessione e riprova.",
        ),
      ).toBeVisible({ timeout: 15_000 });
      await expect(page).toHaveURL(/\/accesso\/nuova-password$/);
    } finally {
      await page.unrouteAll({ behavior: "ignoreErrors" });
      await user.remove();
    }
  });

  test("#553 CA-41: la X chiude la sessione e porta a /accesso", async ({
    page,
    context,
  }) => {
    needKeys();
    const user = await createPasswordUser({ nest: true });
    try {
      await page.setViewportSize(PHONE);
      await openRecoveryLink(page, user.email);
      await page.getByRole("button", { name: "Chiudi", exact: true }).click();
      await expect(page).toHaveURL(/\/accesso$/);
      expect(await sessionCookieNames(context)).toEqual([]);
      const names = (await context.cookies()).map((cookie) => cookie.name);
      expect(names).not.toContain("familynest_recupero");
    } finally {
      await user.remove();
    }
  });
});
