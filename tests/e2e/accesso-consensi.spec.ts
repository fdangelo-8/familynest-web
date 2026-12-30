import { readdirSync, readFileSync } from "node:fs";
import path from "node:path";
import { createClient } from "@supabase/supabase-js";
import { expect, test, type Page } from "@playwright/test";
import {
  isSharedSessionExpired,
  SHARED_SESSION_MAX_MS,
} from "../../src/lib/auth/shared-session-limit";
import {
  AFTER_CONFIRM_COOKIE,
  COMPUTER,
  PHONE,
  SHARED_COOKIE,
  acceptRequired,
  consentBox,
  continueButton,
  cookieNamed,
  createPasswordlessUser,
  createUnconfirmed,
  createUserWithoutConsents,
  displayName,
  expectBlankConsents,
  readConsents,
  savePassword,
  sessionCookies,
  setProviderIdentity,
  signedClient,
} from "../fixtures/accesso-a20";
import {
  NEW_PASSWORD,
  PASSWORD,
  admin,
  createPasswordUser,
  defaultLink,
  h1,
  keysConfigured,
  keysSkipReason,
  mailField,
  mailpitReachable,
  mailpitSkipReason,
  newAddress,
  openRecoveryLink,
  passwordField,
  removeByEmail,
  signInContext,
  submitButton,
  submitMailForm,
  untilHydrated,
  waitForMails,
} from "../fixtures/accesso-password";
import { skipReason, usersConfigured } from "../fixtures/auth";
import {
  confirmWithButton,
  linkFor,
  signupLinkFor,
} from "../fixtures/conferma-link";
import { waitHydrated } from "../fixtures/esplora";
import { lauraInvite, setInviteCookie } from "../fixtures/invito-ingresso";

// #553 (A20), PR #1103: consents page, step after the confirmation of the
// address, the five ways in, shared phone and security criteria. Every test
// creates its own accounts and deletes them in a `finally`.

const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;
const CONSENTS = /\/accesso\/consensi(\?[^#]*)?$/;
const NEW_PASSWORD_PAGE = /\/accesso\/nuova-password(\?[^#]*)?$/;
const CLEANUP =
  "Se esci senza continuare, cancelliamo entro 7 giorni l'account e i dati ricevuti da Apple o Google.";
const CHOOSE = "Scegli la tua password";

test.beforeEach(() => {
  test.skip(!keysConfigured(), keysSkipReason);
});

async function signIn(page: Page, email: string, password: string) {
  await page.goto("/accesso");
  await submitMailForm(page, { mode: "Entra", email, password }, () =>
    expect(page).not.toHaveURL(/\/accesso$/, { timeout: 10_000 }),
  );
}

/** Link of the mail, button, «Continua»: the page where the password is chosen. */
async function reachChoosePassword(page: Page, email: string, path?: string) {
  await confirmWithButton(page, path ?? (await linkFor(email)).path);
  await page.getByRole("link", { name: "Continua", exact: true }).click();
  await expect(page).toHaveURL(NEW_PASSWORD_PAGE);
  await expect(h1(page)).toHaveText(CHOOSE);
}

// ================================================================ /consensi

test.describe("/accesso/consensi", () => {
  test("#553 CA-42: un account senza consensi entra con la password e arriva a /accesso/consensi, caselle spente e «Continua» disattivato", async ({
    page,
  }) => {
    const user = await createUserWithoutConsents();
    try {
      await signIn(page, user.email, user.password);
      await expect(page).toHaveURL(CONSENTS);
      await expectBlankConsents(page);
      await waitHydrated(consentBox(page, "termini"));
      await consentBox(page, "termini").check();
      await expect(continueButton(page)).toBeDisabled();
      await consentBox(page, "novita").check();
      await expect(continueButton(page)).toBeDisabled();
      await consentBox(page, "adulto").check();
      await expect(continueButton(page)).toBeEnabled();
    } finally {
      await user.remove();
    }
  });

  test("#553 CA-42b: link «Informativa» e «Termini» in scheda nuova, stessi testi di «Crea il tuo account», a 390 e a 1280 px", async ({
    page,
    browser,
    baseURL,
  }) => {
    const user = await createUserWithoutConsents();
    const visitor = await browser.newContext({ baseURL });
    try {
      const signUp = await visitor.newPage();
      await signInContext(page.context(), baseURL as string, user);
      for (const size of [PHONE, COMPUTER]) {
        await page.setViewportSize(size);
        await signUp.setViewportSize(size);
        await page.goto("/accesso/consensi");
        await signUp.goto("/accesso/crea-account");
        for (const [name, href] of [
          ["Informativa", "/privacy"],
          ["Termini", "/termini"],
        ] as const) {
          const link = page.getByRole("link", { name, exact: true });
          await expect(link).toBeVisible();
          await expect(link).toHaveAttribute("href", href);
          await expect(link).toHaveAttribute("target", "_blank");
          await expect(link).toHaveAttribute("rel", "noopener noreferrer");
          // In the row of the first tick.
          await expect(
            page.locator(".consenso").first().getByRole("link", { name }),
          ).toHaveCount(1);
        }
        const expected = await signUp.locator("fieldset.consensi").innerText();
        expect(expected).toContain("Ho almeno 18 anni");
        await expect(page.locator("fieldset.consensi")).toHaveText(
          (await signUp.locator("fieldset.consensi").textContent()) as string,
        );
        await expectBlankConsents(page);
      }
    } finally {
      await visitor.close();
      await user.remove();
    }
  });

  test("#553 CA-43: con le due necessarie e la terza, «Continua» salva i consensi e porta a /onboarding", async ({
    page,
    baseURL,
  }) => {
    const user = await createUserWithoutConsents();
    try {
      await signInContext(page.context(), baseURL as string, user);
      await page.goto("/accesso/consensi");
      await acceptRequired(page, true);
      await expect(page).toHaveURL(/\/onboarding$/);
      const rows = await readConsents(user.email, user.password);
      expect(rows.every((row) => row.required_ok)).toBe(true);
      expect(
        rows.find((row) => row.kind === "product_news_email")?.granted,
      ).toBe(true);
    } finally {
      await user.remove();
    }
  });

  test("#553 CA-43: con un Nest «Continua» porta a /oggi", async ({
    page,
    baseURL,
  }) => {
    const user = await createUserWithoutConsents({ nest: true });
    try {
      await signInContext(page.context(), baseURL as string, user);
      await page.goto("/accesso/consensi");
      await acceptRequired(page);
      await expect(page).toHaveURL(/\/oggi$/);
    } finally {
      await user.remove();
    }
  });

  test("#553 CA-44: con next=/invito/colore, dati i consensi si arriva a /invito/colore", async ({
    page,
    baseURL,
  }) => {
    test.skip(!usersConfigured("A"), skipReason("A"));
    const invite = await lauraInvite();
    const user = await createUserWithoutConsents();
    try {
      await setInviteCookie(page, baseURL as string, invite.token);
      await signInContext(page.context(), baseURL as string, user);
      await page.goto("/accesso/consensi?next=%2Finvito%2Fcolore");
      await acceptRequired(page);
      await expect(page).toHaveURL(/\/invito\/colore$/);
    } finally {
      await user.remove();
    }
  });

  test("#553 CA-45: se il salvataggio risponde 500 compare l'errore con «Riprova» e si resta sulla pagina", async ({
    page,
    baseURL,
  }) => {
    const user = await createUserWithoutConsents();
    try {
      await signInContext(page.context(), baseURL as string, user);
      await page.route("**/rest/v1/rpc/accept_required_consents*", (route) =>
        route.fulfill({
          status: 500,
          contentType: "application/json",
          body: "{}",
        }),
      );
      await page.goto("/accesso/consensi");
      await acceptRequired(page);
      await expect(
        page.getByRole("alert").filter({
          hasText:
            "Non siamo riusciti a salvare. Controlla la connessione e riprova.",
        }),
      ).toBeVisible();
      await expect(page).toHaveURL(CONSENTS);
      await page.unroute("**/rest/v1/rpc/accept_required_consents*");
      await page.getByRole("button", { name: "Riprova" }).click();
      await expect(page).toHaveURL(/\/onboarding$/);
    } finally {
      await page.unrouteAll({ behavior: "ignoreErrors" });
      await user.remove();
    }
  });

  test("#553 CA-46: con i consensi già dati non si passa da /accesso/consensi", async ({
    page,
  }) => {
    const user = await createPasswordUser({ nest: true });
    try {
      const visited: string[] = [];
      page.on("framenavigated", (frame) => visited.push(frame.url()));
      await signIn(page, user.email, user.password);
      await expect(page).toHaveURL(/\/oggi$/);
      expect(visited.join("\n")).not.toContain("/accesso/consensi");
      await page.goto("/accesso/consensi");
      await expect(page).toHaveURL(/\/oggi$/);
    } finally {
      await user.remove();
    }
  });

  test("#553 CA-47: isolamento, chi è senza consensi non vede le scelte né i dati di un altro Nest", async ({
    page,
    baseURL,
  }) => {
    const other = await createPasswordUser({ nest: true, name: "Marco" });
    const user = await createUserWithoutConsents();
    try {
      const own = await signedClient(other.email, other.password);
      const set = await own.rpc("set_consent", {
        p_kind: "product_news_email",
        p_granted: true,
        p_source: "settings",
      });
      expect(set.error).toBeNull();
      await signInContext(page.context(), baseURL as string, user);
      const bodies: Array<Promise<string>> = [];
      page.on("response", (response) => {
        const type = response.request().resourceType();
        if (["document", "fetch", "xhr"].includes(type)) {
          bodies.push(response.text().catch(() => ""));
        }
      });
      await page.goto("/accesso/consensi");
      await waitHydrated(consentBox(page, "termini"));
      await expectBlankConsents(page);
      const all = (await Promise.all(bodies)).join("\n");
      expect(all).not.toContain(other.id);
      expect(all).not.toContain(other.email);
    } finally {
      await user.remove();
      await other.remove();
    }
  });

  for (const provider of ["google", "apple"] as const) {
    test(`#553 CA-51, CA-58: account ${provider} senza consensi, la frase dei 7 giorni è subito sotto «Esci» e non c'è «Il tuo nome»`, async ({
      page,
      baseURL,
    }) => {
      const user = await createUserWithoutConsents();
      try {
        await signInContext(page.context(), baseURL as string, user);
        await setProviderIdentity(user.id, provider);
        for (const size of [PHONE, COMPUTER]) {
          await page.setViewportSize(size);
          await page.goto("/accesso/consensi");
          const note = page.getByText(CLEANUP, { exact: true });
          await expect(note).toBeVisible();
          const exit = page.getByRole("button", { name: "Esci", exact: true });
          const exitBox = (await exit.boundingBox())!;
          const noteBox = (await note.boundingBox())!;
          expect(noteBox.y).toBeGreaterThanOrEqual(
            exitBox.y + exitBox.height - 1,
          );
          expect(noteBox.y - (exitBox.y + exitBox.height)).toBeLessThanOrEqual(
            16,
          );
          await expect(page.getByLabel("Il tuo nome")).toHaveCount(0);
        }
      } finally {
        await user.remove();
      }
    });
  }

  test("#553 CA-52: account con mail e password, la frase dei 7 giorni non c'è", async ({
    page,
    baseURL,
  }) => {
    const user = await createUserWithoutConsents();
    try {
      await signInContext(page.context(), baseURL as string, user);
      await page.goto("/accesso/consensi");
      await expect(
        page.getByRole("button", { name: "Esci", exact: true }),
      ).toBeVisible();
      await expect(page.getByText(/entro 7 giorni/)).toHaveCount(0);
    } finally {
      await user.remove();
    }
  });
});

// ============================================================ i cinque ingressi

// CA-53, «accesso con mail e password» is the test of CA-42.
test.describe("#553 CA-53: i punti di entrata controllano i consensi", () => {
  test("#553 CA-53: apertura di una pagina di accesso con la sessione già attiva", async ({
    page,
    baseURL,
  }) => {
    const user = await createUserWithoutConsents({ nest: true });
    try {
      await signInContext(page.context(), baseURL as string, user);
      for (const route of [
        "/accesso",
        "/accesso/crea-account",
        "/accesso/password-dimenticata",
      ]) {
        await page.goto(route);
        await expect(page, route).toHaveURL(CONSENTS);
      }
    } finally {
      await user.remove();
    }
  });

  test("#553 CA-53: «Continua» di «Mail confermata»", async ({ page }) => {
    const user = await createUserWithoutConsents();
    try {
      // The account is already confirmed: no step, only the consents missing.
      await confirmWithButton(page, (await linkFor(user.email)).path);
      await page.getByRole("link", { name: "Continua", exact: true }).click();
      await expect(page).toHaveURL(CONSENTS);
    } finally {
      await user.remove();
    }
  });

  test("#553 CA-53: salvataggio della nuova password", async ({ page }) => {
    const user = await createUserWithoutConsents();
    try {
      await openRecoveryLink(page, user.email);
      const save = page.getByRole("button", { name: "Salva la password" });
      await waitHydrated(save);
      await passwordField(page, "Nuova password").fill(NEW_PASSWORD);
      await save.click();
      await expect(page).toHaveURL(CONSENTS);
    } finally {
      await user.remove();
    }
  });

  test("#553 CA-53: ritorno su /auth/callback senza «tipo», come da Apple o Google", async ({
    page,
    baseURL,
  }) => {
    test.skip(!(await mailpitReachable()), mailpitSkipReason);
    const user = await createUserWithoutConsents();
    try {
      // The local stack has no providers: a PKCE code of the same browser,
      // taken from a mail link, reaches the branch of the providers once
      // `tipo` is removed.
      await page.goto("/accesso/password-dimenticata");
      await untilHydrated(
        async () => {
          await mailField(page).fill(user.email, { timeout: 2000 });
          await submitButton(page).click({
            timeout: 2000,
            noWaitAfter: true,
          });
        },
        () => expect(h1(page)).toHaveText("Guarda la posta"),
      );
      const [mail] = await waitForMails(user.email);
      const back = new URL(
        await defaultLink(mail!.html, "password", baseURL as string)(),
      );
      back.searchParams.delete("tipo");
      await page.goto(back.toString());
      await expect(page).toHaveURL(CONSENTS);
    } finally {
      await user.remove();
    }
  });
});

// ===================================================== dopo la conferma (S14b)

test.describe("dopo la conferma della mail", () => {
  test("#553 CA-31, CA-S14b, CA-55, CA-57: conferma, stessa password, nome già scritto, caselle spente, poi /onboarding", async ({
    page,
    context,
  }) => {
    const user = await createUnconfirmed();
    try {
      // CA-55: the link must keep the password of the registration.
      await reachChoosePassword(
        page,
        user.email,
        (await signupLinkFor(user.email, PASSWORD)).path,
      );
      await expect(
        page.getByText("Può essere quella che hai scritto creando l'account."),
      ).toBeVisible();
      await expect(page.getByText("Almeno 8 caratteri")).toBeVisible();

      const cookie = await cookieNamed(context, AFTER_CONFIRM_COOKIE);
      expect(cookie).toMatchObject({
        value: "1",
        httpOnly: true,
        sameSite: "Lax",
        path: "/",
      });
      const seconds = cookie!.expires - Date.now() / 1000;
      expect(seconds).toBeGreaterThan(3000);
      expect(seconds).toBeLessThanOrEqual(3600);

      // CA-57: the sign-in page sends back here.
      await page.goto("/accesso");
      await expect(page).toHaveURL(NEW_PASSWORD_PAGE);
      await expect(h1(page)).toHaveText(CHOOSE);

      // CA-55: the password of the registration is accepted.
      await savePassword(page, PASSWORD);
      await expect(page).toHaveURL(CONSENTS);
      await expect(
        page.getByText("È la password che usavi già", { exact: false }),
      ).toHaveCount(0);
      expect((await cookieNamed(context, AFTER_CONFIRM_COOKIE))?.value).toBe(
        "2",
      );

      // The consents given at registration are asked again.
      await expect(page.getByLabel("Il tuo nome")).toHaveValue("Carla");
      await expectBlankConsents(page);
      await page.getByLabel("Il tuo nome").fill("Marco B.");
      await acceptRequired(page);
      await expect(page).toHaveURL(/\/onboarding$/);
      expect(await displayName(user.id)).toBe("Marco B.");
      expect(await cookieNamed(context, AFTER_CONFIRM_COOKIE)).toBeUndefined();

      // The «no» to the news is written too, after the confirmation.
      const { data } = await admin()
        .from("consent_records")
        .select("granted, source")
        .eq("user_id", user.id)
        .eq("kind", "product_news_email");
      expect(data).toContainEqual({ granted: false, source: "first_use" });
    } finally {
      await user.remove();
    }
  });

  test("#553 CA-S14b (#1110): account senza password, dopo il link sceglie la password e rivede i consensi", async ({
    page,
  }) => {
    const user = await createPasswordlessUser();
    try {
      await reachChoosePassword(page, user.email);
      await page.goto("/oggi");
      await expect(page).toHaveURL(NEW_PASSWORD_PAGE);
      await savePassword(page, NEW_PASSWORD);
      await expect(page).toHaveURL(CONSENTS);
      await expect(page.getByLabel("Il tuo nome")).toHaveValue("Carla");
      await acceptRequired(page);
      await expect(page).toHaveURL(/\/onboarding$/);
      // The password chosen works.
      await signedClient(user.email, NEW_PASSWORD);
    } finally {
      await user.remove();
    }
  });

  test("#553 CA-57: senza il cookie fn-dopo-conferma il passo resta aperto", async ({
    page,
    context,
  }) => {
    const user = await createUnconfirmed();
    try {
      await reachChoosePassword(page, user.email);
      await context.clearCookies({ name: AFTER_CONFIRM_COOKIE });
      for (const route of ["/accesso", "/oggi"]) {
        await page.goto(route);
        await expect(page, route).toHaveURL(NEW_PASSWORD_PAGE);
        await expect(h1(page)).toHaveText(CHOOSE);
      }
    } finally {
      await user.remove();
    }
  });

  test("#553 CA-56, CA-S5: salvata la password, la seconda sessione non è più valida", async ({
    page,
    browser,
    baseURL,
  }) => {
    const user = await createUnconfirmed();
    const second = await browser.newContext({ baseURL });
    try {
      // The second session signs in with the password of the registration.
      await reachChoosePassword(
        page,
        user.email,
        (await signupLinkFor(user.email, user.password)).path,
      );
      await signInContext(second, baseURL as string, user);
      const other = await second.newPage();
      await other.goto("/accesso/password-dimenticata");
      await savePassword(page, NEW_PASSWORD);
      await expect(page).toHaveURL(CONSENTS);
      await other.goto("/oggi");
      await expect(other).toHaveURL(/\/accesso$/);
    } finally {
      await second.close();
      await user.remove();
    }
  });

  test("#553 CA-S13: una seconda registrazione dello stesso indirizzo non cambia nome, consensi e password", async () => {
    const email = newAddress("doppia");
    const client = createClient(
      supabaseUrl as string,
      process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY as string,
      { auth: { persistSession: false, autoRefreshToken: false } },
    );
    // Empty versions are refused (#1232): without the current ids no consent
    // is written and the check below would prove nothing.
    const legal = await admin().rpc("get_legal_versions");
    expect(legal.error).toBeNull();
    const versionOf = (document: string) =>
      (legal.data as { document: string; version_id: string }[]).find(
        (row) => row.document === document,
      )?.version_id;
    const versions = {
      terms_version_id: versionOf("terms"),
      privacy_version_id: versionOf("privacy"),
    };
    expect(versions.terms_version_id).toEqual(expect.any(String));
    expect(versions.privacy_version_id).toEqual(expect.any(String));
    const signUp = (name: string, password: string, news: boolean) =>
      client.auth.signUp({
        email,
        password,
        options: {
          data: {
            name,
            consents: { ...versions, adult: true, product_news: news },
          },
        },
      });
    try {
      const first = await signUp("Carla", PASSWORD, false);
      expect(first.error).toBeNull();
      // The local stack refuses two mails to one address within a second.
      await expect
        .poll(
          async () =>
            (await signUp("Intruso", NEW_PASSWORD, true)).error?.code ?? "ok",
          { timeout: 15_000 },
        )
        .toBe("ok");
      const id = first.data.user!.id;
      const confirmed = await admin().auth.admin.updateUserById(id, {
        email_confirm: true,
      });
      expect(confirmed.error).toBeNull();
      expect(await displayName(id)).toBe("Carla");
      // The rows themselves: get_my_consents() answers `granted: false` also
      // for a consent never saved.
      const saved = await admin()
        .from("consent_records")
        .select("kind, granted, source, terms_version_id, privacy_version_id")
        .eq("user_id", id);
      expect(saved.error).toBeNull();
      const row = (kind: string, granted: boolean) => ({
        kind,
        granted,
        source: "signup",
        ...versions,
      });
      expect(saved.data).toHaveLength(3);
      expect(saved.data).toEqual(
        expect.arrayContaining([
          row("terms_and_privacy", true),
          row("adult", true),
          row("product_news_email", false),
        ]),
      );
      const wrong = await client.auth.signInWithPassword({
        email,
        password: NEW_PASSWORD,
      });
      expect(wrong.error?.code).toBe("invalid_credentials");
    } finally {
      await removeByEmail(email);
    }
  });
});

// =============================================================== sicurezza

test.describe("sicurezza", () => {
  test("#553 CA-S1: un next esterno o annidato nella pagina dei consensi va alla destinazione predefinita", async ({
    page,
    baseURL,
  }) => {
    const done = await createPasswordUser({ nest: true });
    const missing = await createUserWithoutConsents();
    const origin = new URL(baseURL as string).origin;
    const bad = [
      "https://altro.example/x",
      "//altro.example",
      "/\\altro.example",
      "/%2e%2e//altro.example",
      "javascript:alert(1)",
      "/invito/abcdef",
      "/accesso/consensi?next=%2Fspazi",
    ];
    try {
      await signInContext(page.context(), baseURL as string, done);
      for (const next of bad) {
        await page.goto(`/accesso/consensi?next=${encodeURIComponent(next)}`);
        await expect(page, next).toHaveURL(`${origin}/oggi`);
      }
      // And the server action after «Continua». The Oggi just opened is left
      // first: without its cookies its next read finds no session and the app
      // goes to /accesso on its own, over the `goto` below.
      await page.goto("about:blank");
      await page.context().clearCookies();
      await signInContext(page.context(), baseURL as string, missing);
      await page.goto(
        `/accesso/consensi?next=${encodeURIComponent("//altro.example")}`,
      );
      await acceptRequired(page);
      await expect(page).toHaveURL(`${origin}/onboarding`);
    } finally {
      await done.remove();
      await missing.remove();
    }
  });

  test("#553 CA-S7: «Esci» dei consensi toglie sessione, telefono condiviso, passo e invito", async ({
    page,
    context,
    baseURL,
  }) => {
    const user = await createUserWithoutConsents();
    try {
      await signInContext(context, baseURL as string, user);
      await context.addCookies(
        [SHARED_COOKIE, AFTER_CONFIRM_COOKIE, "familynest_invito"].map(
          (name) => ({ name, value: "1", url: baseURL as string }),
        ),
      );
      await page.goto("/accesso/consensi");
      const exit = page.getByRole("button", { name: "Esci", exact: true });
      await waitHydrated(exit);
      await exit.click();
      await expect(page).toHaveURL(/\/accesso$/);
      expect(await sessionCookies(context)).toEqual([]);
      for (const name of [
        SHARED_COOKIE,
        AFTER_CONFIRM_COOKIE,
        "familynest_invito",
      ]) {
        expect(await cookieNamed(context, name), name).toBeUndefined();
      }
    } finally {
      await user.remove();
    }
  });

  test("#553 CA-S7: l'uscita è solo un POST dalla stessa origine", async ({
    request,
  }) => {
    expect((await request.get("/auth/signout")).status()).toBe(405);
    const foreign = await request.post("/auth/signout", {
      headers: { Origin: "https://altro.example" },
      maxRedirects: 0,
    });
    expect(foreign.status()).toBe(403);
  });

  test("#553 CA-S8: senza sessione /accesso/consensi porta a /accesso; con la sessione no-store e niente id nell'indirizzo", async ({
    page,
    context,
    baseURL,
  }) => {
    await page.goto("/accesso/consensi");
    await expect(page).toHaveURL(/\/accesso$/);
    const user = await createUserWithoutConsents();
    try {
      await signInContext(context, baseURL as string, user);
      const response = await page.goto("/accesso/consensi");
      expect(response?.headers()["cache-control"]).toContain("no-store");
      expect(new URL(page.url()).search).toBe("");
      expect(page.url()).not.toContain(user.id);
    } finally {
      await user.remove();
    }
  });

  test("#553 CA-S9: le pagine di accesso sono no-store, «Nuova password» non manda il referrer a terzi e nessuna richiesta va a terzi", async ({
    page,
    request,
    baseURL,
  }) => {
    for (const route of [
      "/accesso",
      "/accesso/crea-account",
      "/accesso/password-dimenticata",
      "/accesso/link-scaduto",
      "/accesso/nuova-password",
      "/accesso/consensi",
    ]) {
      const response = await request.get(route, { maxRedirects: 0 });
      expect(response.headers()["cache-control"], route).toContain("no-store");
    }
    const recovery = await request.get("/accesso/nuova-password", {
      maxRedirects: 0,
    });
    expect(["same-origin", "no-referrer"]).toContain(
      recovery.headers()["referrer-policy"],
    );
    const allowed = [
      new URL(baseURL as string).host,
      new URL(supabaseUrl as string).host,
    ];
    const foreign: string[] = [];
    page.on("request", (sent) => {
      const url = new URL(sent.url());
      if (url.protocol.startsWith("http") && !allowed.includes(url.host)) {
        foreign.push(url.host);
      }
    });
    for (const route of ["/accesso", "/accesso/crea-account"]) {
      await page.goto(route);
      await waitHydrated(submitButton(page));
    }
    expect(foreign).toEqual([]);
  });

  test("#553 CA-S15: nessun codice dell'app legge i metadati dell'account", () => {
    const found: string[] = [];
    const visit = (folder: string) => {
      // The type comes with the listing: no separate check before the read.
      for (const entry of readdirSync(folder, { withFileTypes: true })) {
        const { name } = entry;
        const file = path.join(folder, name);
        if (entry.isDirectory()) visit(file);
        else if (
          /\.tsx?$/.test(name) &&
          name !== "database.ts" &&
          /user_metadata|raw_user_meta_data/.test(
            // Comments may name the rule.
            readFileSync(file, "utf8").replace(/\/\/.*|\/\*[\s\S]*?\*\//g, ""),
          )
        ) {
          found.push(file);
        }
      }
    };
    visit(path.join(process.cwd(), "src"));
    expect(found).toEqual([]);
  });
});

// ========================================================= telefono condiviso

test.describe("telefono condiviso", () => {
  test("#553 CA-54: il limite di 12 ore conta dall'accesso scritto nel token", () => {
    const now = Date.parse("2026-12-01T12:00:00Z");
    const amr = (ageMs: number) => [
      { method: "password", timestamp: (now - ageMs) / 1000 },
    ];
    expect(SHARED_SESSION_MAX_MS).toBe(12 * 60 * 60 * 1000);
    expect(isSharedSessionExpired(amr(SHARED_SESSION_MAX_MS + 1000), now)).toBe(
      true,
    );
    expect(
      isSharedSessionExpired(amr(SHARED_SESSION_MAX_MS - 60_000), now),
    ).toBe(false);
    expect(isSharedSessionExpired(undefined, now)).toBe(true);
    expect(isSharedSessionExpired([], now)).toBe(true);
  });

  test("#553 CA-15, CA-16, CA-54: con la casella accesa i cookie non hanno scadenza e si resta in /oggi", async ({
    page,
    context,
  }) => {
    const user = await createPasswordUser({ nest: true });
    try {
      await page.setViewportSize(PHONE);
      // The entrance of the first visit is CA-14: a tap during it only skips
      // it and moves the sheet, so here it counts as already seen.
      await page.addInitScript(() =>
        localStorage.setItem("fn-accesso-entrata", "1"),
      );
      await page.goto("/accesso");
      const shared = page.getByRole("checkbox", {
        name: "Questo telefono non è solo mio",
      });
      await expect(shared).toHaveAttribute("aria-checked", "false");
      await expect(shared).toHaveAccessibleDescription(
        "Non resti dentro a lungo: ti chiediamo di nuovo la password più spesso.",
      );
      await waitHydrated(submitButton(page));
      await shared.check();
      await mailField(page).fill(user.email);
      await passwordField(page).fill(user.password);
      await submitButton(page).click();
      await expect(page).toHaveURL(/\/oggi$/, { timeout: 15_000 });
      await page.reload();
      await expect(page).toHaveURL(/\/oggi$/);
      expect(await cookieNamed(context, SHARED_COOKIE)).toMatchObject({
        value: "1",
        expires: -1,
      });
      const session = await sessionCookies(context);
      expect(session.length).toBeGreaterThan(0);
      for (const cookie of session) expect(cookie.expires).toBe(-1);
    } finally {
      await user.remove();
    }
  });

  test("#553 CA-16: con la casella spenta niente cookie del telefono condiviso e la sessione ha una scadenza", async ({
    page,
    context,
  }) => {
    const user = await createPasswordUser({ nest: true });
    try {
      await page.setViewportSize(PHONE);
      await signIn(page, user.email, user.password);
      await expect(page).toHaveURL(/\/oggi$/);
      expect(await cookieNamed(context, SHARED_COOKIE)).toBeUndefined();
      const session = await sessionCookies(context);
      expect(session.length).toBeGreaterThan(0);
      for (const cookie of session) {
        expect(cookie.expires).toBeGreaterThan(Date.now() / 1000);
      }
    } finally {
      await user.remove();
    }
  });
});
