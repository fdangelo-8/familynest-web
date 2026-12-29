import { randomUUID } from "node:crypto";
import { expect, test, type Page, type Request } from "@playwright/test";
import {
  RATE_LIMIT,
  admin,
  alertWith,
  callsTo,
  createPasswordUser,
  expectMailCount,
  mailField,
  mockAuth,
  nameField,
  newAddress,
  openSignUp,
  passwordField,
  recordAuth,
  removeByEmail,
  signInContext,
  statusWith,
  submitButton,
  submitMailForm,
  takeRememberedAddresses,
  tickRequired,
  untilHydrated,
} from "../fixtures/accesso-password";
import {
  SIZES,
  TECHNICAL,
  TEXT,
  againButton,
  checkPosta,
  needKeys,
  needStack,
  openAccess,
  resendButton,
  seedCredentials,
  sentTitle,
  snapshot,
} from "../fixtures/accesso-principale";
import { sessionCookieNames } from "../fixtures/conferma-link";
import { SEED_HOME_A } from "../fixtures/invito";
import { skipReason, usersConfigured } from "../fixtures/auth";

// Neutral messages, limits and who the calls go to (#461, CA-30 ... CA-37):
// nothing visible tells whether a mail has an account. «Seed A/B» is stood for
// by throwaway users where the identity of the seed does not matter; CA-30
// uses the real seed B because it looks for the id of the Nest of seed A.

const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;
const PASSWORD_OK = "pw-di-prova-7931";
const OTHER_PASSWORD = "un-altra-pw-5522";
const NOT_CONFIRMED = {
  kind: "status",
  status: 400,
  body: {
    code: 400,
    error_code: "email_not_confirmed",
    msg: "Email not confirmed",
  },
} as const;

function needSupabase() {
  test.skip(!supabaseUrl, "NEXT_PUBLIC_SUPABASE_URL non impostato");
}

async function submitRegister(page: Page, email: string, password: string) {
  await openSignUp(page);
  await nameField(page).fill("Carla");
  await tickRequired(page);
  await mailField(page).fill(email);
  await passwordField(page).fill(password);
  await submitButton(page).click({ noWaitAfter: true });
}

async function submitLogin(page: Page, email: string, password: string) {
  await mailField(page).fill(email);
  await passwordField(page).fill(password);
  await submitButton(page).click({ noWaitAfter: true });
}

type Outcome = { dom: string; url: string; title: string; toast?: string };

async function outcomeOf(
  page: Page,
  address: string,
  toast?: string,
): Promise<Outcome> {
  return {
    dom: await snapshot(page, address),
    url: new URL(page.url()).pathname,
    title: await page.title(),
    toast,
  };
}

function expectSame(outcomes: Array<{ name: string; outcome: Outcome }>) {
  const [first, ...others] = outcomes;
  for (const other of others) {
    expect(other.outcome, `${other.name} come ${first!.name}`).toEqual(
      first!.outcome,
    );
  }
}

// ------------------------------------------------------------- isolamento

test.describe("isolamento tra nuclei", () => {
  test("CA-30: l'utente del seed B entra da /accesso e nessuna risposta contiene SEED_HOME_A o la mail di un utente del Nest A", async ({
    page,
  }) => {
    needKeys();
    test.skip(!usersConfigured("A", "B"), skipReason("A", "B"));
    const seedB = seedCredentials("B");
    const emailA = process.env.TEST_USER_A_EMAIL as string;
    // The sign-in pages and the app have their own root layout (#672): leaving
    // /accesso is a full page load, and the requests of the page left are cut
    // short. The bodies are read when a request has finished (the body is
    // complete, no time limit), so a document that arrives in pieces is read
    // whole. Redirects (3xx) have no body and are skipped; any other read
    // error fails the test. Failed requests are kept apart: only the ones
    // aborted by the navigation are allowed.
    // The browser drops the bodies of a page once the next document has taken
    // its place, so a finished request of the old page could not be read
    // (#1195): the next document is held until those bodies have been read.
    type Read = { url: string; body: string } | { url: string; error: unknown };
    const reads: Promise<Read | null>[] = [];
    const failed: { url: string; error: string }[] = [];
    const inFlight = new Set<Request>();
    page.on("request", (request) => {
      if (["fetch", "xhr"].includes(request.resourceType())) {
        inFlight.add(request);
      }
    });
    page.on("requestfinished", (request) => {
      const type = request.resourceType();
      if (!["document", "fetch", "xhr"].includes(type)) return;
      inFlight.delete(request);
      reads.push(
        (async (): Promise<Read | null> => {
          const url = request.url();
          try {
            const response = await request.response();
            if (response === null) throw new Error("no response");
            if (response.status() >= 300 && response.status() < 400) {
              return null;
            }
            return { url, body: await response.text() };
          } catch (error) {
            return { url, error };
          }
        })(),
      );
    });
    page.on("requestfailed", (request) => {
      inFlight.delete(request);
      failed.push({
        url: request.url(),
        error: request.failure()?.errorText ?? "",
      });
    });
    const oggiRead = page.waitForEvent(
      "requestfinished",
      (request) =>
        request.resourceType() === "document" &&
        new URL(request.url()).pathname === "/oggi",
    );
    await openAccess(page);
    await page.route("**/*", async (route) => {
      if (route.request().resourceType() === "document") {
        await expect.poll(() => inFlight.size).toBe(0);
        await Promise.all(reads);
      }
      await route.fallback();
    });
    await submitLogin(page, seedB.email, seedB.password);
    await expect(page).toHaveURL(/\/oggi$/, { timeout: 15_000 });
    await oggiRead;
    const all = (await Promise.all(reads)).filter(
      (read): read is Read => read !== null,
    );
    const errors = all.flatMap((read) =>
      "error" in read ? [`${read.url} ${String(read.error)}`] : [],
    );
    expect(errors).toEqual([]);
    const bodies = all.flatMap((read) => ("body" in read ? [read] : []));
    // Positive check: the document of /oggi was read and is not empty.
    const oggi = bodies.find(
      (read) => new URL(read.url).pathname === "/oggi" && read.body.length > 0,
    );
    expect(oggi).toBeDefined();
    expect(bodies.length).toBeGreaterThan(0);
    for (const read of bodies) {
      expect(read.body, read.url).not.toContain(SEED_HOME_A);
      expect(read.body, read.url).not.toContain(emailA);
    }
    expect(
      failed.filter((request) => request.error !== "net::ERR_ABORTED"),
    ).toEqual([]);
  });
});

// ------------------------------------------------------- messaggi neutri

test.describe("messaggi neutri", () => {
  test("CA-31: Registrati con una mail già registrata mostra «Conferma la tua mail» come per una mail nuova, senza sessione né mail, e la vecchia password funziona ancora", async ({
    browser,
    baseURL,
  }) => {
    await needStack();
    const user = await createPasswordUser({ nest: true });
    const fresh = newAddress("nuova");
    try {
      const outcomes: Array<{ name: string; outcome: Outcome }> = [];
      for (const [name, address] of [
        ["mail nuova", fresh],
        ["mail già registrata", user.email],
      ] as const) {
        const context = await browser.newContext({ baseURL });
        try {
          const page = await context.newPage();
          await openAccess(page);
          await submitRegister(page, address, OTHER_PASSWORD);
          await expect(checkPosta(page)).toBeVisible({ timeout: 10_000 });
          // The code verifier of the PKCE flow is not a session.
          expect(
            (await sessionCookieNames(context)).filter(
              (name) => !name.includes("code-verifier"),
            ),
          ).toEqual([]);
          outcomes.push({ name, outcome: await outcomeOf(page, address) });
        } finally {
          await context.close();
        }
      }
      expectSame(outcomes);
      await expectMailCount(user.email, 0);

      const check = await browser.newContext({ baseURL });
      try {
        await signInContext(check, baseURL as string, user);
        expect((await sessionCookieNames(check)).length).toBeGreaterThan(0);
      } finally {
        await check.close();
      }
    } finally {
      await user.remove();
      await removeByEmail(fresh);
    }
  });

  test("CA-32: «Password dimenticata» ha lo stesso esito per una mail registrata, una mai registrata e con /recover a 429, anche dopo 60 s con «Mandami un altro link»", async ({
    browser,
    baseURL,
  }) => {
    await needStack();
    const user = await createPasswordUser();
    try {
      const outcomes: Array<{ name: string; outcome: Outcome }> = [];
      const cases = [
        { name: "mail registrata", address: user.email, limited: false },
        {
          name: "mail mai registrata",
          address: newAddress("x"),
          limited: false,
        },
        { name: "429", address: newAddress("limite"), limited: true },
      ];
      for (const item of cases) {
        const context = await browser.newContext({ baseURL });
        try {
          const page = await context.newPage();
          if (item.limited) await mockAuth(page, "/recover", RATE_LIMIT);
          await page.clock.install({ time: new Date("2026-11-18T10:00:00Z") });
          await page.goto("/accesso/password-dimenticata");
          await page.clock.pauseAt(new Date("2026-11-18T10:00:05Z"));
          await untilHydrated(
            async () => {
              await mailField(page).fill(item.address, { timeout: 2000 });
              await submitButton(page).click({
                timeout: 2000,
                noWaitAfter: true,
              });
            },
            () => expect(sentTitle(page)).toBeVisible({ timeout: 8000 }),
          );
          const first = await outcomeOf(page, item.address);
          await expect(againButton(page)).toBeDisabled();
          await page.clock.runFor(60_000);
          await againButton(page).click();
          await expect(page.getByText(TEXT.recoverResent)).toBeVisible();
          const second = await outcomeOf(
            page,
            item.address,
            await page.getByText(TEXT.recoverResent).innerText(),
          );
          outcomes.push({
            name: `${item.name}, primo invio`,
            outcome: first,
          });
          outcomes.push({
            name: `${item.name}, secondo invio`,
            outcome: second,
          });
        } finally {
          await context.close();
        }
      }
      const firsts = outcomes.filter((o) => o.name.endsWith("primo invio"));
      const seconds = outcomes.filter((o) => o.name.endsWith("secondo invio"));
      expectSame(firsts);
      expectSame(seconds);
    } finally {
      await user.remove();
    }
  });

  test("CA-33: «Manda di nuovo la mail» ha lo stesso esito visibile per un account non confermato, uno confermato e una mail mai registrata, dopo la registrazione e dopo «Entra»", async ({
    browser,
    baseURL,
  }) => {
    await needStack();
    const unconfirmed = await createPasswordUser({ confirmed: false });
    const confirmed = await createPasswordUser();
    const never = newAddress("mai");
    const registered = newAddress("registrata");
    try {
      // After «Crea account» (after the 40 s of waiting).
      const fromCheck: Array<{ name: string; outcome: Outcome }> = [];
      for (const item of [
        { name: "non confermato", address: registered, mockSignup: false },
        { name: "confermato", address: confirmed.email, mockSignup: false },
        { name: "mai registrata", address: never, mockSignup: true },
      ]) {
        const context = await browser.newContext({ baseURL });
        try {
          const page = await context.newPage();
          if (item.mockSignup) await mockAuth(page, "/signup", { kind: "ok" });
          // The local limiter answers 429 to a second mail within a minute only
          // for an address that really got one: the answer is fixed so that the
          // cases differ only by the mail (the 429 of resend is CA-34).
          await mockAuth(page, "/resend", { kind: "ok" });
          await page.clock.install({ time: new Date("2026-11-18T10:00:00Z") });
          // Hydrated before the clock stops.
          await openSignUp(page);
          await page.clock.pauseAt(new Date("2026-11-18T10:00:05Z"));
          await submitMailForm(
            page,
            {
              mode: "Registrati",
              email: item.address,
              password: PASSWORD_OK,
            },
            () => expect(checkPosta(page)).toBeVisible({ timeout: 8000 }),
          );
          await page.clock.runFor(60_000);
          await resendButton(page).click();
          await expect(page.getByText(TEXT.resent)).toBeVisible();
          fromCheck.push({
            name: item.name,
            outcome: await outcomeOf(page, item.address, TEXT.resent),
          });
        } finally {
          await context.close();
        }
      }
      expectSame(fromCheck);

      // After «Entra» with an address not confirmed.
      const fromNotice: Array<{ name: string; outcome: Outcome }> = [];
      for (const item of [
        { name: "non confermato", address: unconfirmed.email, real: true },
        { name: "confermato", address: confirmed.email, real: false },
        { name: "mai registrata", address: never, real: false },
      ]) {
        const context = await browser.newContext({ baseURL });
        try {
          const page = await context.newPage();
          // Only the unconfirmed account really gets to the view; for the
          // others the answer of /token is simulated to reach the same button.
          if (!item.real) await mockAuth(page, "/token", NOT_CONFIRMED);
          await mockAuth(page, "/resend", { kind: "ok" });
          await page.clock.install({ time: new Date("2026-11-18T10:00:00Z") });
          await openAccess(page);
          await page.clock.pauseAt(new Date("2026-11-18T10:00:05Z"));
          await submitLogin(
            page,
            item.address,
            item.real ? unconfirmed.password : PASSWORD_OK,
          );
          await expect(checkPosta(page)).toBeVisible();
          await resendButton(page).click();
          await expect(page.getByText(TEXT.resent)).toBeVisible();
          fromNotice.push({
            name: item.name,
            outcome: await outcomeOf(page, item.address, TEXT.resent),
          });
        } finally {
          await context.close();
        }
      }
      expectSame(fromNotice);
    } finally {
      await unconfirmed.remove();
      await confirmed.remove();
      await removeByEmail(registered);
      await removeByEmail(never);
    }
  });

  for (const size of SIZES) {
    test(`CA-34: con 429 su token, signup, recover e resend l'avviso è informativo e senza testo tecnico (${size.name} px)`, async ({
      page,
    }) => {
      needSupabase();
      await page.setViewportSize({ width: size.width, height: size.height });
      const noTechnical = async () => {
        const texts = await page.getByRole("status").allInnerTexts();
        expect(texts.join(" ")).not.toMatch(TECHNICAL);
      };

      // token
      await mockAuth(page, "/token", RATE_LIMIT);
      await openAccess(page);
      await submitLogin(page, "marco@esempio.test", PASSWORD_OK);
      await expect(statusWith(page, TEXT.limitLogin)).toBeVisible();
      await noTechnical();
      await page.unrouteAll({ behavior: "ignoreErrors" });

      // signup
      await mockAuth(page, "/signup", RATE_LIMIT);
      await openAccess(page);
      await submitRegister(page, "nuova@esempio.test", PASSWORD_OK);
      // #553 CA-S3: the 429 of /signup looks like a success, with no notice.
      await expect(checkPosta(page)).toBeVisible();
      await noTechnical();
      await page.unrouteAll({ behavior: "ignoreErrors" });

      // resend, after «Entra» with an address not confirmed
      await mockAuth(page, "/token", NOT_CONFIRMED);
      await mockAuth(page, "/resend", RATE_LIMIT);
      await openAccess(page);
      await submitLogin(page, "marco@esempio.test", PASSWORD_OK);
      await expect(checkPosta(page)).toBeVisible();
      await resendButton(page).click();
      // CA-33 wins over CA-34 here (decision in #461): the 429 of /resend
      // looks like a sent mail, with no notice.
      await expect(page.getByText(TEXT.resent)).toBeVisible();
      await expect(
        page.getByRole("alert").filter({ hasText: /\S/ }),
      ).toHaveCount(0);
      await noTechnical();
      await page.unrouteAll({ behavior: "ignoreErrors" });

      // recover: the 429 looks like a success (CA-32), and shows nothing technical
      await mockAuth(page, "/recover", RATE_LIMIT);
      await page.goto("/accesso/password-dimenticata");
      await untilHydrated(
        async () => {
          await mailField(page).fill("marco@esempio.test", { timeout: 2000 });
          await submitButton(page).click({ timeout: 2000, noWaitAfter: true });
        },
        () => expect(sentTitle(page)).toBeVisible({ timeout: 8000 }),
      );
      await noTechnical();
      expect(await page.getByRole("main").innerText()).not.toMatch(TECHNICAL);
    });
  }

  test("CA-35: la password va solo a <Supabase>/auth/v1/; all'origine dell'app arriva solo la mail, nel corpo di POST /accesso/indirizzo", async ({
    page,
    baseURL,
  }) => {
    needSupabase();
    const address = "marco@esempio.test";
    const secret = "pw-segreta-per-CA35";
    const seen: Array<{ url: string; body: string }> = [];
    page.on("request", (request) =>
      seen.push({ url: request.url(), body: request.postData() ?? "" }),
    );
    await mockAuth(page, "/token", NOT_CONFIRMED);
    await mockAuth(page, "/resend", { kind: "ok" });
    await mockAuth(page, "/signup", { kind: "ok" });
    await mockAuth(page, "/recover", { kind: "ok" });
    const calls = recordAuth(page);

    await openAccess(page);
    await submitLogin(page, address, secret);
    await expect(checkPosta(page)).toBeVisible();
    await resendButton(page).click();
    await expect.poll(() => callsTo(calls, "/resend").length).toBe(1);
    await openAccess(page);
    await submitRegister(page, address, secret);
    await expect(checkPosta(page)).toBeVisible();
    await page.goto("/accesso/password-dimenticata");
    await untilHydrated(
      async () => {
        await mailField(page).fill(address, { timeout: 2000 });
        await submitButton(page).click({ timeout: 2000, noWaitAfter: true });
      },
      () => expect(sentTitle(page)).toBeVisible({ timeout: 8000 }),
    );

    const mentions = (text: string) =>
      [address, encodeURIComponent(address), secret].some((value) =>
        text.includes(value),
      );
    // #556 §4.3: once a mail has left, the address (never the password) goes to
    // our server to be kept in an HttpOnly cookie.
    const remembered = takeRememberedAddresses(seen);
    // «Rimanda la mail», «Registrati», «password dimenticata».
    expect(remembered).toEqual([
      { kind: "conferma", email: address },
      { kind: "conferma", email: address },
      { kind: "password", email: address },
    ]);
    const carrying = seen.filter((r) => mentions(r.url) || mentions(r.body));
    expect(carrying.length).toBeGreaterThan(0);
    for (const request of carrying) {
      expect(request.url.startsWith(`${supabaseUrl}/auth/v1/`)).toBe(true);
    }
    const origin = new URL(baseURL as string).origin;
    for (const request of seen.filter((r) => r.url.startsWith(origin))) {
      expect(mentions(request.url), request.url).toBe(false);
      expect(mentions(request.body), request.url).toBe(false);
    }
  });

  test("CA-36: la password con spazio iniziale e finale arriva a signup identica; con 73 caratteri non parte nessuna richiesta e compare l'errore", async ({
    page,
  }) => {
    needSupabase();
    await mockAuth(page, "/signup", { kind: "ok" });
    const calls = recordAuth(page);
    await openAccess(page);
    await submitRegister(page, "nuova@esempio.test", " abcdefg ");
    await expect(checkPosta(page)).toBeVisible();
    const [signup] = callsTo(calls, "/signup");
    expect(signup?.body["password"]).toBe(" abcdefg ");

    await openAccess(page);
    await submitRegister(page, "nuova@esempio.test", "a".repeat(73));
    await expect(page.getByText(TEXT.tooLong)).toBeVisible();
    expect(callsTo(calls, "/signup")).toHaveLength(1);
  });

  test("CA-37: dopo l'accesso con Google sulla stessa mail, mail e password dell'account non confermato danno l'avviso «credenziali», senza sessione", async ({
    browser,
    baseURL,
  }) => {
    needKeys();
    const user = await createPasswordUser({ confirmed: false });
    try {
      // The local stack has no Google: the effect of the sign-in with the same
      // mail (mail confirmed by the provider, the password of the unconfirmed
      // registration gone) is simulated with the administrative key.
      const { error } = await admin().auth.admin.updateUserById(user.id, {
        email_confirm: true,
        password: randomUUID(),
        app_metadata: {
          provider: "google",
          providers: ["email", "google"],
          familynest_test_user: true,
        },
      });
      expect(error).toBeNull();

      const context = await browser.newContext({ baseURL });
      try {
        const tab = await context.newPage();
        await openAccess(tab);
        await submitLogin(tab, user.email, user.password);
        await expect(alertWith(tab, TEXT.credentials)).toBeVisible();
        expect(await sessionCookieNames(context)).toEqual([]);
      } finally {
        await context.close();
      }
    } finally {
      await user.remove();
    }
  });
});
