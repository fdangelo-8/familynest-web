import { randomBytes } from "node:crypto";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { expect, test, type Page } from "@playwright/test";
import {
  skipReason,
  signInAs,
  usersConfigured,
  type TestUserKey,
} from "../fixtures/auth";
import {
  NEST_A,
  NEST_B,
  adminClient,
  householdIdByName,
  isMobileProject,
} from "../fixtures/invito";
import {
  COOKIE,
  alertWith,
  anonClient,
  backControl,
  clickUntil,
  colorGroup,
  colorNames,
  colorPageReady,
  continueButton,
  expectedLead,
  h1,
  inviteCookie,
  lauraInvite,
  linkOf,
  mentions,
  radio,
  rawHtml,
  romeInstant,
  seedClient,
  setInviteCookie,
  statusWith,
  withDeSantisNest,
  withNestAndVisitor,
  visibleButtons,
  type Color,
} from "../fixtures/invito-ingresso";
import {
  throwawayConfigured,
  throwawaySkipReason,
} from "../fixtures/throwaway-user";
import { isValidInviteToken } from "../../src/lib/invitations";
import { HOUSEHOLD_FULL_MESSAGE } from "../../src/lib/household-limits";
import { answerContinue } from "../visual/invito-ingresso-helpers";

// Ingresso con invito (#16): pages /invito, /invito/colore and the technical
// routes /invito/<token> and /invito/chiudi, one test per acceptance criterion
// (CA-1 ... CA-34, CA-34 is in tests/a11y/invito-ingresso.spec.ts) plus the two
// checks asked by the coordinator on 30/10: the «+N» with many members and the
// order of the colours «scelto, liberi, presi».
//
// The seed users only read (A = Marco, B = Giulia, C = no Nest): the invitation
// of Laura is never changed. Whatever changes data (message, expiry, joining
// the Nest) uses a throwaway Nest «Casa De Santis» (U: Ilaria, Davide, Pietro)
// and a throwaway visitor without a Nest (V). Where the criterion names Marco
// and Laura for such a case, the tests use Ilaria and Davide.
//
// Redirects that start inside <Suspense> can be made by the browser, not by
// the server: the tests check the final address and the invitation cookie,
// never the HTTP code (except for the link route, which answers 303 itself).

test.use({ locale: "it-IT", timezoneId: "Europe/Rome" });

function needsUsers(...keys: TestUserKey[]) {
  test.skip(!usersConfigured(...keys), skipReason(...keys));
}
function needsThrowaway() {
  test.skip(!throwawayConfigured(), throwawaySkipReason);
}
function onlyMobile() {
  test.skip(!isMobileProject(), "Disposizione solo mobile (390 px)");
}
function onlyDesktop() {
  test.skip(isMobileProject(), "Disposizione solo desktop (1280 px)");
}
const originOf = (baseURL: string | undefined) =>
  new URL(baseURL as string).origin;

const OTHER_NEST_TEXT =
  "Con un account per ora si sta in un solo Nest. Il Nest in cui sei resta com'è.";
const ENDED_PATH = "/accesso/link-scaduto?tipo=invito";

/** Text of what is visible (some texts differ between phone and computer). */
const visibleText = (page: Page, text: string) =>
  page.getByText(text, { exact: true }).filter({ visible: true });

/** Where an invitation that cannot be used leads (#555 §4): «Link scaduto». */
async function expectExpired(page: Page, { signedIn = false } = {}) {
  await expect(page).toHaveURL(
    new RegExp(`${ENDED_PATH.replace("?", "\\?")}$`),
  );
  await expect(h1(page)).toHaveText("Questo invito non vale più");
  // Signed in without a Nest there is no sign-in to go back to.
  await expect(
    page.getByRole("link", {
      name: signedIn ? "Crea il tuo Nest" : "Ho già un account: entra",
    }),
  ).toHaveAttribute(
    "href",
    signedIn ? "/invito/chiudi?vai=onboarding" : "/accesso",
  );
  await expect(
    page.getByRole("button", { name: /^Entra con (Apple|Google)$/ }),
  ).toHaveCount(0);
  await expect(
    page.getByRole("link", { name: "Entra con la mail" }),
  ).toHaveCount(0);
  // After the client navigation the previous page may stay in the DOM,
  // hidden: only what is visible counts.
  await expect(page.locator(".avatar").filter({ visible: true })).toHaveCount(
    0,
  );
}

/** The state «Sei già in un altro Nest» (CA-28). */
async function expectOtherNest(page: Page) {
  await expect(h1(page)).toHaveCount(1);
  await expect(h1(page)).toHaveText("Sei già in un altro Nest.");
  await expect(visibleText(page, OTHER_NEST_TEXT)).toBeVisible();
  const go = page.getByRole("link", { name: "Vai a Oggi" });
  await expect(go).toBeVisible();
  await expect(go).toHaveAttribute("href", "/oggi");
}

/** The normal state of the welcome page for Laura (CA-2 and CA-3). */
async function expectLauraWelcome(page: Page, expiresAt: string) {
  if (isMobileProject()) {
    await expect(h1(page)).toHaveText("Marco ti aspetta in Casa D'Angelo", {
      useInnerText: true,
    });
  } else {
    await expect(h1(page)).toHaveText("Entra in Casa D'Angelo", {
      useInnerText: true,
    });
  }
  await expect(
    page.getByRole("button", { name: "Entra con Apple" }),
  ).toBeVisible();
  await expect(
    page.getByRole("button", { name: "Entra con Google" }),
  ).toBeVisible();
  await expect(
    page.getByRole("link", { name: "Entra con la mail" }),
  ).toBeVisible();
  const second = isMobileProject()
    ? "Non serve scaricare niente: puoi restare nel browser."
    : "Preferisci il telefono? Apri lo stesso link da lì.";
  await expect(validity(page)).toHaveText(
    `${expectedLead(expiresAt)} ${second}`,
    { useInnerText: true },
  );
  // #555 CA-40: the neutral legal line.
  await expect(page.locator(".riga-legale")).toHaveText(
    "Le regole del servizio sono nei Termini d'uso. Come trattiamo i tuoi dati è scritto nell'Informativa sulla privacy.",
  );
  await expect(page.getByText("Continuando accetti")).toHaveCount(0);
}

/** The line with the validity of the invitation. */
const validity = (page: Page) =>
  page.locator("main p").filter({ hasText: "Invito valido" });

/** The avatars one can see in the page (the roof on a phone, the message). */
const shownAvatars = (page: Page) =>
  page.locator("main .avatar").filter({ visible: true });

// ================================================================ contenuto

test.describe("formato del codice di invito (#417)", () => {
  test("CA-1: un codice è valido solo con 64 caratteri esadecimali minuscoli", () => {
    expect(isValidInviteToken("a".repeat(64))).toBe(true);
    expect(isValidInviteToken(randomBytes(32).toString("hex"))).toBe(true);
    expect(isValidInviteToken("0123456789abcdef".repeat(4))).toBe(true);

    const refused: unknown[] = [
      "",
      "a".repeat(32),
      "a".repeat(63),
      "a".repeat(65),
      "a".repeat(128),
      "A".repeat(64),
      "0123456789ABCDEF".repeat(4),
      "g".repeat(64),
      "z".repeat(64),
      `${"a".repeat(63)} `,
      `${"a".repeat(63)}\n`,
      null,
      undefined,
      42,
    ];
    for (const value of refused) {
      expect(isValidInviteToken(value), JSON.stringify(value)).toBe(false);
    }
  });

  test("CA-2: /invito/<63 o 65 caratteri> cancella il cookie e manda a «Link scaduto»", async ({
    page,
    baseURL,
  }) => {
    const origin = originOf(baseURL);
    // A cookie with a valid-looking token: it must be gone after the link.
    await setInviteCookie(page, baseURL as string, "b".repeat(64));
    expect(await inviteCookie(page)).toBeDefined();

    // Requests the browser sends to Supabase. The route runs on the server,
    // so its database call is not visible here: the proof that a malformed
    // token never reaches the database is in `src/lib/invitations.ts`, which
    // returns before `getInvitationPreview`.
    const supabaseOrigin = new URL(
      process.env.NEXT_PUBLIC_SUPABASE_URL ?? "https://supabase.invalid",
    ).origin;
    const toSupabase: string[] = [];
    page.on("request", (request) => {
      if (new URL(request.url()).origin === supabaseOrigin) {
        toSupabase.push(request.url());
      }
    });

    for (const token of ["c".repeat(63), "d".repeat(65)]) {
      await setInviteCookie(page, baseURL as string, "b".repeat(64));
      await page.goto(linkOf(origin, token));
      await expect(page).toHaveURL(`${origin}${ENDED_PATH}`);
      expect(
        await inviteCookie(page),
        `cookie per ${token.length} caratteri`,
      ).toBeUndefined();
    }
    expect(toSupabase).toEqual([]);
  });
});

test.describe("benvenuto (07)", () => {
  test("CA-1: il link salva il token in un cookie HttpOnly e manda a /invito", async ({
    page,
    baseURL,
  }) => {
    needsUsers("A");
    const origin = originOf(baseURL);
    const laura = await lauraInvite();
    const link = linkOf(origin, laura.token);

    // The route answers by itself: 303 with the cookie.
    const response = await page.request.get(link, { maxRedirects: 0 });
    expect(response.status()).toBe(303);
    expect(
      new URL(response.headers()["location"]!, origin).href,
      "destinazione del redirect",
    ).toBe(`${origin}/invito`);
    const cookies = response
      .headersArray()
      .filter((header) => header.name.toLowerCase() === "set-cookie")
      .map((header) => header.value);
    const setCookie = cookies.find((value) => value.startsWith(`${COOKIE}=`));
    expect(setCookie, "Set-Cookie per familynest_invito").toBeDefined();
    expect(setCookie).toMatch(/;\s*HttpOnly/i);
    expect(setCookie).toMatch(/;\s*SameSite=Lax/i);
    expect(setCookie).toMatch(/;\s*Path=\//i);
    const maxAge = Number(/;\s*Max-Age=(\d+)/i.exec(setCookie!)?.[1]);
    expect(maxAge).toBeGreaterThanOrEqual(1);
    expect(maxAge).toBeLessThanOrEqual(86_400);

    // In the browser: final address exactly /invito, token out of reach.
    await page.context().clearCookies();
    await page.goto(link);
    await expect(h1(page)).toBeVisible();
    await expect(page).toHaveURL(`${origin}/invito`);
    expect(await page.evaluate(() => document.cookie)).not.toContain(
      laura.token,
    );
    const cookie = await inviteCookie(page);
    expect(cookie?.value).toBe(laura.token);
    expect(cookie?.httpOnly).toBe(true);
    expect(cookie?.sameSite).toBe("Lax");
    expect(cookie?.path).toBe("/");
  });

  test("CA-2: su mobile 07 mostra titolo, accessi, nota e il solo pallino di chi invita", async ({
    page,
    baseURL,
  }) => {
    needsUsers("A");
    onlyMobile();
    const laura = await lauraInvite();
    await page.goto(linkOf(originOf(baseURL), laura.token));
    await expectLauraWelcome(page, laura.expires_at);
    await expect(
      page
        .getByRole("link", { name: "Termini d'uso" })
        .filter({ visible: true }),
    ).toHaveAttribute("href", "/termini");
    await expect(
      page
        .getByRole("link", { name: "Informativa sulla privacy" })
        .filter({ visible: true }),
    ).toHaveAttribute("href", "/privacy");

    // Under the roof only whoever invites and one empty place (#555 §5).
    await expect(shownAvatars(page)).toHaveCount(1);
    await expect(shownAvatars(page)).toHaveText("M");
    await expect(shownAvatars(page)).toHaveClass(/membro-pomodoro/);
    await expect(page.locator(".tetto-casa__vuoto--respira")).toBeVisible();
    await expect(page.locator(".messaggio-invito")).toHaveCount(0);
  });

  test("CA-3, #555 CA-13: su desktop un solo h1 «Entra in …», la frase della scena e il posto tenuto", async ({
    page,
    baseURL,
  }) => {
    needsUsers("A");
    onlyDesktop();
    const laura = await lauraInvite();
    await page.goto(linkOf(originOf(baseURL), laura.token));
    await expect(h1(page)).toHaveCount(1);
    await expect(
      visibleText(
        page,
        "Marco ti ha tenuto un posto. Scegli come entrare: ci vuole un minuto.",
      ),
    ).toBeVisible();
    await expect(page.locator(".accesso-cornice__frase")).toHaveText(
      "Marco ti aspetta in Casa D'Angelo.",
      { useInnerText: true },
    );
    await expect(
      visibleText(
        page,
        "Calendario, spesa e cose da fare di tutti: nello stesso posto.",
      ),
    ).toBeVisible();
    await expectLauraWelcome(page, laura.expires_at);
  });

  test("CA-4, #555 CA-14: nessun pallino degli altri e HTML senza dati degli altri membri", async ({
    page,
    baseURL,
  }) => {
    needsUsers("A");
    const laura = await lauraInvite();
    await page.goto(linkOf(originOf(baseURL), laura.token));
    await expect(h1(page)).toBeVisible();
    // On a phone whoever invites is under the roof; on a computer no roof.
    await expect(shownAvatars(page)).toHaveCount(isMobileProject() ? 1 : 0);

    // Every name, id and date that must not reach the browser.
    const admin = adminClient();
    const householdId = await householdIdByName(NEST_A);
    const { data: members, error } = await admin
      .from("household_members")
      .select("id")
      .eq("household_id", householdId);
    expect(error).toBeNull();
    const forbidden = [
      laura.token,
      householdId,
      laura.id,
      ...(members ?? []).map((m) => m.id as string),
      "2016-12-14",
      "2020-04-02",
    ];
    const html = await rawHtml(page, "/invito");
    expect(html, "la pagina è davvero quella dell'invito").toContain(
      "ti aspetta",
    );
    for (const value of forbidden) expect(html).not.toContain(value);
    for (const word of ["Sofia", "Tommaso", "Biscotto", "Laura"]) {
      expect(mentions(html, word), word).toBe(false);
    }
    // Neither the text nor the names of the accessibility tree.
    const text = await page.locator("body").innerText();
    for (const word of ["Sofia", "Tommaso", "Biscotto", "Laura"]) {
      expect(text).not.toContain(word);
    }
  });

  test("CA-5: il messaggio di chi invita compare nel fumetto", async ({
    page,
    baseURL,
  }) => {
    needsThrowaway();
    await withDeSantisNest(async (nest) => {
      const update = await nest.owner.admin
        .from("invitations")
        .update({ message: "Entra anche tu!" })
        .eq("id", nest.invite.id);
      expect(update.error).toBeNull();
      await page.goto(linkOf(originOf(baseURL), nest.invite.token));
      const bubble = page.locator(".messaggio-invito");
      await expect(bubble.locator("figcaption")).toHaveText("Ilaria");
      await expect(bubble.locator("blockquote")).toHaveText(
        "Messaggio di Ilaria: Entra anche tu!",
      );
      await expect(bubble.locator(".avatar")).toHaveClass(/membro-pomodoro/);
    });
  });

  test("CA-6: la scadenza dice «domani alle 12:00» e «oggi alle 23:59»", async ({
    page,
    baseURL,
  }) => {
    needsThrowaway();
    await withDeSantisNest(async (nest) => {
      const link = linkOf(originOf(baseURL), nest.invite.token);
      const lead = validity(page);

      const tomorrow = romeInstant(1, 12, 0).toISOString();
      let update = await nest.owner.admin
        .from("invitations")
        .update({ expires_at: tomorrow })
        .eq("id", nest.invite.id);
      expect(update.error).toBeNull();
      await page.goto(link);
      await expect(lead).toContainText(
        "Invito valido fino a domani alle 12:00.",
      );

      // Only while 23:59 of today is still ahead.
      const lastMinute = romeInstant(0, 23, 59);
      if (lastMinute.getTime() - Date.now() > 5 * 60_000) {
        update = await nest.owner.admin
          .from("invitations")
          .update({ expires_at: lastMinute.toISOString() })
          .eq("id", nest.invite.id);
        expect(update.error).toBeNull();
        await page.goto(link);
        await expect(lead).toContainText(
          "Invito valido fino a oggi alle 23:59.",
        );
      }
    });
  });

  test("CA-7, #555 CA-17: un invito scaduto porta a «Link scaduto», il cookie resta un giorno e del Nest arriva solo chi invita", async ({
    page,
    baseURL,
  }) => {
    needsThrowaway();
    await withDeSantisNest(async (nest) => {
      const expired = await nest.inviteFor(
        await nest.addMember("Franco", "lampone"),
        "expired",
      );
      const link = linkOf(originOf(baseURL), expired.token);

      // The page of an invitation that is gone says nothing of the Nest, even
      // when the cookie is still there.
      await setInviteCookie(page, baseURL as string, expired.token);
      const html = await rawHtml(page, "/invito");
      for (const word of [
        "Casa De Santis",
        "Ilaria",
        "Davide",
        "Franco",
        "Pietro",
      ]) {
        expect(html, word).not.toContain(word);
      }
      await page.context().clearCookies();

      await page.goto(link);
      await expectExpired(page);
      await expect(
        page.getByRole("button", { name: "Chiedi un link nuovo" }),
      ).toBeVisible();
      const cookie = await inviteCookie(page);
      expect(cookie?.value).toBe(expired.token);
      const hours = (cookie!.expires - Date.now() / 1000) / 3600;
      expect(hours).toBeGreaterThan(23);
      expect(hours).toBeLessThanOrEqual(24);
    });
  });

  test("CA-8: token inventato, malformato, revocato o già usato: sempre lo stesso errore", async ({
    page,
    baseURL,
  }) => {
    needsThrowaway();
    await withNestAndVisitor(async (nest, visitor) => {
      const origin = originOf(baseURL);
      const revoked = await nest.inviteFor(
        await nest.addMember("Elena", "peonia"),
        "revoked",
      );
      const usedMember = await nest.addMember("Franco", "lampone");
      const used = await nest.inviteFor(usedMember);
      const accepted = await visitor.client.rpc(
        "accept_invitation_with_color",
        {
          p_token: used.token,
          p_color: "lampone",
        },
      );
      expect(accepted.error).toBeNull();

      const tokens = [
        randomBytes(32).toString("hex"),
        "abc",
        revoked.token,
        used.token,
      ];
      for (const token of tokens) {
        await page.goto(linkOf(origin, token));
        await expectExpired(page);
        expect(await inviteCookie(page), "cookie dopo il link").toBeUndefined();
      }
    });
  });

  test("CA-9: senza il cookie dell'invito /invito mostra lo stato errore", async ({
    page,
  }) => {
    test.skip(!process.env.NEXT_PUBLIC_SUPABASE_URL, "Supabase non impostato");
    await page.goto("/invito");
    await expectExpired(page);
    expect(await inviteCookie(page)).toBeUndefined();
  });

  test("CA-10: «Entra con Google» mette il bottone in caricamento e non porta il token", async ({
    page,
    baseURL,
  }) => {
    needsUsers("A");
    const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL as string;
    const origin = originOf(baseURL);
    const laura = await lauraInvite();
    const authorize: string[] = [];
    // 204: the browser stays on the page, so the loading state stays too.
    await page.route(`${supabaseUrl}/auth/v1/authorize*`, async (route) => {
      authorize.push(route.request().url());
      await route.fulfill({ status: 204 });
    });
    await page.goto(linkOf(origin, laura.token));
    await expect(
      page.getByRole("button", { name: "Entra con Google" }),
    ).toBeVisible();

    await clickUntil(
      page.getByRole("button", { name: "Entra con Google" }),
      () =>
        expect
          .poll(() => authorize.length, { timeout: 2000 })
          .toBeGreaterThan(0),
    );
    // Read from the DOM: while the browser is being sent to the provider the
    // locators wait for that navigation (same as tests/e2e/login.spec.ts).
    await expect
      .poll(() => visibleButtons(page))
      .toEqual(
        expect.arrayContaining([
          expect.objectContaining({
            text: "Accesso con Google in corso",
            busy: "true",
          }),
          expect.objectContaining({
            text: "Entra con Apple",
            disabled: true,
          }),
        ]),
      );

    expect(authorize).toHaveLength(1);
    const raw = new URL(authorize[0]!).searchParams.get("redirect_to");
    expect(raw).not.toBeNull();
    expect(decodeURIComponent(raw!)).toBe(
      `${origin}/auth/callback?provider=google&next=/invito/colore`,
    );
    expect(authorize[0]).not.toContain(laura.token);
  });

  test("CA-11: accesso annullato presso Google: avviso sulla 07 con il cookie, su /accesso senza", async ({
    page,
    baseURL,
  }) => {
    needsUsers("A");
    const origin = originOf(baseURL);
    const laura = await lauraInvite();
    const cancelled =
      "Accesso con Google annullato. Riprova o scegli un altro modo per entrare.";

    // Without the cookie: as today.
    await page.goto("/auth/callback?provider=google&error=access_denied");
    await expect(page).toHaveURL(`${origin}/accesso?errore=google&annullato=1`);

    // With the cookie: back to the invitation.
    await page.goto(linkOf(origin, laura.token));
    await page.goto("/auth/callback?provider=google&error=access_denied");
    await expect(page).toHaveURL(`${origin}/invito?errore=google&annullato=1`);
    await expect(statusWith(page, cancelled)).toBeVisible();
    await expect(
      page.getByRole("button", { name: "Riprova" }).filter({ visible: true }),
    ).toBeVisible();
    await expectLauraWelcome(page, laura.expires_at);
  });

  test("CA-12, #555 CA-3: «Entra con la mail» porta a /accesso e il cookie resta", async ({
    page,
    baseURL,
  }) => {
    needsUsers("A");
    const laura = await lauraInvite();
    await page.goto(linkOf(originOf(baseURL), laura.token));
    await page.getByRole("link", { name: "Entra con la mail" }).click();
    await expect(page).toHaveURL(`${originOf(baseURL)}/accesso`);
    expect((await inviteCookie(page))?.value).toBe(laura.token);
  });
});

// ================================================= accesso e giro dei redirect

test.describe("accesso e redirect", () => {
  test("CA-36: C con il cookie va da /accesso a /invito/colore, senza va a /onboarding", async ({
    page,
    baseURL,
  }) => {
    needsUsers("C");
    const origin = originOf(baseURL);
    const laura = await lauraInvite();
    await signInAs(page.context(), baseURL as string, "C");
    await page.goto(linkOf(origin, laura.token));
    await expect(page).toHaveURL(`${origin}/invito/colore`);
    await page.goto("/accesso");
    await expect(page).toHaveURL(`${origin}/invito/colore`);

    await page.context().clearCookies({ name: COOKIE });
    await page.goto("/accesso");
    await expect(page).toHaveURL(/\/onboarding(\/|$)/);
  });

  test("CA-36: senza sessione /invito/colore porta a /invito o /accesso; C senza cookie a /onboarding", async ({
    page,
    baseURL,
  }) => {
    needsUsers("C");
    const origin = originOf(baseURL);
    const laura = await lauraInvite();

    // Visitor without a session, with the cookie.
    await page.goto(linkOf(origin, laura.token));
    await page.goto("/invito/colore");
    await expect(page).toHaveURL(`${origin}/invito`);
    await expect(h1(page)).toBeVisible();

    // Without the cookie.
    await page.context().clearCookies();
    await page.goto("/invito/colore");
    await expect(page).toHaveURL(`${origin}/accesso`);

    // C with a session and no cookie.
    await signInAs(page.context(), baseURL as string, "C");
    await page.goto("/invito/colore");
    await expect(page).toHaveURL(/\/onboarding(\/|$)/);
  });

  test("#555 decisione del 28/12: senza Nest, da un invito scaduto si crea il proprio Nest, senza giri", async ({
    page,
    baseURL,
  }) => {
    needsThrowaway();
    await withNestAndVisitor(async (nest, visitor) => {
      const origin = originOf(baseURL);
      const expired = await nest.inviteFor(
        await nest.addMember("Franco", "lampone"),
        "expired",
      );
      await visitor.signInContext(page.context(), baseURL as string);
      // The cookie is there, the invitation is no longer valid.
      await setInviteCookie(page, baseURL as string, expired.token);

      await page.goto("/invito/colore");
      await expectExpired(page, { signedIn: true });
      // Showing the page (and its link) deletes nothing.
      await page.waitForLoadState("networkidle");
      expect((await inviteCookie(page))?.value).toBe(expired.token);

      // The way out: the cookie goes, then one's own Nest.
      await page.getByRole("link", { name: "Crea il tuo Nest" }).click();
      await expect(page).toHaveURL(`${origin}/onboarding`);
      await expect.poll(() => inviteCookie(page)).toBeUndefined();
      // No loop back to «Link scaduto».
      await page.goto("/accesso");
      await expect(page).toHaveURL(`${origin}/onboarding`);
    });
  });

  test("#555 decisione del 28/12: chi ha già un Nest e apre un link scaduto va a /oggi e il cookie si cancella", async ({
    page,
    baseURL,
  }) => {
    needsThrowaway();
    needsUsers("A");
    await withNestAndVisitor(async (nest) => {
      const expired = await nest.inviteFor(
        await nest.addMember("Franco", "lampone"),
        "expired",
      );
      await signInAs(page.context(), baseURL as string, "A");
      await page.goto(linkOf(originOf(baseURL), expired.token));
      await expect(page).toHaveURL(`${originOf(baseURL)}/oggi`);
      await expect.poll(() => inviteCookie(page)).toBeUndefined();
    });
  });

  test("CA-27: A, già nel Nest dell'invito, va a /oggi e l'invito resta com'è", async ({
    page,
    baseURL,
  }) => {
    needsUsers("A");
    const origin = originOf(baseURL);
    const laura = await lauraInvite();
    await signInAs(page.context(), baseURL as string, "A");
    await page.goto(linkOf(origin, laura.token));
    await expect(page).toHaveURL(`${origin}/oggi`);
    expect(await inviteCookie(page)).toBeUndefined();
    const after = await lauraInvite();
    expect(after.id).toBe(laura.id);
    expect(after.status).toBe("pending");
  });

  test("CA-28 bis: un altro Nest con lo stesso nome non è il Nest dell'invito", async ({
    page,
    baseURL,
  }) => {
    needsThrowaway();
    await withNestAndVisitor(async (nest, visitor) => {
      const origin = originOf(baseURL);
      // The visitor founds a Nest with the very same name as the one inviting.
      const created = await visitor.client.rpc("create_household", {
        name: nest.nest,
        household_type: "single",
        member_name: "Giorgio",
        color: "pomodoro",
      });
      expect(created.error).toBeNull();
      await visitor.signInContext(page.context(), baseURL as string);
      await page.goto(linkOf(origin, nest.invite.token));
      await expect(page).toHaveURL(/\/invito(\?stato=altro-nest)?$/);
      await expectOtherNest(page);
      expect(await inviteCookie(page)).toBeUndefined();
    });
  });

  test("CA-28: B, in un altro Nest, vede «Sei già in un altro Nest» e non il Nest dell'invito", async ({
    page,
    baseURL,
  }) => {
    needsUsers("B");
    const origin = originOf(baseURL);
    const laura = await lauraInvite();
    await signInAs(page.context(), baseURL as string, "B");

    // The page sent while the cookie is still there carries nothing of the Nest.
    await setInviteCookie(page, baseURL as string, laura.token);
    const early = await rawHtml(page, "/invito");
    for (const word of ["Marco", "Laura", "Sofia"]) {
      expect(mentions(early, word), word).toBe(false);
    }
    expect(early).not.toMatch(/D(&#x27;|&#39;|')Angelo/);
    await page.context().clearCookies({ name: COOKIE });

    await page.goto(linkOf(origin, laura.token));
    await expect(page).toHaveURL(/\/invito(\?stato=altro-nest)?$/);
    await expectOtherNest(page);
    const text = await page.locator("body").innerText();
    for (const word of ["Casa D'Angelo", "Marco", "Laura"]) {
      expect(text).not.toContain(word);
    }
    expect(await inviteCookie(page)).toBeUndefined();

    // Nothing changed in the database.
    const after = await lauraInvite();
    expect(after.id).toBe(laura.id);
    const admin = adminClient();
    const { data: lauraRow } = await admin
      .from("household_members")
      .select("user_id")
      .eq("id", laura.member_id)
      .single();
    expect(lauraRow?.user_id).toBeNull();
    const { data: giulia } = await admin
      .from("household_members")
      .select("household_id, user_id")
      .eq("id", "b1000000-0000-4000-8000-000000000001")
      .single();
    expect(giulia?.household_id).toBe(await householdIdByName(NEST_B));
    expect(giulia?.user_id).not.toBeNull();
  });
});

// ============================================================ colore (08)

test.describe("il tuo colore (08)", () => {
  /** C on the colour page of Laura. */
  async function colorAsC(page: Page, baseURL: string | undefined) {
    const laura = await lauraInvite();
    await signInAs(page.context(), baseURL as string, "C");
    // Signed in without a Nest the link leads to the colour page (#555).
    await page.goto(linkOf(originOf(baseURL), laura.token));
    await expect(page).toHaveURL(/\/invito\/colore$/);
    await colorPageReady(page);
    return laura;
  }

  // The base order of the colours, whoever has them (#555 §3.1).
  const LAURA_ORDER = [
    "Corallo (già di Marco)",
    "Glicine",
    "Menta (già di Sofia)",
    "Blu (già di Tommaso)",
    "Rosa",
    "Azzurro",
    "Sabbia",
    "Ardesia",
    "Ambra (già di Biscotto)",
    "Cannella",
  ];

  test("CA-14, #555 CA-23, CA-34: su mobile la 08 mostra passo, pallino, colori e nota", async ({
    page,
    baseURL,
  }) => {
    needsUsers("C");
    onlyMobile();
    await colorAsC(page, baseURL);
    await expect(h1(page)).toHaveText("Scegli il tuo colore");
    const bar = page.getByRole("progressbar", { name: "Passo 1 di 2" });
    await expect(bar).toBeVisible();
    await expect(bar).toHaveAttribute("aria-valuenow", "1");
    await expect(bar).toHaveAttribute("aria-valuemax", "2");
    for (const gone of ["Ciao Laura", "Per l'account", "Esci"]) {
      await expect(page.getByText(gone)).toHaveCount(0);
    }

    const preview = page.locator(".invito-colore__avatar");
    await expect(preview).toHaveText("L");
    await expect(preview).toHaveClass(/membro-glicine/);

    await expect(colorGroup(page).getByRole("radio")).toHaveCount(10);
    await expect(radio(page, "Glicine")).toHaveAttribute(
      "aria-checked",
      "true",
    );
    for (const name of [
      "Corallo (già di Marco)",
      "Menta (già di Sofia)",
      "Blu (già di Tommaso)",
      "Ambra (già di Biscotto)",
    ]) {
      await expect(radio(page, name)).toBeDisabled();
    }
    for (const name of [
      "Glicine",
      "Sabbia",
      "Azzurro",
      "Rosa",
      "Ardesia",
      "Cannella",
    ]) {
      await expect(radio(page, name)).toBeEnabled();
    }
    await expect(
      visibleText(
        page,
        "Marco ha scelto per te il glicine: puoi tenerlo o cambiarlo.",
      ),
    ).toBeVisible();
    await expect(
      visibleText(page, "I colori spenti sono già di qualcun altro."),
    ).toBeVisible();
    await expect(continueButton(page)).toBeVisible();
    await expect(backControl(page)).toHaveCount(1);
  });

  test("CA-15: su desktop un solo h1, «Continua», «Indietro» e passo, niente «Pediatra»", async ({
    page,
    baseURL,
  }) => {
    needsUsers("C");
    onlyDesktop();
    await colorAsC(page, baseURL);
    await expect(h1(page)).toHaveCount(1);
    await expect(h1(page)).toHaveText("Scegli il tuo colore");
    await expect(continueButton(page)).toBeVisible();
    await expect(
      page.getByRole("progressbar", { name: "Passo 1 di 2" }),
    ).toBeVisible();
    await expect(backControl(page)).toHaveCount(1);
    await expect(backControl(page)).toHaveAttribute(
      "href",
      "/invito?da=colore",
    );
    // #555 CA-37: the scene names whoever invites and the Nest only.
    await expect(page.locator(".accesso-cornice__frase")).toHaveText(
      "Marco ti aspetta in Casa D'Angelo.",
      { useInnerText: true },
    );
    const text = await page.locator("main").innerText();
    expect(text).not.toContain("Pediatra");
    expect(await rawHtml(page, "/invito/colore")).not.toContain("Pediatra");
  });

  test("CA-16: scegliere un colore cambia l'anteprima e non scrive niente", async ({
    page,
    baseURL,
  }) => {
    needsUsers("C");
    const laura = await colorAsC(page, baseURL);
    const requests: string[] = [];
    page.on("request", (request) => requests.push(request.url()));

    await radio(page, "Rosa").click();
    await expect(radio(page, "Rosa")).toHaveAttribute("aria-checked", "true");
    await expect(page.locator(".invito-colore__avatar")).toHaveClass(
      /membro-peonia/,
    );
    expect(requests, "richieste dopo il clic").toEqual([]);

    const { data } = await adminClient()
      .from("household_members")
      .select("color, user_id")
      .eq("id", laura.member_id)
      .single();
    expect(data?.color).toBe("glicine");
    expect(data?.user_id).toBeNull();
  });

  test("CA-17: le frecce seguono l'ordine mostrato e saltano i colori disabilitati", async ({
    page,
    baseURL,
  }) => {
    needsUsers("C");
    await colorAsC(page, baseURL);
    await radio(page, "Glicine").focus();
    // Right: free colours in the order shown, then back to the first one.
    const walk = [
      "Rosa",
      "Azzurro",
      "Sabbia",
      "Ardesia",
      "Cannella",
      "Glicine",
      "Rosa",
    ];
    for (const name of walk) {
      await page.keyboard.press("ArrowRight");
      await expect(radio(page, name)).toBeFocused();
      await expect(radio(page, name)).toHaveAttribute("aria-checked", "true");
    }
    // Never on a colour of someone else.
    for (const name of [
      "Corallo (già di Marco)",
      "Menta (già di Sofia)",
      "Blu (già di Tommaso)",
      "Ambra (già di Biscotto)",
    ]) {
      await expect(radio(page, name)).not.toBeFocused();
    }
    // Left goes back the same way.
    await page.keyboard.press("ArrowLeft");
    await expect(radio(page, "Glicine")).toBeFocused();
  });

  test("#555 CA-24, CA-39: i colori sono in righe da 4 nell'ordine fisso", async ({
    page,
    baseURL,
  }) => {
    needsUsers("C");
    await colorAsC(page, baseURL);
    expect(await colorNames(page)).toEqual(LAURA_ORDER);

    const boxes = await colorGroup(page)
      .getByRole("radio")
      .evaluateAll((nodes) =>
        nodes.map((node) => Math.round(node.getBoundingClientRect().top)),
      );
    const rows = [boxes.slice(0, 4), boxes.slice(4, 8), boxes.slice(8)];
    for (const row of rows) expect(new Set(row).size, "una riga").toBe(1);
    expect(rows[1]![0]!).toBeGreaterThan(rows[0]![0]!);
    expect(rows[2]![0]!).toBeGreaterThan(rows[1]![0]!);

    // One tab stop for the whole group: Tab leaves it for the next control
    // (on desktop «Indietro» comes first, then «Continua»).
    await radio(page, "Glicine").focus();
    await page.keyboard.press("Tab");
    if (!isMobileProject()) {
      await expect(backControl(page)).toBeFocused();
      await page.keyboard.press("Tab");
    }
    await expect(continueButton(page)).toBeFocused();
  });

  test("Extra: l'ordine dei colori non cambia quando se ne sceglie un altro", async ({
    page,
    baseURL,
  }) => {
    needsThrowaway();
    await withNestAndVisitor(async (nest, visitor) => {
      await visitor.signInContext(page.context(), baseURL as string);
      await page.goto(linkOf(originOf(baseURL), nest.invite.token));
      await expect(page).toHaveURL(/\/invito\/colore$/);
      await colorPageReady(page);
      const expected = [
        "Corallo (già di Ilaria)",
        "Glicine",
        "Menta (già di Pietro)",
        "Blu",
        "Rosa",
        "Azzurro",
        "Sabbia",
        "Ardesia",
        "Ambra",
        "Cannella",
      ];
      expect(await colorNames(page)).toEqual(expected);
      await radio(page, "Rosa").click();
      await expect(radio(page, "Rosa")).toHaveAttribute("aria-checked", "true");
      expect(await colorNames(page)).toEqual(expected);
      await expect(
        visibleText(
          page,
          "Ilaria ha scelto per te il blu: puoi tenerlo o cambiarlo.",
        ),
      ).toBeVisible();
    });
  });

  test("CA-18: V sceglie Rosa e «Continua»: entra nel Nest di Davide", async ({
    page,
    baseURL,
  }) => {
    needsThrowaway();
    await withNestAndVisitor(async (nest, visitor) => {
      await visitor.signInContext(page.context(), baseURL as string);
      await page.goto(linkOf(originOf(baseURL), nest.invite.token));
      await expect(page).toHaveURL(/\/invito\/colore$/);
      await colorPageReady(page);
      await radio(page, "Rosa").click();
      await expect(radio(page, "Rosa")).toHaveAttribute("aria-checked", "true");
      await continueButton(page).click();
      await expect(page).toHaveURL(/\/onboarding\/calendario$/);
      expect(await inviteCookie(page)).toBeUndefined();

      const davide = await nest.member(nest.davideId);
      expect(davide.user_id).toBe(visitor.id);
      expect(davide.joined_at).not.toBeNull();
      expect(davide.is_admin).toBe(false);
      expect(davide.color).toBe("peonia");
      const invitation = await nest.invitation(nest.invite.id);
      expect(invitation.status).toBe("accepted");
      expect(
        Math.abs(Date.now() - new Date(invitation.accepted_at!).getTime()),
      ).toBeLessThan(2 * 60_000);
      expect(await nest.memberCount()).toBe(3);
    });
  });

  test("CA-19: «Continua» senza cambiare colore tiene il colore dato da chi invita", async ({
    page,
    baseURL,
  }) => {
    needsThrowaway();
    await withNestAndVisitor(async (nest, visitor) => {
      await visitor.signInContext(page.context(), baseURL as string);
      await page.goto(linkOf(originOf(baseURL), nest.invite.token));
      await expect(page).toHaveURL(/\/invito\/colore$/);
      await colorPageReady(page);
      await continueButton(page).click();
      await expect(page).toHaveURL(/\/onboarding\/calendario$/);
      expect((await nest.member(nest.davideId)).color).toBe("cobalto");
      expect((await nest.member(nest.davideId)).user_id).toBe(visitor.id);
    });
  });

  // #1213: once the invitation is accepted the server must not send the colour
  // page somewhere else on its own. Clearing the device takes its time here,
  // so anything that moves the page before the client does wins the race.
  test("#1213: con la pulizia del dispositivo lenta, «Continua» porta al calendario", async ({
    page,
    baseURL,
  }) => {
    needsThrowaway();
    await page.addInitScript(() => {
      const original = IDBFactory.prototype.deleteDatabase;
      IDBFactory.prototype.deleteDatabase = function (name: string) {
        original.call(this, name);
        const slow = {} as IDBOpenDBRequest;
        window.setTimeout(() => {
          slow.onsuccess?.call(slow, new Event("success"));
        }, 3_000);
        return slow;
      };
    });
    await withNestAndVisitor(async (nest, visitor) => {
      await visitor.signInContext(page.context(), baseURL as string);
      await page.goto(linkOf(originOf(baseURL), nest.invite.token));
      await expect(page).toHaveURL(/\/invito\/colore$/);
      await colorPageReady(page);
      // Every address the page goes through after «Continua».
      const visited: string[] = [];
      page.on("framenavigated", (frame) => {
        if (frame === page.mainFrame()) {
          visited.push(new URL(frame.url()).pathname);
        }
      });
      await continueButton(page).click();
      await expect(page).toHaveURL(/\/onboarding\/calendario$/, {
        timeout: 15_000,
      });
      expect(visited).not.toContain("/oggi");
      expect(await inviteCookie(page)).toBeUndefined();
    });
  });

  // #1213: the colour page is replaced by the calendar step, so no entry of the
  // accepted invitation is left in the history.
  test("#1213: «Indietro» del browser dopo il calendario non torna all'invito accettato, e il link usato porta a Oggi", async ({
    page,
    baseURL,
  }) => {
    needsThrowaway();
    await withNestAndVisitor(async (nest, visitor) => {
      const origin = originOf(baseURL);
      await visitor.signInContext(page.context(), baseURL as string);
      // The page one was on before opening the link.
      await page.goto("/privacy");
      const link = linkOf(origin, nest.invite.token);
      await page.goto(link);
      await expect(page).toHaveURL(`${origin}/invito/colore`);
      await colorPageReady(page);
      await continueButton(page).click();
      await expect(page).toHaveURL(`${origin}/onboarding/calendario`);

      // From the calendar step: straight to the page before the invitation.
      await page.goBack();
      await expect(page).toHaveURL(`${origin}/privacy`);
      await page.goForward();
      await expect(page).toHaveURL(`${origin}/onboarding/calendario`);

      // And from Oggi, one step at a time, never an invitation page.
      await page
        .getByRole("button", { name: "Continua senza calendario" })
        .filter({ visible: true })
        .click();
      await expect(page).toHaveURL(`${origin}/oggi`);
      await page.goBack();
      await expect(page).not.toHaveURL(/\/invito(\/|\?|$)/);
      await expect(h1(page).filter({ visible: true })).not.toHaveText(
        "Scegli il tuo colore",
      );

      // The used link, opened again by who accepted it.
      await page.goto(link);
      await expect(page).toHaveURL(`${origin}/oggi`);
      await expect.poll(() => inviteCookie(page)).toBeUndefined();
    });
  });

  test("CA-20: colore preso nel frattempo: avviso, colore spento, poi un altro colore", async ({
    page,
    baseURL,
  }) => {
    needsThrowaway();
    await withNestAndVisitor(async (nest, visitor) => {
      await visitor.signInContext(page.context(), baseURL as string);
      await page.goto(linkOf(originOf(baseURL), nest.invite.token));
      await expect(page).toHaveURL(/\/invito\/colore$/);
      await colorPageReady(page);

      // Someone takes the colour after the page was drawn.
      const taken = await nest.owner.admin
        .from("household_members")
        .update({ color: "peonia" })
        .eq("id", nest.pietroId);
      expect(taken.error).toBeNull();

      await radio(page, "Rosa").click();
      await expect(radio(page, "Rosa")).toHaveAttribute("aria-checked", "true");
      await continueButton(page).click();
      await expect(
        alertWith(
          page,
          "Pietro ha appena preso il rosa. Scegli un altro colore.",
        ),
      ).toBeVisible();
      await expect(page).toHaveURL(/\/invito\/colore$/);
      await expect(radio(page, "Rosa (già di Pietro)")).toBeDisabled();
      // The colour of the invitation is free: it is chosen again (#555).
      await expect(radio(page, "Blu")).toHaveAttribute("aria-checked", "true");
      expect((await nest.member(nest.davideId)).user_id).toBeNull();

      await radio(page, "Ardesia").click();
      await expect(radio(page, "Ardesia")).toHaveAttribute(
        "aria-checked",
        "true",
      );
      await continueButton(page).click();
      await expect(page).toHaveURL(/\/onboarding\/calendario$/);
      const davide = await nest.member(nest.davideId);
      expect(davide.user_id).toBe(visitor.id);
      expect(davide.color).toBe("basilico");
    });
  });

  test("CA-21: invito revocato dopo il caricamento: «Continua» porta allo stato errore", async ({
    page,
    baseURL,
  }) => {
    needsThrowaway();
    await withNestAndVisitor(async (nest, visitor) => {
      const origin = originOf(baseURL);
      await visitor.signInContext(page.context(), baseURL as string);
      await page.goto(linkOf(origin, nest.invite.token));
      await expect(page).toHaveURL(/\/invito\/colore$/);
      await colorPageReady(page);

      const revoked = await nest.owner.admin
        .from("invitations")
        .update({ status: "revoked" })
        .eq("id", nest.invite.id);
      expect(revoked.error).toBeNull();

      await continueButton(page).click();
      await expectExpired(page, { signedIn: true });
      expect(await inviteCookie(page)).toBeUndefined();
      expect((await nest.member(nest.davideId)).user_id).toBeNull();
    });
  });

  test("CA-22: errore di rete su «Continua»: avviso, scelta invariata, si resta sulla 08", async ({
    page,
    baseURL,
  }) => {
    needsThrowaway();
    await withNestAndVisitor(async (nest, visitor) => {
      const origin = originOf(baseURL);
      await visitor.signInContext(page.context(), baseURL as string);
      await page.goto(linkOf(origin, nest.invite.token));
      await expect(page).toHaveURL(/\/invito\/colore$/);
      await colorPageReady(page);
      await radio(page, "Rosa").click();
      await expect(radio(page, "Rosa")).toHaveAttribute("aria-checked", "true");

      // The server action is a POST to the page itself.
      await page.route(
        (url) => url.pathname === "/invito/colore",
        (route) =>
          route.request().method() === "POST"
            ? route.abort()
            : route.continue(),
      );
      await continueButton(page).click();
      const notice = alertWith(
        page,
        "Non siamo riusciti ad andare avanti. Controlla la connessione e riprova.",
      );
      await expect(notice).toBeVisible();
      await expect(
        notice.getByRole("button", { name: "Riprova" }),
      ).toBeVisible();
      await expect(page).toHaveURL(`${origin}/invito/colore`);
      await expect(radio(page, "Rosa")).toHaveAttribute("aria-checked", "true");
      expect((await nest.member(nest.davideId)).user_id).toBeNull();
    });
  });

  test("CA-23: due clic su «Continua» fanno partire una sola richiesta", async ({
    page,
    baseURL,
  }) => {
    needsThrowaway();
    await withNestAndVisitor(async (nest, visitor) => {
      await visitor.signInContext(page.context(), baseURL as string);
      await page.goto(linkOf(originOf(baseURL), nest.invite.token));
      await expect(page).toHaveURL(/\/invito\/colore$/);
      await colorPageReady(page);

      let calls = 0;
      let release!: () => void;
      const gate = new Promise<void>((resolve) => {
        release = resolve;
      });
      await page.route(
        (url) => url.pathname === "/invito/colore",
        async (route) => {
          if (route.request().method() !== "POST") return route.continue();
          calls += 1;
          await gate;
          return route.continue();
        },
      );

      const button = continueButton(page);
      await button.click();
      await expect(button).toHaveAttribute("aria-busy", "true");
      // The second tap lands while the first request is still waiting.
      await button.dispatchEvent("click");
      await expect.poll(() => calls).toBe(1);
      release();
      await expect(page).toHaveURL(/\/onboarding\/calendario$/);
      expect(calls, "richieste della server action").toBe(1);
      expect((await nest.member(nest.davideId)).user_id).toBe(visitor.id);
    });
  });

  test("#555 CA-33: con «Continua» in corso, il clic su «Indietro» non cambia pagina", async ({
    page,
    baseURL,
  }) => {
    needsThrowaway();
    await withNestAndVisitor(async (nest, visitor) => {
      await visitor.signInContext(page.context(), baseURL as string);
      await page.goto(linkOf(originOf(baseURL), nest.invite.token));
      await expect(page).toHaveURL(/\/invito\/colore$/);
      await colorPageReady(page);

      await page.route(
        (url) => url.pathname === "/invito/colore",
        async (route) => {
          if (route.request().method() !== "POST") return route.continue();
          // The request never ends: «Continua» stays in progress.
          return new Promise<void>(() => undefined);
        },
      );
      const button = continueButton(page);
      await button.click();
      await expect(button).toHaveAttribute("aria-busy", "true");
      const back = backControl(page);
      await expect(back).toHaveAttribute("aria-disabled", "true");
      await expect(back).toHaveCSS("cursor", "not-allowed");
      // Explicit wait: a navigation to /invito must NOT happen after the click.
      const navigation = page.waitForURL(/\/invito\?da=colore$/, {
        timeout: 1000,
      });
      await back.dispatchEvent("click");
      await expect(navigation).rejects.toThrow(/Timeout/);
      await expect(page).toHaveURL(`${originOf(baseURL)}/invito/colore`);
      await expect(h1(page)).toHaveText("Scegli il tuo colore");
    });
  });

  test("CA-24, #555 CA-33: «Indietro» riporta alla 07 senza rimandare al colore (anche su desktop)", async ({
    page,
    baseURL,
  }) => {
    needsUsers("C");
    const laura = await colorAsC(page, baseURL);
    await backControl(page).click();
    await expect(page).toHaveURL(`${originOf(baseURL)}/invito?da=colore`);
    await expectLauraWelcome(page, laura.expires_at);
  });

  test("#555 CA-35: con l'accesso fatto e senza Nest /invito va al colore", async ({
    page,
    baseURL,
  }) => {
    needsUsers("C");
    await colorAsC(page, baseURL);
    await page.goto("/invito");
    await expect(page).toHaveURL(`${originOf(baseURL)}/invito/colore`);
  });
});

// ===================================================== isolamento e database

test.describe("isolamento", () => {
  test("CA-29: C vede solo il Nest dell'invito", async ({ page, baseURL }) => {
    needsUsers("C");
    const origin = originOf(baseURL);
    const laura = await lauraInvite();
    const foreign = ["Giulia", "Paolo", "Leo", "Anna"];

    await signInAs(page.context(), baseURL as string, "C");
    await page.goto(linkOf(origin, laura.token));
    await expect(page).toHaveURL(`${origin}/invito/colore`);
    const welcome = await rawHtml(page, "/invito?da=colore");
    expect(welcome).toContain("ti aspetta");
    await page.goto("/invito/colore");
    await colorPageReady(page);
    const colorHtml = await rawHtml(page, "/invito/colore");
    for (const html of [welcome, colorHtml]) {
      expect(html).not.toContain("Casa Bianchi");
      for (const word of foreign)
        expect(mentions(html, word), word).toBe(false);
    }
    // Only the four colours of Casa D'Angelo are switched off.
    const names = await colorNames(page);
    expect(names.filter((name) => name.includes("(già di"))).toEqual([
      "Corallo (già di Marco)",
      "Menta (già di Sofia)",
      "Blu (già di Tommaso)",
      "Ambra (già di Biscotto)",
    ]);
  });

  test("CA-29: V sulla 08 di Davide non vede il Nest di Laura", async ({
    page,
    baseURL,
  }) => {
    needsThrowaway();
    await withNestAndVisitor(async (nest, visitor) => {
      await visitor.signInContext(page.context(), baseURL as string);
      await page.goto(linkOf(originOf(baseURL), nest.invite.token));
      await expect(page).toHaveURL(/\/invito\/colore$/);
      await colorPageReady(page);
      const html = await rawHtml(page, "/invito/colore");
      // The page is the one of his own invitation.
      expect(html).toContain("De Santis");
      expect(html).not.toMatch(/D(&#x27;|&#39;|')Angelo/);
      for (const word of ["Marco", "Sofia", "Laura"]) {
        expect(mentions(html, word), word).toBe(false);
      }
    });
  });

  test("CA-30: l'anteprima non dà dati a chi non deve vederli e il Nest resta chiuso a C", async () => {
    // Anonymous: members 0 (after R3 of A22 #555, #889) or 4 (today) and no
    // name. Signed in without a Nest (C): members stay, as the colour page needs.
    needsUsers("A", "C");
    const laura = await lauraInvite();
    const anon = anonClient();

    // Unknown token: only «invalid», everything else empty.
    const unknown = await anon.rpc("invitation_preview", {
      p_token: randomBytes(32).toString("hex"),
    });
    expect(unknown.error).toBeNull();
    expect(unknown.data).toHaveLength(1);
    const miss = unknown.data[0] as Record<string, unknown>;
    expect(miss["status"]).toBe("invalid");
    for (const key of [
      "household_name",
      "inviter_name",
      "message",
      "invitee_name",
      "invitee_color",
      "expires_at",
      "members",
    ]) {
      expect(miss[key], key).toBeNull();
    }

    // Laura's token, no session: names of Marco and Laura only.
    const known = await anon.rpc("invitation_preview", {
      p_token: laura.token,
    });
    expect(known.error).toBeNull();
    expect(known.data).toHaveLength(1);
    const row = known.data[0] as Record<string, unknown>;
    expect(row["status"]).toBe("valid");
    expect(row["inviter_name"]).toBe("Marco");
    expect(row["invitee_name"]).toBe("Laura");
    // R3 of A22 #555 (#889): without a session `members` is empty after the
    // migration, today it has the four circles. Either way no name.
    const members = row["members"] as Array<Record<string, unknown>>;
    expect(members).toHaveLength(0);
    for (const member of members) {
      expect(member["name"], "nome di un membro").toBeNull();
      expect(Object.keys(member).sort()).toEqual(["color", "initial", "name"]);
    }
    const serialized = JSON.stringify(row);
    for (const value of [laura.token, "2016-12-14", "2020-04-02", laura.id]) {
      expect(serialized).not.toContain(value);
    }
    for (const word of ["Sofia", "Tommaso", "Biscotto"]) {
      expect(serialized).not.toContain(word);
    }
    expect(serialized).not.toMatch(
      /[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}/,
    );

    // A, who is in the Nest, does not get the names either.
    const member = await (
      await seedClient("A")
    ).rpc("invitation_preview", {
      p_token: laura.token,
    });
    const asMember = (member.data[0] as { members: Array<{ name: unknown }> })
      .members;
    expect(asMember.every((m) => m.name === null)).toBe(true);

    // C, signed in without a Nest, sees the Nest of the invitation only through
    // the function: the tables stay closed.
    const c = await seedClient("C");
    // C has signed in and has no Nest: `members` stays full (the colour page
    // uses it, with the names). This does not change with R3 (#889).
    const asC = await c.rpc("invitation_preview", { p_token: laura.token });
    expect(asC.error).toBeNull();
    expect(
      (asC.data[0] as { members: unknown[] }).members,
      "C ha l'accesso fatto: i membri restano",
    ).toHaveLength(4);
    const people = await c.from("household_members").select("id");
    expect(people.error).toBeNull();
    expect(people.data).toEqual([]);
    const homes = await c.from("households").select("id");
    expect(homes.error).toBeNull();
    expect(homes.data).toEqual([]);
  });

  test("CA-31: senza sessione «entra con invito e colore» è rifiutata", async () => {
    needsUsers("A");
    const laura = await lauraInvite();
    const { error } = await anonClient().rpc("accept_invitation_with_color", {
      p_token: laura.token,
      p_color: "lampone",
    });
    expect(error).not.toBeNull();
    expect(error?.code).toBe("42501");
    const { data } = await adminClient()
      .from("household_members")
      .select("user_id, color")
      .eq("id", laura.member_id)
      .single();
    expect(data?.user_id).toBeNull();
    expect(data?.color).toBe("glicine");
  });

  test("CA-32: cache privata, nessun referrer, il token non gira e nessun dominio estraneo", async ({
    page,
    baseURL,
  }) => {
    needsUsers("C");
    const origin = originOf(baseURL);
    const supabaseOrigin = new URL(
      process.env.NEXT_PUBLIC_SUPABASE_URL as string,
    ).origin;
    const laura = await lauraInvite();

    const requests: string[] = [];
    const documents = new Map<string, string | undefined>();
    page.on("request", (request) => requests.push(request.url()));
    page.on("response", (response) => {
      const url = new URL(response.url());
      if (
        response.request().resourceType() === "document" &&
        response.status() === 200 &&
        url.origin === origin &&
        (url.pathname === "/invito" || url.pathname === "/invito/colore")
      ) {
        documents.set(url.pathname, response.headers()["cache-control"]);
      }
    });

    await signInAs(page.context(), baseURL as string, "C");
    await page.goto(linkOf(origin, laura.token));
    await expect(page).toHaveURL(`${origin}/invito/colore`);
    await expect(h1(page)).toBeVisible();
    await page.goto("/invito/colore");
    await colorPageReady(page);
    await page.goto("/invito?da=colore");
    await expect(h1(page)).toBeVisible();

    // Cache-Control of the pages.
    for (const path of ["/invito", "/invito/colore"]) {
      expect(documents.has(path), `risposta di ${path}`).toBe(true);
      expect(documents.get(path), `Cache-Control di ${path}`).toMatch(
        /private|no-store/,
      );
    }

    // The link route and the cleaning route: no store, no referrer.
    for (const path of [
      `/invito/${laura.token}`,
      "/invito/chiudi?vai=errore",
    ]) {
      const response = await page.request.get(path, { maxRedirects: 0 });
      expect(response.status(), path).toBe(303);
      expect(response.headers()["cache-control"], path).toContain("no-store");
      expect(response.headers()["referrer-policy"], path).toBe("no-referrer");
    }

    // After the first address the token is in no address.
    const [first, ...rest] = requests;
    expect(first).toContain(laura.token);
    for (const url of rest) expect(url, url).not.toContain(laura.token);

    // Only the app and Supabase.
    const foreign = requests
      .filter((url) => /^https?:/.test(url))
      .map((url) => new URL(url).origin)
      .filter((o) => o !== origin && o !== supabaseOrigin);
    expect(foreign).toEqual([]);
  });

  test("CA-33: un errore tecnico mostra «Questa pagina non si è caricata» e mai «scaduto»", async () => {
    // The browser cannot stop the database the server talks to, so this is the
    // second way the criterion allows: the error branch of both pages renders
    // OnboardingError before anything else, and OnboardingError has the texts.
    const read = (path: string) =>
      readFileSync(join(process.cwd(), path), "utf8");
    const welcome = read("src/app/(pubblico)/invito/page.tsx");
    const colour = read("src/app/(pubblico)/invito/colore/page.tsx");
    const error = read("src/components/onboarding/OnboardingError.tsx");
    const pageError = read("src/components/ui/PageError/PageError.tsx");

    for (const source of [welcome, colour]) {
      expect(source).toMatch(
        /session\.kind === "error"\)\s*return <OnboardingError \/>/,
      );
      expect(source).toMatch(
        /preview\.status === "error"\)\s*return <OnboardingError \/>/,
      );
    }
    // The session is read before the preview and before any decision.
    expect(welcome.indexOf('session.kind === "error"')).toBeLessThan(
      welcome.indexOf("<InviteOtherNest"),
    );
    expect(welcome.indexOf('preview.status === "error"')).toBeLessThan(
      welcome.indexOf('preview.status === "invalid"'),
    );
    expect(colour.indexOf('preview.status === "error"')).toBeLessThan(
      colour.indexOf('preview.status === "invalid"'),
    );

    expect(error).toContain("headingLevel={1}");
    expect(error).toContain("text={it.onboarding.loadError}");
    expect(read("src/lib/i18n/messages/it.ts")).toContain(
      'loadError: "Controlla la connessione e riprova."',
    );
    expect(error).toContain("onRetry={retry}");
    expect(error).not.toContain("exit=");
    expect(pageError).toContain("Questa pagina non si è caricata");
    expect(pageError).toContain("Riprova");
  });
});

// ============================================ solo chi invita (#555 §5)

test.describe("solo chi invita", () => {
  test("Extra: con il Nest al completo la pagina pubblica mostra solo chi invita", async ({
    page,
    baseURL,
  }) => {
    needsThrowaway();
    await withDeSantisNest(async (nest) => {
      const more: Array<[string, Color]> = [
        ["Sara", "glicine"],
        ["Tina", "zafferano"],
        ["Ugo", "lampone"],
        ["Vera", "ceruleo"],
        ["Zoe", "peonia"],
        ["Anita", "basilico"],
        ["Bruno", "cannella"],
      ];
      for (const member of more) await nest.addMember(...member);
      expect(await nest.memberCount()).toBe(10);
      await page.goto(linkOf(originOf(baseURL), nest.invite.token));
      await expect(h1(page)).toBeVisible();
      await expect(shownAvatars(page)).toHaveCount(isMobileProject() ? 1 : 0);

      // The page sent to the browser has no name of the others.
      const html = await rawHtml(page, "/invito");
      for (const word of [
        "Pietro",
        "Sara",
        "Tina",
        "Ugo",
        "Vera",
        "Zoe",
        "Anita",
      ]) {
        expect(mentions(html, word), word).toBe(false);
      }
    });
  });

  test("#555 CA-8: se chi invita non c'è più, «Ti aspettano», nessun fumetto e solo il posto vuoto", async ({
    page,
    baseURL,
  }) => {
    needsThrowaway();
    await withDeSantisNest(async (nest) => {
      const update = await nest.owner.admin
        .from("invitations")
        .update({ invited_by_member_id: null, message: "Ciao!" })
        .eq("id", nest.invite.id);
      expect(update.error).toBeNull();
      await nest.addMember("Sara", "glicine");
      await page.goto(linkOf(originOf(baseURL), nest.invite.token));
      if (isMobileProject()) {
        await expect(h1(page)).toHaveText("Ti aspettano in Casa De Santis", {
          useInnerText: true,
        });
      } else {
        await expect(h1(page)).toHaveText("Entra in Casa De Santis", {
          useInnerText: true,
        });
      }
      // No inviter: no bubble, only the empty place, still.
      await expect(page.locator(".messaggio-invito")).toHaveCount(0);
      await expect(shownAvatars(page)).toHaveCount(0);
      await expect(page.locator(".tetto-casa__vuoto")).toHaveCount(1);
      await expect(page.locator(".tetto-casa__vuoto--respira")).toHaveCount(0);
    });
  });
});

// ================================= criteri di #555 non provati dai test sopra

test.describe("#555: criteri di «Invito ricevuto»", () => {
  const LEGAL =
    "Le regole del servizio sono nei Termini d'uso. Come trattiamo i tuoi dati è scritto nell'Informativa sulla privacy.";

  test("#555 CA-1, CA-2, CA-40: titolo, fumetto, validità, ordine delle azioni e riga legale dopo Google", async ({
    page,
    baseURL,
  }) => {
    needsThrowaway();
    await withDeSantisNest(async (nest) => {
      const message =
        "Ho messo tutto qui: calendario, spesa, le cose dei bimbi. Entra anche tu!";
      // Six calendar days ahead in Rome, whatever the time of the run.
      const update = await nest.owner.admin
        .from("invitations")
        .update({
          message,
          expires_at: romeInstant(6, 12, 0).toISOString(),
        })
        .eq("id", nest.invite.id);
      expect(update.error).toBeNull();

      await page.goto(linkOf(originOf(baseURL), nest.invite.token));
      await expect(page).toHaveURL(`${originOf(baseURL)}/invito`);
      await expect(h1(page)).toHaveCount(1);
      await expect(h1(page)).toHaveText(
        isMobileProject()
          ? "Ilaria ti aspetta in Casa De Santis"
          : "Entra in Casa De Santis",
        { useInnerText: true },
      );
      const bubble = page.locator(".messaggio-invito");
      await expect(bubble.locator("figcaption")).toHaveText("Ilaria");
      await expect(bubble.locator("blockquote")).toContainText(message);
      await expect(validity(page)).toHaveText(
        isMobileProject()
          ? "Invito valido ancora 6 giorni. Non serve scaricare niente: puoi restare nel browser."
          : "Invito valido ancora 6 giorni. Preferisci il telefono? Apri lo stesso link da lì.",
        { useInnerText: true },
      );

      // DOM order of the actions, the separator and the legal line.
      const order = await page
        .locator("main")
        .locator("a, button, .oppure, .riga-legale")
        .evaluateAll((nodes) =>
          nodes
            // The two links inside the legal line are part of its text.
            .filter((node) => !node.parentElement?.closest(".riga-legale"))
            .map((node) =>
              (node.textContent ?? "").replace(/\s+/g, " ").trim(),
            ),
        );
      expect(order).toEqual([
        "Entra con la mail",
        "oppure",
        "Entra con Apple",
        "Entra con Google",
        LEGAL,
      ]);
      const legal = page.locator(".riga-legale");
      await expect(
        legal.getByRole("link", { name: "Termini d'uso" }),
      ).toHaveAttribute("href", "/termini");
      await expect(
        legal.getByRole("link", { name: "Informativa sulla privacy" }),
      ).toHaveAttribute("href", "/privacy");
      await expect(page.getByText("Continuando accetti")).toHaveCount(0);
    });
  });

  test("#1159: la riga legale sta 8 px sotto la nota", async ({
    page,
    baseURL,
  }) => {
    needsThrowaway();
    await withDeSantisNest(async (nest) => {
      await setInviteCookie(page, baseURL as string, nest.invite.token);
      await page.goto("/invito");
      const note = page.locator(".invito-ricevuto__nota");
      const legal = page.locator(".riga-legale");
      await expect(note).toBeVisible();
      await expect(legal).toBeVisible();
      await expect
        .poll(async () => {
          const above = (await note.boundingBox())!;
          const below = (await legal.boundingBox())!;
          return below.y - (above.y + above.height);
        })
        .toBeCloseTo(8, 0);
    });
  });

  test("#555 CA-6: l'avviso d'errore di Google sta sopra i pulsanti, con «Riprova»", async ({
    page,
    baseURL,
  }) => {
    needsThrowaway();
    await withDeSantisNest(async (nest) => {
      await setInviteCookie(page, baseURL as string, nest.invite.token);
      await page.goto("/invito?errore=google");
      const notice = alertWith(page, "Accesso con Google non riuscito.");
      await expect(notice).toBeVisible();
      await expect(
        notice.getByRole("button", { name: "Riprova" }),
      ).toBeVisible();
      const noticeBox = (await notice.boundingBox())!;
      const mail = page.getByRole("link", { name: "Entra con la mail" });
      expect(noticeBox.y + noticeBox.height).toBeLessThanOrEqual(
        (await mail.boundingBox())!.y,
      );
    });
  });

  test("#555 CA-10: con un Nest di 60 caratteri e un nome di 40 il titolo è intero, senza scorrimento orizzontale", async ({
    page,
    baseURL,
  }) => {
    needsThrowaway();
    onlyMobile();
    await withDeSantisNest(async (nest) => {
      // One long word each: the hardest case for wrapping.
      const house = "Casa".padEnd(60, "o");
      const inviter = "Ila".padEnd(40, "a");
      const renamedHouse = await nest.owner.admin
        .from("households")
        .update({ name: house })
        .eq("id", nest.householdId);
      expect(renamedHouse.error).toBeNull();
      const renamed = await nest.owner.admin
        .from("household_members")
        .update({ name: inviter })
        .eq("id", nest.ilariaId);
      expect(renamed.error).toBeNull();

      await page.goto(linkOf(originOf(baseURL), nest.invite.token));
      await expect(h1(page)).toContainText(inviter);
      await expect(h1(page)).toContainText(house);
      // Nothing is cut and nothing sticks out of the screen.
      const sizes = await h1(page).evaluate((node) => ({
        inner: node.scrollWidth - node.clientWidth,
        right: node.getBoundingClientRect().right,
        page:
          document.documentElement.scrollWidth -
          document.documentElement.clientWidth,
        viewport: window.innerWidth,
      }));
      expect(sizes.inner, "testo più largo del titolo").toBeLessThanOrEqual(0);
      expect(sizes.right).toBeLessThanOrEqual(sizes.viewport);
      expect(sizes.page, "scorrimento orizzontale").toBeLessThanOrEqual(0);
    });
  });

  test("#555 CA-11: il posto vuoto respira, e sta fermo con il movimento ridotto", async ({
    page,
    baseURL,
  }) => {
    needsThrowaway();
    onlyMobile();
    await withDeSantisNest(async (nest) => {
      await page.emulateMedia({ reducedMotion: "no-preference" });
      await page.goto(linkOf(originOf(baseURL), nest.invite.token));
      const seat = page.locator(".tetto-casa__vuoto").filter({ visible: true });
      await expect(seat).toHaveCount(1);
      const running = () =>
        seat.evaluate((node) => node.getAnimations().length);
      await expect.poll(running).toBe(1);
      await page.emulateMedia({ reducedMotion: "reduce" });
      await page.reload();
      await expect(seat).toHaveCount(1);
      expect(await running()).toBe(0);
    });
  });

  test("#555 CA-12, CA-14: pagina pubblica non indicizzata e non memorizzata, nessun altro nome o colore nelle risposte", async ({
    page,
    baseURL,
  }) => {
    needsThrowaway();
    await withDeSantisNest(async (nest) => {
      await nest.addMember("Biscotto", "zafferano", "pet");
      const origin = originOf(baseURL);
      const bodies: Array<Promise<{ url: string; body: string }>> = [];
      const addresses: string[] = [];
      page.on("request", (request) => addresses.push(request.url()));
      page.on("response", (response) => {
        const type = response.request().resourceType();
        if (type !== "document" && type !== "fetch" && type !== "xhr") return;
        bodies.push(
          response
            .text()
            // A redirect has no body to read.
            .catch(() => "")
            .then((body) => ({ url: response.url(), body })),
        );
      });

      await page.goto(linkOf(origin, nest.invite.token));
      await expect(h1(page)).toBeVisible();
      await page.waitForLoadState("networkidle");

      const received = await Promise.all(bodies);
      expect(received.map((r) => r.body).join("\n")).toContain("De Santis");
      for (const { url, body } of received) {
        // Pietro (salvia) and Biscotto (zafferano) are other members, Davide
        // is the invited person.
        for (const word of [
          "Pietro",
          "Biscotto",
          "Davide",
          "salvia",
          "zafferano",
        ]) {
          expect(mentions(body, word), `${word} in ${url}`).toBe(false);
        }
        expect(body, url).not.toContain(nest.invite.token);
      }
      const [first, ...rest] = addresses;
      expect(first).toContain(nest.invite.token);
      for (const url of rest) expect(url).not.toContain(nest.invite.token);

      await expect(page.locator('meta[name="robots"]')).toHaveAttribute(
        "content",
        /noindex/,
      );
      const response = await page.request.get("/invito");
      expect(response.status()).toBe(200);
      expect(response.headers()["cache-control"]).toContain("no-store");
      const title = await page.title();
      expect(title).toContain("Invito");
      for (const word of ["Ilaria", "Davide", "Santis"]) {
        expect(title).not.toContain(word);
      }
    });
  });

  test("#555 CA-26: con il colore dell'invito femminile la frase dice «la menta: puoi tenerla o cambiarla»", async ({
    page,
    baseURL,
  }) => {
    needsThrowaway();
    await withNestAndVisitor(async (nest, visitor) => {
      // Salvia goes from the child to the invited person.
      const freed = await nest.owner.admin
        .from("household_members")
        .update({ color: "cannella" })
        .eq("id", nest.pietroId);
      expect(freed.error).toBeNull();
      const invite = await nest.inviteFor(
        await nest.addMember("Elena", "salvia"),
      );
      await visitor.signInContext(page.context(), baseURL as string);
      await page.goto(linkOf(originOf(baseURL), invite.token));
      await expect(page).toHaveURL(/\/invito\/colore$/);
      await colorPageReady(page);
      await expect(
        visibleText(
          page,
          "Ilaria ha scelto per te la menta: puoi tenerla o cambiarla.",
        ),
      ).toBeVisible();
      await expect(radio(page, "Menta")).toHaveAttribute(
        "aria-checked",
        "true",
      );
    });
  });

  // The database lets the invited person in even with 10 members (the seat is
  // already theirs), so the answer of the action is simulated (decision on
  // CA-31 in #555, 28/12).
  test("#555 CA-31: se l'azione risponde «Nest al completo», compare l'avviso e «Continua» è disattivato", async ({
    page,
    baseURL,
  }) => {
    needsThrowaway();
    await withNestAndVisitor(async (nest, visitor) => {
      await visitor.signInContext(page.context(), baseURL as string);
      await answerContinue(page, { status: "full" });
      await page.goto(linkOf(originOf(baseURL), nest.invite.token));
      await expect(page).toHaveURL(/\/invito\/colore$/);
      await colorPageReady(page);
      await continueButton(page).click();
      await expect(alertWith(page, HOUSEHOLD_FULL_MESSAGE)).toBeVisible();
      await expect(continueButton(page)).toBeDisabled();
      await expect(page).toHaveURL(/\/invito\/colore$/);
    });
  });

  test("#555 CA-25, CA-27, CA-28: Azzurro e «Continua»: nel Nest col colore scelto, gli altri invariati, «Passo 2 di 2»", async ({
    page,
    baseURL,
  }) => {
    needsThrowaway();
    await withNestAndVisitor(async (nest, visitor) => {
      await visitor.signInContext(page.context(), baseURL as string);
      await page.goto(linkOf(originOf(baseURL), nest.invite.token));
      await expect(page).toHaveURL(/\/invito\/colore$/);
      await colorPageReady(page);
      const order = await colorNames(page);
      const others = async () => {
        const { data, error } = await nest.owner.admin
          .from("household_members")
          .select("id, name, color, user_id, joined_at, is_admin, kind")
          .eq("household_id", nest.householdId)
          .neq("id", nest.davideId)
          .order("id");
        expect(error).toBeNull();
        return data;
      };
      const before = await others();

      await radio(page, "Azzurro").click();
      await expect(page.locator(".invito-colore__avatar")).toHaveClass(
        /membro-ceruleo/,
      );
      await expect(
        colorGroup(page).getByRole("radio", { checked: true }),
      ).toHaveCount(1);
      await expect(radio(page, "Azzurro")).toHaveAttribute(
        "aria-checked",
        "true",
      );
      expect(await colorNames(page)).toEqual(order);
      await expect(
        visibleText(
          page,
          "Ilaria ha scelto per te il blu: puoi tenerlo o cambiarlo.",
        ),
      ).toBeVisible();

      await continueButton(page).click();
      await expect(page).toHaveURL(/\/onboarding\/calendario$/);
      await expect(
        page.getByRole("progressbar", { name: "Passo 2 di 2" }),
      ).toBeVisible();
      expect(await inviteCookie(page)).toBeUndefined();
      const davide = await nest.member(nest.davideId);
      expect(davide.user_id).toBe(visitor.id);
      expect(davide.color).toBe("ceruleo");
      expect(await others()).toEqual(before);
    });
  });
});
