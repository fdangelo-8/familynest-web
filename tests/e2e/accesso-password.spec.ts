import { expect, test, type Page } from "@playwright/test";
import {
  RATE_LIMIT,
  alertWith,
  callsTo,
  expectNoMagicLink,
  h1,
  mailField,
  mockAuth,
  nameField,
  openSignUp,
  passwordField,
  recordAuth,
  statusWith,
  submitButton,
  submitMailForm,
  tick,
  tickRequired,
  untilHydrated,
} from "../fixtures/accesso-password";
import { COOKIE, setInviteCookie } from "../fixtures/invito-ingresso";

// Pages of the sign-in with mail and password (#327, redrawn by #553), with
// Supabase simulated: the requests of the browser to the Auth API are
// intercepted, so these tests check the interface, the checks before sending
// and what the page sends. The flows with the real stack and the mails are in
// accesso-password-mail.spec.ts.

const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;
const MAIL = "marco@esempio.test";
const PASSWORD_OK = "12345678";
const INVITE_TOKEN = "a1".repeat(32);
const SIGN_UP = "Crea il tuo account";
// The one `h1` of /accesso: «Entra» on the computer, the phrase on the phone.
const ACCESS_TITLE = /^(Entra|La casa,\s*in un posto solo\.)$/;

function needSupabase() {
  test.skip(!supabaseUrl, "NEXT_PUBLIC_SUPABASE_URL non impostato");
}

const checkPosta = (page: Page) =>
  page.getByRole("heading", { level: 1, name: "Conferma la tua mail" });
const sentTitle = (page: Page) =>
  page.getByRole("heading", { level: 1, name: "Guarda la posta" });
const resendRow = (page: Page) =>
  page.getByRole("button", { name: /^Manda di nuovo la mail/ });
const wait = (page: Page, seconds: number) =>
  page.getByText(
    seconds === 1
      ? "Puoi chiederla tra 1 secondo"
      : `Puoi chiederla tra ${seconds} secondi`,
    { exact: true },
  );
const forgotMail = (page: Page) => page.getByLabel("La tua mail");
/** The arrow of the phone or «Torna all'accesso» of the computer. */
const backToAccess = (page: Page) =>
  page
    .getByRole("link", { name: /^(Indietro|Torna all'accesso)$/ })
    .filter({ visible: true })
    .first();

/** Registers (with the answer of Supabase already simulated) and waits for «Conferma la tua mail». */
async function reachCheckMail(page: Page, address = MAIL) {
  await submitMailForm(
    page,
    { mode: "Registrati", email: address, password: PASSWORD_OK },
    () => expect(checkPosta(page)).toBeVisible({ timeout: 3000 }),
  );
}

test.describe("/accesso e /accesso/crea-account", () => {
  test("il modulo è già nella pagina, senza selettore «Entra · Registrati»", async ({
    page,
  }) => {
    await page.goto("/accesso");
    await expect(page.getByRole("link", { name: "Usa la mail" })).toHaveCount(
      0,
    );
    await expect(
      page.getByRole("group", { name: "Hai già un account?" }),
    ).toHaveCount(0);
    await expect(page).toHaveURL(/\/accesso$/);
    await expect(h1(page)).toHaveText(ACCESS_TITLE);
    await expect(submitButton(page)).toHaveText("Entra");
    await expect(
      page
        .getByRole("link", { name: /^(Crea un account|Creane uno)$/ })
        .filter({ visible: true }),
    ).toHaveAttribute("href", "/accesso/crea-account");
  });

  test("CA-19: un solo modulo, un solo campo per tipo, attributi dei campi", async ({
    page,
  }) => {
    await page.goto("/accesso");
    await expect(page.locator("form")).toHaveCount(1);
    await expect(page.locator("input[type=password]")).toHaveCount(1);
    await expect(page.locator("input[type=email]")).toHaveCount(1);
    const form = page.locator("form");
    await expect(form).toHaveAttribute("method", "post");
    await expect(form).toHaveAttribute("action", "/accesso/mail/invio");
    await expect(form).toHaveAttribute("novalidate", "");
    // No field has a `name`: a native submit would put the values in the URL.
    expect(
      await page
        .locator("form input")
        .evaluateAll((inputs) =>
          inputs.map((input) => input.getAttribute("name")),
        ),
    ).toEqual([null, null]);
    await expect(mailField(page)).toHaveAttribute("autocomplete", "username");
    await expect(mailField(page)).toHaveAttribute("inputmode", "email");
    await expect(passwordField(page)).toHaveAttribute("type", "password");
    await expect(passwordField(page)).toHaveAttribute(
      "autocomplete",
      "current-password",
    );
    await page.goto("/accesso/crea-account");
    const signUp = page.locator("form").filter({ visible: true });
    await expect(signUp).toHaveCount(1);
    await expect(signUp).toHaveAttribute("method", "post");
    await expect(signUp).toHaveAttribute("action", "/accesso/mail/invio");
    expect(
      await signUp
        .locator("input")
        .evaluateAll((inputs) =>
          inputs.map((input) => input.getAttribute("name")),
        ),
    ).toEqual([null, null, null]);
    await expect(passwordField(page)).toHaveAttribute(
      "autocomplete",
      "new-password",
    );
  });

  test("«Crea un account»: modulo vuoto e nascosto, pulsante spento senza le due spunte", async ({
    page,
  }) => {
    await page.goto("/accesso");
    // `data-attesa` leaves the form when the scripts have taken over: before
    // that the link can move under the pointer, or its click be lost (#1195).
    await expect(
      page.locator("#accesso-mail-modulo:not([data-attesa])"),
    ).toHaveCount(1);
    await mailField(page).fill(MAIL);
    await page
      .getByRole("link", { name: /^(Crea un account|Creane uno)$/ })
      .filter({ visible: true })
      .click();
    await expect(page).toHaveURL(/\/accesso\/crea-account$/);
    await openSignUp(page);
    await expect(h1(page).filter({ visible: true })).toHaveText(SIGN_UP);
    await expect(
      page.getByText(
        "Ti mandiamo una mail per confermare l'indirizzo. Poi prepari la casa in quattro passi.",
      ),
    ).toBeVisible();
    await expect(submitButton(page)).toHaveText("Crea account");
    await expect(submitButton(page)).toBeDisabled();
    const secret = passwordField(page).filter({ visible: true });
    await expect(secret).toHaveValue("");
    await expect(secret).toHaveAttribute("type", "password");
    await expect(page.getByText("Almeno 8 caratteri")).toBeVisible();
    await expect(
      page.getByText("Password dimenticata?", { exact: true }).filter({
        visible: true,
      }),
    ).toHaveCount(0);
    await tick(page, "termini").check();
    await expect(submitButton(page)).toBeDisabled();
    await tick(page, "adulto").check();
    await expect(submitButton(page)).toBeEnabled();
    await expect(tick(page, "novita")).toHaveAttribute("aria-checked", "false");
  });

  test("CA-20: «Password dimenticata?» porta a /accesso/password-dimenticata", async ({
    page,
  }) => {
    await page.goto("/accesso");
    await page.getByRole("link", { name: "Password dimenticata?" }).click();
    await expect(page).toHaveURL(/\/accesso\/password-dimenticata$/);
    await expect(h1(page)).toHaveText("Hai dimenticato la password?");
  });
});

test.describe("Registrati: controlli prima dell'invio", () => {
  async function submitRegister(
    page: Page,
    address: string,
    password: string,
    done: () => Promise<void>,
  ) {
    await submitMailForm(
      page,
      { mode: "Registrati", email: address, password },
      done,
    );
  }

  test("CA-5: campi vuoti, un errore alla volta, nessuna richiesta, il fuoco va sul campo sbagliato", async ({
    page,
  }) => {
    needSupabase();
    const calls = recordAuth(page);
    await openSignUp(page);
    await tickRequired(page);
    await submitButton(page).click();
    await expect(page.getByText("Scrivi il tuo nome.")).toBeVisible();
    await expect(nameField(page)).toBeFocused();
    await expect(nameField(page)).toHaveAttribute("aria-invalid", "true");
    await nameField(page).fill("Carla");
    await submitButton(page).click();
    await expect(
      page.getByText("Scrivi la tua mail per registrarti."),
    ).toBeVisible();
    await expect(mailField(page)).toBeFocused();
    await expect(mailField(page)).toHaveAttribute("aria-invalid", "true");
    await mailField(page).fill(MAIL);
    await submitButton(page).click();
    await expect(
      page.getByText("Scegli una password per registrarti."),
    ).toBeVisible();
    await expect(passwordField(page)).toBeFocused();
    await expect(passwordField(page)).toHaveAttribute("aria-invalid", "true");
    expect(calls).toEqual([]);
  });

  for (const [length, text] of [
    [7, "Troppo corta: servono almeno 8 caratteri."],
    [73, "La password è troppo lunga: al massimo 72 caratteri."],
  ] as const) {
    test(`CA-6: password di ${length} caratteri, nessuna richiesta`, async ({
      page,
    }) => {
      needSupabase();
      const calls = recordAuth(page);
      await submitRegister(page, MAIL, "a".repeat(length), () =>
        expect(page.getByText(text)).toBeVisible({ timeout: 1000 }),
      );
      await expect(passwordField(page)).toHaveAttribute("aria-invalid", "true");
      await expect(passwordField(page)).toBeFocused();
      expect(calls).toEqual([]);
    });
  }

  for (const address of ["nome@esempio", "nome @esempio.it"]) {
    test(`CA-7: «${address}», nessuna richiesta`, async ({ page }) => {
      needSupabase();
      const calls = recordAuth(page);
      await submitRegister(page, address, PASSWORD_OK, () =>
        expect(
          page.getByText(
            "Controlla la mail: dovrebbe essere come nome@esempio.it.",
          ),
        ).toBeVisible({ timeout: 1000 }),
      );
      await expect(mailField(page)).toHaveAttribute("aria-invalid", "true");
      expect(calls).toEqual([]);
    });
  }

  test("la password non si modifica: gli spazi restano (8 spazi sono validi)", async ({
    page,
  }) => {
    needSupabase();
    await mockAuth(page, "/signup", { kind: "ok" });
    const calls = recordAuth(page);
    await submitRegister(page, `  ${MAIL}  `, "        ", () =>
      expect(checkPosta(page)).toBeVisible({ timeout: 3000 }),
    );
    const [signup] = callsTo(calls, "/signup");
    expect(signup?.body).toMatchObject({ email: MAIL, password: "        " });
  });
});

test.describe("Registrati: esiti di Supabase", () => {
  test("CA-1 (parte dell'interfaccia): una richiesta con redirect_to, nome e consensi, poi «Conferma la tua mail» col focus sul titolo", async ({
    page,
    baseURL,
  }) => {
    needSupabase();
    await mockAuth(page, "/signup", { kind: "ok" });
    const calls = recordAuth(page);
    await reachCheckMail(page);
    const signups = callsTo(calls, "/signup");
    expect(signups).toHaveLength(1);
    expect(signups[0]?.query.get("redirect_to")).toBe(
      `${new URL(baseURL!).origin}/auth/callback?tipo=conferma`,
    );
    expect(signups[0]?.body).toMatchObject({
      email: MAIL,
      data: {
        name: "Carla",
        consents: { adult: true, product_news: false },
      },
    });
    await expect(checkPosta(page)).toBeFocused();
    await expect(
      page.getByText(
        `Ti abbiamo scritto a ${MAIL}. Apri il link che trovi nella mail: torni qui e prepari la casa.`,
      ),
    ).toBeVisible();
    expectNoMagicLink(calls);
  });

  test("«Conferma la tua mail»: righe e nota, senza «Apri la posta» nel browser", async ({
    page,
  }) => {
    needSupabase();
    await mockAuth(page, "/signup", { kind: "ok" });
    await reachCheckMail(page);
    await expect(resendRow(page)).toBeVisible();
    await expect(
      page.getByRole("button", { name: "Cambia indirizzo" }),
    ).toBeVisible();
    await expect(
      page.getByText("Non la trovi? Guarda nella posta indesiderata."),
    ).toBeVisible();
    await expect(page.locator("li.riga-lista, .riga-lista")).not.toHaveCount(0);
    await expect(
      page.getByRole("button", { name: "Apri la posta" }),
    ).toHaveCount(0);
  });

  test("D7: con il cookie d'invito la vista è la stessa e il token non è nella pagina", async ({
    page,
    baseURL,
  }) => {
    needSupabase();
    await setInviteCookie(page, baseURL!, INVITE_TOKEN);
    await mockAuth(page, "/signup", { kind: "ok" });
    await reachCheckMail(page);
    await expect(
      page.getByText("Non la trovi? Guarda nella posta indesiderata."),
    ).toBeVisible();
    expect(await page.content()).not.toContain(INVITE_TOKEN);
    const cookie = (await page.context().cookies()).find(
      (c) => c.name === COOKIE,
    );
    expect(cookie?.value).toBe(INVITE_TOKEN);
  });

  test("CA-9: 429 su signup, la stessa vista del successo, senza testo tecnico", async ({
    page,
  }) => {
    needSupabase();
    await mockAuth(page, "/signup", RATE_LIMIT);
    await reachCheckMail(page);
    const text = await page.locator("main").innerText();
    expect(text).not.toMatch(/429|over_|rate limit|error/i);
    await expect(page.getByRole("alert").filter({ hasText: /\S/ })).toHaveCount(
      0,
    );
  });

  test("CA-10: errore di rete con role=alert, «Riprova» rifà la stessa richiesta", async ({
    page,
  }) => {
    needSupabase();
    await mockAuth(page, "/signup", { kind: "abort-once" });
    const calls = recordAuth(page);
    await submitMailForm(
      page,
      { mode: "Registrati", email: MAIL, password: PASSWORD_OK },
      () =>
        expect(
          alertWith(
            page,
            "Non siamo riusciti a creare l'account. Controlla la connessione e riprova.",
          ),
        ).toBeVisible({ timeout: 3000 }),
    );
    await expect(nameField(page)).toHaveValue("Carla");
    await expect(mailField(page)).toHaveValue(MAIL);
    await expect(passwordField(page)).toHaveValue(PASSWORD_OK);
    await page.getByRole("button", { name: "Riprova" }).click();
    await expect(checkPosta(page)).toBeVisible();
    const signups = callsTo(calls, "/signup");
    expect(signups).toHaveLength(2);
    expect(signups[1]?.body).toMatchObject({
      email: MAIL,
      password: PASSWORD_OK,
    });
  });

  test("password troppo debole: errore sul campo, la password resta", async ({
    page,
  }) => {
    needSupabase();
    await mockAuth(page, "/signup", {
      kind: "status",
      status: 422,
      body: { code: 422, error_code: "weak_password", msg: "weak" },
    });
    await submitMailForm(
      page,
      { mode: "Registrati", email: MAIL, password: PASSWORD_OK },
      () =>
        expect(
          page.getByText(
            "Questa password è troppo facile da indovinare: scegline una più lunga.",
          ),
        ).toBeVisible({ timeout: 3000 }),
    );
    await expect(passwordField(page)).toHaveValue(PASSWORD_OK);
  });

  test("CA-11: «Manda di nuovo la mail» aspetta 40 secondi, poi manda un resend e riparte", async ({
    page,
  }) => {
    needSupabase();
    await mockAuth(page, "/signup", { kind: "ok" });
    await mockAuth(page, "/resend", { kind: "ok" });
    const calls = recordAuth(page);
    await page.clock.install({ time: new Date("2026-11-06T10:00:00Z") });
    await openSignUp(page);
    await page.clock.pauseAt(new Date("2026-11-06T10:00:05Z"));
    await reachCheckMail(page);
    await expect(resendRow(page)).toHaveAttribute("aria-disabled", "true");
    await expect(wait(page, 40)).toBeVisible();
    await page.clock.runFor(39_000);
    await expect(resendRow(page)).toHaveAttribute("aria-disabled", "true");
    await expect(wait(page, 1)).toBeVisible();
    await page.clock.runFor(1_000);
    await expect(resendRow(page)).not.toHaveAttribute("aria-disabled", "true");
    await expect(page.getByText("Puoi chiederla di nuovo.")).toHaveCount(1);
    await resendRow(page).click();
    await expect.poll(() => callsTo(calls, "/resend").length).toBe(1);
    const [resend] = callsTo(calls, "/resend");
    expect(resend?.body).toMatchObject({ type: "signup", email: MAIL });
    expect(resend?.query.get("redirect_to")).toMatch(
      /\/auth\/callback\?tipo=conferma$/,
    );
    await expect(
      page.getByText("Mail rimandata: usa quella più recente."),
    ).toBeVisible();
    await expect(resendRow(page)).toHaveAttribute("aria-disabled", "true");
    await expect(wait(page, 40)).toBeVisible();
  });

  test("«Manda di nuovo la mail» con 429: lo stesso toast del successo (CA-33 della #461), senza avviso, e l'attesa riparte", async ({
    page,
  }) => {
    needSupabase();
    await mockAuth(page, "/signup", { kind: "ok" });
    await mockAuth(page, "/resend", RATE_LIMIT);
    await page.clock.install({ time: new Date("2026-11-06T10:00:00Z") });
    await openSignUp(page);
    await page.clock.pauseAt(new Date("2026-11-06T10:00:05Z"));
    await reachCheckMail(page);
    await page.clock.runFor(40_000);
    await resendRow(page).click();
    await expect(
      page.getByText("Mail rimandata: usa quella più recente."),
    ).toBeVisible();
    await expect(page.getByRole("alert").filter({ hasText: /\S/ })).toHaveCount(
      0,
    );
    await expect(resendRow(page)).toHaveAttribute("aria-disabled", "true");
  });

  test("«Manda di nuovo la mail» senza rete: avviso con «Riprova»", async ({
    page,
  }) => {
    needSupabase();
    await mockAuth(page, "/signup", { kind: "ok" });
    await mockAuth(page, "/resend", { kind: "abort-once" });
    await page.clock.install({ time: new Date("2026-11-06T10:00:00Z") });
    await openSignUp(page);
    await page.clock.pauseAt(new Date("2026-11-06T10:00:05Z"));
    await reachCheckMail(page);
    await page.clock.runFor(40_000);
    await resendRow(page).click();
    await expect(
      alertWith(
        page,
        "Non siamo riusciti a mandare la mail. Controlla la connessione e riprova.",
      ),
    ).toBeVisible();
    await page.getByRole("button", { name: "Riprova" }).click();
    await expect(
      page.getByText("Mail rimandata: usa quella più recente."),
    ).toBeVisible();
  });

  test("CA-12: ricaricando il modulo è vuoto e nulla è nell'indirizzo né negli archivi", async ({
    page,
  }) => {
    needSupabase();
    await mockAuth(page, "/signup", { kind: "ok" });
    await reachCheckMail(page);
    expect(page.url()).not.toContain("marco");
    await page.reload();
    await expect(h1(page)).toHaveText(SIGN_UP);
    await expect(nameField(page)).toHaveValue("");
    await expect(mailField(page)).toHaveValue("");
    await expect(passwordField(page)).toHaveValue("");
    const stored = await page.evaluate(() =>
      JSON.stringify([
        Object.entries(localStorage),
        Object.entries(sessionStorage),
      ]),
    );
    expect(stored).not.toContain("marco@esempio");
    expect(stored).not.toContain(PASSWORD_OK);
  });

  test("«Cambia indirizzo» riporta il modulo con nome, mail e spunte; la freccia porta all'accesso", async ({
    page,
  }) => {
    needSupabase();
    await mockAuth(page, "/signup", { kind: "ok" });
    await reachCheckMail(page);
    await page.getByRole("button", { name: "Cambia indirizzo" }).click();
    await expect(h1(page).filter({ visible: true })).toHaveText(SIGN_UP);
    await expect(nameField(page)).toHaveValue("Carla");
    await expect(mailField(page)).toHaveValue(MAIL);
    await expect(mailField(page)).toBeFocused();
    await expect(passwordField(page)).toHaveValue("");
    await expect(tick(page, "termini")).toHaveAttribute("aria-checked", "true");
    await expect(tick(page, "adulto")).toHaveAttribute("aria-checked", "true");
    await submitButton(page).click();
    await expect(
      page.getByText("Scegli una password per registrarti."),
    ).toBeVisible();
    await passwordField(page).fill(PASSWORD_OK);
    await submitButton(page).click();
    await expect(checkPosta(page)).toBeVisible();
    await backToAccess(page).click();
    await expect(page).toHaveURL(/\/accesso$/);
  });
});

test.describe("Entra: esiti di Supabase", () => {
  async function submitLogin(page: Page, done: () => Promise<void>) {
    await page.goto("/accesso");
    await submitMailForm(
      page,
      { mode: "Entra", email: MAIL, password: "una-password" },
      done,
    );
  }

  test("mail e password vuote: un errore alla volta, nessuna richiesta", async ({
    page,
  }) => {
    needSupabase();
    const calls = recordAuth(page);
    await page.goto("/accesso");
    await untilHydrated(
      () => submitButton(page).click({ timeout: 2000, noWaitAfter: true }),
      () =>
        expect(page.getByText("Scrivi la tua mail per entrare.")).toBeVisible({
          timeout: 1000,
        }),
    );
    await expect(mailField(page)).toBeFocused();
    await mailField(page).fill(MAIL);
    await submitButton(page).click();
    await expect(
      page.getByText("Scrivi la password per entrare."),
    ).toBeVisible();
    await expect(passwordField(page)).toBeFocused();
    expect(calls).toEqual([]);
  });

  test("CA-17: 429 su token, avviso informativo", async ({ page }) => {
    needSupabase();
    await mockAuth(page, "/token", RATE_LIMIT);
    await submitLogin(page, () =>
      expect(
        statusWith(
          page,
          "Troppi tentativi di fila. Aspetta qualche minuto e riprova.",
        ),
      ).toBeVisible({ timeout: 3000 }),
    );
  });

  test("errore di rete: avviso con «Riprova» che rifà la richiesta", async ({
    page,
  }) => {
    needSupabase();
    await mockAuth(page, "/token", { kind: "abort-once", then: {} });
    const calls = recordAuth(page);
    await submitLogin(page, () =>
      expect(
        alertWith(
          page,
          "Non siamo riusciti a farti entrare. Controlla la connessione e riprova.",
        ),
      ).toBeVisible({ timeout: 3000 }),
    );
    await page.getByRole("button", { name: "Riprova" }).click();
    await expect.poll(() => callsTo(calls, "/token").length).toBe(2);
    expect(callsTo(calls, "/token")[1]?.body).toMatchObject({
      email: MAIL,
      password: "una-password",
    });
  });

  test("password o mail sbagliate: un solo avviso, password vuota col focus, la mail resta", async ({
    page,
  }) => {
    needSupabase();
    await mockAuth(page, "/token", {
      kind: "status",
      status: 400,
      body: {
        code: 400,
        error_code: "invalid_credentials",
        msg: "Invalid login credentials",
      },
    });
    await submitLogin(page, () =>
      expect(
        alertWith(
          page,
          "Mail o password non corrispondono. Riprova, oppure scegli una password nuova.",
        ),
      ).toBeVisible({ timeout: 3000 }),
    );
    await expect(passwordField(page)).toHaveValue("");
    await expect(passwordField(page)).toBeFocused();
    await expect(mailField(page)).toHaveValue(MAIL);
    // No field turns red: the notice is the only message.
    await expect(mailField(page)).not.toHaveAttribute("aria-invalid", "true");
    await expect(passwordField(page)).not.toHaveAttribute(
      "aria-invalid",
      "true",
    );
    await page.getByRole("link", { name: "Password dimenticata?" }).click();
    await expect(page).toHaveURL(/\/accesso\/password-dimenticata$/);
  });

  test("CA-16 (interfaccia): mail non confermata apre «Conferma la tua mail» con il rinvio subito attivo", async ({
    page,
  }) => {
    needSupabase();
    await mockAuth(page, "/token", {
      kind: "status",
      status: 400,
      body: {
        code: 400,
        error_code: "email_not_confirmed",
        msg: "Email not confirmed",
      },
    });
    await mockAuth(page, "/resend", { kind: "ok" });
    const calls = recordAuth(page);
    await submitLogin(page, () =>
      expect(checkPosta(page)).toBeVisible({ timeout: 3000 }),
    );
    await expect(checkPosta(page)).toBeFocused();
    await expect(resendRow(page)).not.toHaveAttribute("aria-disabled", "true");
    await resendRow(page).click();
    await expect.poll(() => callsTo(calls, "/resend").length).toBe(1);
    const [resend] = callsTo(calls, "/resend");
    expect(resend?.body).toMatchObject({ type: "signup", email: MAIL });
    await expect(
      page.getByText("Mail rimandata: usa quella più recente."),
    ).toBeVisible();
    // The wait has started.
    await expect(resendRow(page)).toHaveAttribute("aria-disabled", "true");
  });
});

test.describe("/accesso/password-dimenticata", () => {
  async function submitForgot(
    page: Page,
    address: string,
    done: () => Promise<void>,
  ) {
    await page.goto("/accesso/password-dimenticata");
    await untilHydrated(async () => {
      await forgotMail(page).fill(address, { timeout: 2000 });
      await submitButton(page).click({ timeout: 2000, noWaitAfter: true });
    }, done);
  }

  test("CA-19: testi e campo, un solo modulo, mail con autocomplete username, nessun name", async ({
    page,
  }) => {
    await page.goto("/accesso/password-dimenticata");
    await expect(h1(page)).toHaveText("Hai dimenticato la password?");
    await expect(
      page.getByText(
        "Scrivi la mail del tuo account: ti mandiamo un link per sceglierne una nuova.",
      ),
    ).toBeVisible();
    await expect(page.locator("form")).toHaveCount(1);
    await expect(page.locator("form")).toHaveAttribute(
      "action",
      "/accesso/password-dimenticata/invio",
    );
    await expect(forgotMail(page)).toHaveAttribute("autocomplete", "username");
    await expect(forgotMail(page)).not.toHaveAttribute("name", /.*/);
    await expect(submitButton(page)).toHaveText("Mandami il link");
    await expect(page.locator("input[type=password]")).toHaveCount(0);
  });

  test("mail vuota o non valida: errore, nessuna richiesta", async ({
    page,
  }) => {
    needSupabase();
    const calls = recordAuth(page);
    await page.goto("/accesso/password-dimenticata");
    await untilHydrated(
      () => submitButton(page).click({ timeout: 2000, noWaitAfter: true }),
      () =>
        expect(
          page.getByText("Scrivi la tua mail per ricevere il link."),
        ).toBeVisible({ timeout: 1000 }),
    );
    await expect(forgotMail(page)).toBeFocused();
    await forgotMail(page).fill("nome@");
    await submitButton(page).click();
    await expect(
      page.getByText(
        "Controlla la mail: dovrebbe essere come nome@esempio.it.",
      ),
    ).toBeVisible();
    expect(calls).toEqual([]);
  });

  test("CA-21 (interfaccia): una richiesta a recover con redirect_to, poi «Guarda la posta»", async ({
    page,
    baseURL,
  }) => {
    needSupabase();
    await mockAuth(page, "/recover", { kind: "ok" });
    const calls = recordAuth(page);
    await submitForgot(page, `  ${MAIL}  `, () =>
      expect(sentTitle(page)).toBeVisible({ timeout: 3000 }),
    );
    const recovers = callsTo(calls, "/recover");
    expect(recovers).toHaveLength(1);
    expect(recovers[0]?.query.get("redirect_to")).toBe(
      `${new URL(baseURL!).origin}/auth/callback?tipo=password`,
    );
    expect(recovers[0]?.body).toMatchObject({ email: MAIL });
    await expect(sentTitle(page)).toBeFocused();
    await expect(
      page.getByText(
        `Se c'è un account con ${MAIL}, ti abbiamo mandato il link per scegliere una nuova password.`,
      ),
    ).toBeVisible();
    expectNoMagicLink(calls);
  });

  test("CA-22: con 429 si vede lo stesso «Guarda la posta»", async ({
    page,
  }) => {
    needSupabase();
    await mockAuth(page, "/recover", RATE_LIMIT);
    await submitForgot(page, MAIL, () =>
      expect(sentTitle(page)).toBeVisible({ timeout: 3000 }),
    );
    await expect(
      page.getByText(
        `Se c'è un account con ${MAIL}, ti abbiamo mandato il link per scegliere una nuova password.`,
      ),
    ).toBeVisible();
    await expect(page.getByText(/troppi|limite|429/i)).toHaveCount(0);
    await expect(page.getByRole("alert").filter({ hasText: /\S/ })).toHaveCount(
      0,
    );
  });

  test("errore di rete: avviso con «Riprova»", async ({ page }) => {
    needSupabase();
    await mockAuth(page, "/recover", { kind: "abort-once" });
    await submitForgot(page, MAIL, () =>
      expect(
        alertWith(
          page,
          "Non siamo riusciti a mandare il link. Controlla la connessione e riprova.",
        ),
      ).toBeVisible({ timeout: 3000 }),
    );
    await page.getByRole("button", { name: "Riprova" }).click();
    await expect(sentTitle(page)).toBeVisible();
  });

  test("CA-23: il rinvio aspetta 40 secondi, poi chiama recover e mostra il toast", async ({
    page,
  }) => {
    needSupabase();
    await mockAuth(page, "/recover", RATE_LIMIT);
    const calls = recordAuth(page);
    await page.clock.install({ time: new Date("2026-11-06T10:00:00Z") });
    await page.goto("/accesso/password-dimenticata");
    await page.clock.pauseAt(new Date("2026-11-06T10:00:05Z"));
    await untilHydrated(
      async () => {
        await forgotMail(page).fill(MAIL, { timeout: 2000 });
        await submitButton(page).click({ timeout: 2000, noWaitAfter: true });
      },
      () => expect(sentTitle(page)).toBeVisible({ timeout: 3000 }),
    );
    await expect(resendRow(page)).toHaveAttribute("aria-disabled", "true");
    await expect(wait(page, 40)).toBeVisible();
    await page.clock.runFor(39_000);
    await expect(resendRow(page)).toHaveAttribute("aria-disabled", "true");
    await page.clock.runFor(1_000);
    await expect(resendRow(page)).not.toHaveAttribute("aria-disabled", "true");
    await resendRow(page).click();
    await expect.poll(() => callsTo(calls, "/recover").length).toBe(2);
    // The 429 is shown as a success.
    await expect(
      page.getByText("Nuovo link mandato: usa quello più recente."),
    ).toBeVisible();
    await expect(resendRow(page)).toHaveAttribute("aria-disabled", "true");
  });

  test("«Torna all'accesso» di «Guarda la posta» porta a /accesso", async ({
    page,
  }) => {
    needSupabase();
    await mockAuth(page, "/recover", { kind: "ok" });
    await submitForgot(page, MAIL, () =>
      expect(sentTitle(page)).toBeVisible({ timeout: 3000 }),
    );
    await page.getByRole("link", { name: "Torna all'accesso" }).click();
    await expect(page).toHaveURL(/\/accesso$/);
  });
});

test.describe("CA-18: senza JavaScript i moduli non mandano nulla al sito", () => {
  const forms = [
    {
      page: "/accesso",
      action: "/accesso/mail/invio",
      fill: async (page: Page) => {
        await mailField(page).fill(MAIL);
        await passwordField(page).fill(PASSWORD_OK);
      },
    },
    {
      page: "/accesso/password-dimenticata",
      action: "/accesso/password-dimenticata/invio",
      fill: async (page: Page) => {
        await mailField(page).fill(MAIL);
      },
    },
  ];
  for (const form of forms) {
    test(`${form.page}: POST a ${form.action}, risposta 303 alla stessa pagina`, async ({
      page,
    }) => {
      // The page is served but never hydrated: the form submits natively.
      await page.route("**/_next/static/**/*.js", (route) => route.abort());
      const answers: Array<{ url: string; status: number; location: string }> =
        [];
      page.on("response", (response) => {
        if (response.url().includes("/invio")) {
          answers.push({
            url: response.url(),
            status: response.status(),
            location: response.headers()["location"] ?? "",
          });
        }
      });
      const posts: Array<{ url: string; body: string }> = [];
      page.on("request", (request) => {
        if (request.method() === "POST") {
          posts.push({ url: request.url(), body: request.postData() ?? "" });
        }
      });
      await page.goto(form.page);
      await form.fill(page);
      await submitButton(page).click();
      await page.waitForLoadState("load");
      await expect.poll(() => answers.length).toBe(1);
      const [answer] = answers;
      expect(new URL(answer!.url).pathname).toBe(form.action);
      expect(answer!.status).toBe(303);
      expect(new URL(answer!.location, page.url()).pathname).toBe(form.page);
      expect(posts).toHaveLength(1);
      expect(posts[0]?.body).toBe("");
      const everything = `${page.url()}\n${answer!.location}\n${posts[0]?.url}`;
      expect(decodeURIComponent(everything)).not.toContain("marco");
      expect(decodeURIComponent(everything)).not.toContain(PASSWORD_OK);
      expect(new URL(page.url()).search).toBe("");
      await expect(h1(page)).toBeVisible();
    });
  }

  for (const route of [
    "/accesso/mail/invio",
    "/accesso/password-dimenticata/invio",
    "/accesso/nuova-password/invio",
  ]) {
    test(`${route}: POST diretto, 303 senza leggere il corpo; GET rifiutata`, async ({
      request,
    }) => {
      const response = await request.post(route, {
        form: { email: MAIL, password: PASSWORD_OK },
        maxRedirects: 0,
      });
      expect(response.status()).toBe(303);
      const location = response.headers()["location"] ?? "";
      // The sign-in form lives in /accesso since #461.
      expect(new URL(location, "http://localhost").pathname).toBe(
        route === "/accesso/mail/invio"
          ? "/accesso"
          : route.replace("/invio", ""),
      );
      expect(location).not.toContain("marco");
      expect(location).not.toContain(PASSWORD_OK);
      expect(await response.text()).not.toContain(MAIL);
      expect((await request.get(route, { maxRedirects: 0 })).status()).toBe(
        405,
      );
    });
  }
});

test.describe("/accesso/link-scaduto", () => {
  test("tipo=conferma e tipo assente o sconosciuto: testo e azione di conferma", async ({
    page,
  }) => {
    for (const query of [
      "?tipo=conferma",
      "",
      "?tipo=altro",
      "?tipo=magiclink",
    ]) {
      await page.goto(`/accesso/link-scaduto${query}`);
      await expect(page.locator(".pagina-sistema__testo")).toHaveText(
        "I link nelle nostre mail valgono un'ora, si usano una volta sola e funzionano solo nel browser in cui li hai chiesti. Entra con mail e password: se l'indirizzo non è ancora confermato, potrai farti mandare una nuova mail da aprire qui.",
      );
      await expect(
        page.getByRole("link", { name: "Entra con la password" }),
      ).toHaveAttribute("href", "/accesso");
      // The main action already goes there: no second link (#461).
      await expect(
        page.getByRole("link", { name: "Torna all'accesso" }),
      ).toHaveCount(0);
    }
  });

  test("tipo=password: testo e azione per chiedere un nuovo link", async ({
    page,
  }) => {
    await page.goto("/accesso/link-scaduto?tipo=password");
    await expect(page.locator(".pagina-sistema__testo")).toHaveText(
      "Il link per scegliere una nuova password vale un'ora, si usa una volta sola e funziona solo nel browser in cui l'hai chiesto. Chiedine uno nuovo e aprilo qui.",
    );
    await expect(
      page.getByRole("link", { name: "Mandami un nuovo link" }),
    ).toHaveAttribute("href", "/accesso/password-dimenticata");
    await expect(
      page.getByRole("link", { name: "Torna all'accesso" }),
    ).toHaveAttribute("href", "/accesso");
  });
});

test.describe("nessun link magico", () => {
  test("CA-35: il modulo non chiama mai otp né magiclink", async ({ page }) => {
    needSupabase();
    await mockAuth(page, "/signup", { kind: "ok" });
    await mockAuth(page, "/token", { kind: "abort" });
    const calls = recordAuth(page);
    await reachCheckMail(page);
    await backToAccess(page).click();
    await expect(page).toHaveURL(/\/accesso$/);
    await submitMailForm(
      page,
      { mode: "Entra", email: MAIL, password: "una-password" },
      () => expect(alertWith(page, /Non siamo riusciti/)).toBeVisible(),
    );
    expectNoMagicLink(calls);
  });

  test("CA-37: al nostro sito arriva solo la mail, nel corpo di POST /accesso/indirizzo; nulla alla console", async ({
    page,
    baseURL,
  }) => {
    needSupabase();
    await mockAuth(page, "/signup", { kind: "ok" });
    const origin = new URL(baseURL!).origin;
    const own: string[] = [];
    const logs: string[] = [];
    const remembered: unknown[] = [];
    page.on("request", (request) => {
      if (request.url().startsWith(origin)) {
        // #556 §4.3: the one request that carries the address to our server,
        // in its body, to remember it in an HttpOnly cookie.
        if (request.url() === `${origin}/accesso/indirizzo`) {
          own.push(request.url());
          remembered.push(request.postDataJSON());
          return;
        }
        own.push(request.url(), request.postData() ?? "");
      }
    });
    page.on("framenavigated", (frame) => own.push(frame.url()));
    page.on("console", (message) => logs.push(message.text()));
    await reachCheckMail(page);
    // The address and which mail it was: never the password.
    expect(remembered).toEqual([{ kind: "conferma", email: MAIL }]);
    const joined = [...own, ...logs].join("\n");
    for (const secret of [MAIL, encodeURIComponent(MAIL), PASSWORD_OK]) {
      expect(joined).not.toContain(secret);
    }
    expect(
      await page.evaluate(() => document.documentElement.outerHTML),
    ).not.toContain(PASSWORD_OK);
  });
});
