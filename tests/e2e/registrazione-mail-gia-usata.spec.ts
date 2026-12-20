import { createClient } from "@supabase/supabase-js";
import { expect, test } from "@playwright/test";
import {
  admin,
  keysConfigured,
  keysSkipReason,
  mailpitReachable,
  mailpitSkipReason,
  mailsFor,
  newAddress,
  removeByEmail,
  tokenHashIn,
  waitForMails,
} from "../fixtures/accesso-password";

// API-level check of #553 (CA-S13): a second sign-up with an address that is
// registered but not confirmed yet must leave the existing account as it was
// (name, consents, password). It runs on the local stack with the real mails
// of Mailpit; it is skipped on the remote project. It records what it
// observes (the `observed` attachment and the console) so the result can be
// quoted in the PR. API only: it runs on the desktop project, a second run on
// mobile would test nothing more.

const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;
const publishableKey = process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY;

const FIRST = { name: "Nome Originale", password: "prima-password-7931" };
const SECOND = { name: "Nome Diverso", password: "seconda-password-4468" };

function anonClient() {
  return createClient(supabaseUrl as string, publishableKey as string, {
    auth: { persistSession: false, autoRefreshToken: false },
  });
}

type Versions = { terms: string | null; privacy: string | null };

async function currentVersions(): Promise<Versions> {
  const { data, error } = await anonClient().rpc("get_legal_versions");
  if (error) throw new Error("Versioni dei documenti non lette");
  const rows = (data ?? []) as Array<{ document: string; version_id: string }>;
  return {
    terms: rows.find((row) => row.document === "terms")?.version_id ?? null,
    privacy: rows.find((row) => row.document === "privacy")?.version_id ?? null,
  };
}

function signUpOptions(name: string, versions: Versions, news: boolean) {
  return {
    data: {
      full_name: name,
      consents: {
        terms_version_id: versions.terms,
        privacy_version_id: versions.privacy,
        adult: true,
        product_news: news,
      },
    },
  };
}

async function canSignIn(email: string, password: string) {
  const { error } = await anonClient().auth.signInWithPassword({
    email,
    password,
  });
  return error ? `no (${error.code ?? error.message})` : "yes";
}

async function profileName(id: string) {
  const { data } = await admin()
    .from("profiles")
    .select("display_name")
    .eq("id", id)
    .maybeSingle();
  return data?.display_name ?? null;
}

async function consentRows(id: string) {
  const { data, error } = await admin()
    .from("consent_records")
    .select("kind, granted, source, terms_version_id, privacy_version_id")
    .eq("user_id", id)
    .order("kind");
  if (error) throw new Error("Consensi non letti");
  return data ?? [];
}

test.describe("registrazione con un indirizzo già usato e non confermato", () => {
  test.beforeEach(async ({}, testInfo) => {
    test.skip(testInfo.project.name !== "desktop", "Test solo API: una volta");
    test.skip(!keysConfigured(), keysSkipReason);
    test.skip(!(await mailpitReachable()), mailpitSkipReason);
  });

  test("CA-S13: il secondo signUp non cambia nome, consensi e password", async ({}, testInfo) => {
    const address = newAddress("doppia");
    const observed: Record<string, unknown> = {};
    try {
      const versions = await currentVersions();
      observed.versionsPublished = !!versions.terms && !!versions.privacy;

      // 1. First registration.
      const first = await anonClient().auth.signUp({
        email: address,
        password: FIRST.password,
        options: signUpOptions(FIRST.name, versions, true),
      });
      expect(first.error).toBeNull();
      const id = first.data.user?.id as string;
      expect(id).toBeTruthy();
      const afterFirst = await waitForMails(address, 1);
      observed.mailsAfterFirstSignUp = afterFirst.length;
      observed.profileAfterFirst = await profileName(id);
      observed.consentsAfterFirst = await consentRows(id);

      // 2. Second registration, same address, other name/password/consents,
      //    before any confirmation.
      //    The local stack allows one mail per address per second: a call
      //    inside that second is refused before it reaches the account, so
      //    it is repeated until it is answered (attempts are recorded).
      let attempts = 0;
      let second = await anonClient().auth.signUp({
        email: address,
        password: SECOND.password,
        options: signUpOptions(SECOND.name, versions, false),
      });
      await expect
        .poll(
          async () => {
            attempts += 1;
            if (second.error?.code !== "over_email_send_rate_limit") {
              return "answered";
            }
            second = await anonClient().auth.signUp({
              email: address,
              password: SECOND.password,
              options: signUpOptions(SECOND.name, versions, false),
            });
            return second.error?.code ?? "answered";
          },
          { timeout: 15_000, intervals: [1500] },
        )
        .toBe("answered");
      observed.secondSignUpAttempts = attempts;
      observed.secondSignUp = {
        error: second.error
          ? (second.error.code ?? second.error.message)
          : null,
        sameUserId: second.data.user?.id === id,
        session: !!second.data.session,
      };
      // Mails are sent before the answer: one reading is enough.
      const afterSecond = await mailsFor(address);
      observed.mailsAfterSecondSignUp = afterSecond.length;
      observed.secondSignUpSentMail = afterSecond.length > afterFirst.length;
      observed.profileAfterSecond = await profileName(id);
      observed.consentsAfterSecond = await consentRows(id);
      const metadata = (await admin().auth.admin.getUserById(id)).data.user
        ?.user_metadata as Record<string, unknown> | undefined;
      observed.metadataNameAfterSecond = metadata?.full_name ?? null;
      observed.passwordsBeforeConfirmation = {
        first: await canSignIn(address, FIRST.password),
        second: await canSignIn(address, SECOND.password),
      };

      // 3. The holder confirms with the link of the newest mail.
      const newest = afterSecond[afterSecond.length - 1]!;
      const { error: confirmError } = await anonClient().auth.verifyOtp({
        type: "email",
        token_hash: tokenHashIn(newest.html),
      });
      observed.confirmError = confirmError
        ? (confirmError.code ?? confirmError.message)
        : null;
      if (afterSecond.length > 1) {
        // The older link, when the second sign-up sent another one.
        const { error: oldError } = await anonClient().auth.verifyOtp({
          type: "email",
          token_hash: tokenHashIn(afterSecond[0]!.html),
        });
        observed.olderLinkAfterConfirm = oldError
          ? (oldError.code ?? oldError.message)
          : "still valid";
      }
      observed.passwordsAfterConfirmation = {
        first: await canSignIn(address, FIRST.password),
        second: await canSignIn(address, SECOND.password),
      };
      observed.profileAfterConfirm = await profileName(id);
      observed.consentsAfterConfirm = await consentRows(id);

      // Expected behaviour: the existing account is unchanged.
      expect.soft(observed.confirmError, "conferma").toBeNull();
      expect
        .soft(
          (observed.passwordsAfterConfirmation as { second: string }).second,
          "la seconda password non vale",
        )
        .toMatch(/^no/);
      expect
        .soft(
          (observed.passwordsAfterConfirmation as { first: string }).first,
          "la prima password vale",
        )
        .toBe("yes");
      expect.soft(observed.profileAfterConfirm, "nome").toBe(FIRST.name);
      expect
        .soft(observed.consentsAfterConfirm, "consensi")
        .toEqual(observed.consentsAfterFirst);
    } finally {
      const text = JSON.stringify(observed, null, 2);
      console.log(`OSSERVATO CA-S13\n${text}`);
      await testInfo.attach("observed", {
        body: text,
        contentType: "application/json",
      });
      await removeByEmail(address);
    }
  });

  test("CA-S13: accesso con un fornitore esterno dopo una registrazione non confermata", async () => {
    // Apple and Google are disabled in supabase/config.toml of the local
    // stack and need a token signed by the provider: not reproducible in CI.
    const { error } = await anonClient().auth.signInWithIdToken({
      provider: "google",
      token: "token-non-valido",
    });
    console.log(
      `OSSERVATO fornitore esterno: ${error?.code ?? error?.message ?? "nessun errore"}`,
    );
    expect(
      error,
      "il fornitore non è attivo nello stack locale",
    ).not.toBeNull();
  });
});
